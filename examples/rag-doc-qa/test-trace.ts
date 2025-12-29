import 'dotenv/config';
import { ManagedCyclicGraph, Manager, propose, getServices } from '@quarry-systems/managed-cyclic-graph';
import { createChromaVector } from '@quarry-systems/mcg-vector-chroma';
import {
  getOpenAIEmbeddingAdapter,
  gpt4o,
  mcgOpenAIPlugin,
  configureOpenAI
} from '@quarry-systems/mcg-openai';
import { defaultSecretsAdapter } from '@quarry-systems/mcg-secrets';

/**
 * Test script to demonstrate execution trace and timeline features
 */

async function main() {
  console.log('🧪 Testing Execution Trace and Timeline\n');

  // Initialize services
  const secrets = defaultSecretsAdapter();
  const vectors = await createChromaVector({ 
    collection: 'doc_qa',
    url: process.env.CHROMA_URL 
  });
  const embeddings = getOpenAIEmbeddingAdapter();
  const openAiKey = await secrets.resolve('env:OPENAI_API_KEY');
  configureOpenAI({ 
    apiKey: openAiKey
  });

  // Build a simple query graph
  const queryGraph = new ManagedCyclicGraph('trace-test-graph')
    .use(mcgOpenAIPlugin)
    
    .node('embedQuery', {
      label: 'Embed Query',
      execute: [{
        id: 'embed-query-action',
        run: async (ctx) => {
          const query = ctx.data.query as string;
          const services = getServices<{ embeddings: any; vectors: any; secrets: any }>(ctx as any);
          
          const result = await services.embeddings.embed({
            input: query,
            model: 'text-embedding-3-small'
          });
          
          return propose(ctx, {
            op: 'set',
            path: 'data.queryEmbedding',
            value: result.embeddings[0],
            ts: Date.now(),
            by: 'embed-query-action'
          });
        }
      }]
    })
    
    .node('searchDocs', {
      label: 'Search Documents',
      execute: [{
        id: 'search-docs-action',
        run: async (ctx) => {
          const queryEmbedding = ctx.data.queryEmbedding as number[];
          const services = getServices<{ embeddings: any; vectors: any; secrets: any }>(ctx as any);
          
          const results = await services.vectors.query({
            vector: queryEmbedding,
            topK: 5,
            minScore: 0.5
          });
          
          return propose(ctx, {
            op: 'set',
            path: 'data.retrievedDocs',
            value: results,
            ts: Date.now(),
            by: 'search-docs-action'
          });
        }
      }]
    })
    
    .node('complete', {
      label: 'Complete',
      execute: [{
        id: 'complete-action',
        run: async (ctx) => {
          console.log('✅ Query completed successfully\n');
          return ctx;
        }
      }]
    })
    
    .edge('embedQuery', 'searchDocs')
    .edge('searchDocs', 'complete')
    .start('embedQuery')
    .build();

  // Create manager
  const manager = new Manager(queryGraph);

  // Run a query
  const query = "What is MCG?";
  console.log(`📝 Query: "${query}"\n`);

  const runId = await manager.start({
    initialContext: {
      data: { query },
      injected: { services: { secrets, vectors, embeddings } }
    }
  });

  // Get execution trace
  const trace = manager.getExecutionTrace(runId);
  
  if (trace) {
    console.log('📊 Execution Trace:');
    console.log('─'.repeat(60));
    console.log(`Run ID: ${trace.runId}`);
    console.log(`Status: ${trace.status}`);
    console.log(`Duration: ${trace.duration}ms`);
    console.log(`Path: ${trace.path.join(' → ')}\n`);
    
    console.log('Node Executions:');
    trace.entries.forEach((entry, i) => {
      const icon = entry.status === 'completed' ? '✓' : '✗';
      console.log(`  ${i + 1}. ${icon} ${entry.label || entry.nodeId}`);
      console.log(`     Status: ${entry.status}`);
      console.log(`     Duration: ${entry.duration}ms`);
      if (entry.error) {
        console.log(`     Error: ${entry.error.message}`);
      }
    });
    console.log('');
  }

  // Get timeline
  const timeline = manager.getTimeline(runId);
  
  if (timeline) {
    console.log('⏱️  Execution Timeline:');
    console.log('─'.repeat(60));
    console.log(`Total Duration: ${timeline.totalDuration}ms\n`);
    
    console.log('Events:');
    timeline.events.forEach((event, i) => {
      const time = `[${event.timestamp}ms]`;
      const icon = event.status === 'success' ? '✓' : event.status === 'failure' ? '✗' : '•';
      const nodeInfo = event.nodeId ? ` (${event.nodeId})` : '';
      console.log(`  ${time.padEnd(12)} ${icon} ${event.type}${nodeInfo}`);
      if (event.duration) {
        console.log(`  ${' '.repeat(12)}   Duration: ${event.duration}ms`);
      }
    });
    console.log('');
    
    console.log('Statistics:');
    console.log(`  Total Nodes: ${timeline.stats.totalNodes}`);
    console.log(`  Completed: ${timeline.stats.completedNodes}`);
    console.log(`  Failed: ${timeline.stats.failedNodes}`);
    console.log(`  Errors: ${timeline.stats.errors}`);
    console.log('');
  }

  // Get snapshot for comparison
  const snapshot = await manager.getSnapshot(runId);
  if (snapshot) {
    console.log('📸 Snapshot Info:');
    console.log('─'.repeat(60));
    console.log(`Status: ${snapshot.status}`);
    console.log(`Final Node: ${snapshot.nodeId}`);
    console.log(`Steps: ${snapshot.step}`);
    if (snapshot.error) {
      console.log(`Error: ${snapshot.error.message}`);
      console.log(`  Node: ${snapshot.error.nodeId}`);
      console.log(`  Action: ${snapshot.error.actionId || 'N/A'}`);
    }
  }
}

main().catch(console.error);
