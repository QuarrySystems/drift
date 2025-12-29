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
import { createInterface } from 'readline';

/**
 * RAG Query Workflow
 * 
 * This graph implements a Retrieval-Augmented Generation (RAG) pipeline:
 * 1. Validates and embeds the user query
 * 2. Searches vector database for relevant document chunks
 * 3. Generates answer using LLM with retrieved context
 * 
 * Features:
 * - Proper error handling and validation
 * - Service injection via plugin pattern
 * - Immutable context updates via propose()
 * - Clean separation of concerns
 */

async function main() {
  console.log('🤖 RAG Documentation Q&A System\n');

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

  // Build query graph
  const queryGraph = new ManagedCyclicGraph('rag-query-graph')
    .use(mcgOpenAIPlugin)
    
    // Step 1: Validate and embed the query
    .node('embedQuery', {
      label: 'Embed Query',
      execute: [
        {
          id: 'embed-query-action',
          run: async (ctx) => {
            const query = ctx.data.query as string;
            
            // Validate query
            if (!query || query.trim().length === 0) {
              throw new Error('Query cannot be empty');
            }
            
            if (query.length > 1000) {
              throw new Error('Query too long (max 1000 characters)');
            }
            
            console.log(`\n🔍 Searching for: "${query}"\n`);
            
            // Access services safely
            const services = getServices<{ embeddings: any; vectors: any; secrets: any }>(ctx as any);
            
            // Generate embedding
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
          },
          onError: async (err, ctx) => {
            const error = err as Error;
            console.error('❌ Failed to embed query:', error.message);
            throw err;
          }
        }
      ],
      policy: {
        timeoutMs: 10000,
        retries: 2,
        retryDelayMs: 1000
      }
    })
    
    // Step 2: Search vector database for relevant documents
    .node('searchDocs', {
      label: 'Search Documents',
      execute: [
        {
          id: 'search-docs-action',
          run: async (ctx) => {
            const queryEmbedding = ctx.data.queryEmbedding as number[];
            
            if (!queryEmbedding || queryEmbedding.length === 0) {
              throw new Error('Query embedding is missing');
            }
            
            // Access services safely
            const services = getServices<{ embeddings: any; vectors: any; secrets: any }>(ctx as any);
            
            // Search vector database
            const results = await services.vectors.query({
              vector: queryEmbedding,
              topK: 5,
              minScore: 0.5
            });
            
            // Log results
            if (results.length === 0) {
              console.log('   ⚠️  No relevant documents found\n');
            } else {
              console.log(`   📄 Found ${results.length} relevant documents:\n`);
              results.forEach((doc: any, i: number) => {
                console.log(`   ${i + 1}. ${doc.id} (score: ${doc.score?.toFixed(3)})`);
              });
              console.log('');
            }
            
            return propose(ctx, {
              op: 'set',
              path: 'data.retrievedDocs',
              value: results,
              ts: Date.now(),
              by: 'search-docs-action'
            });
          },
          onError: async (err, ctx) => {
            const error = err as Error;
            console.error('❌ Failed to search documents:', error.message);
            throw err;
          }
        }
      ],
      policy: {
        timeoutMs: 10000,
        retries: 2,
        retryDelayMs: 1000
      }
    })
    
    // Step 3: Build prompt for LLM
    .node('buildPrompt', {
      label: 'Build Prompt',
      execute: [
        {
          id: 'build-context-action',
          run: async (ctx) => {
            const query = ctx.data.query as string;
            const docs = ctx.data.retrievedDocs as Array<{
              id: string;
              document: string;
              score?: number;
              metadata?: Record<string, unknown>;
            }>;
            
            // Handle case where no documents were found
            if (!docs || docs.length === 0) {
              return propose(ctx, {
                op: 'set',
                path: 'data.answer',
                value: {
                  content: 'I could not find any relevant documents to answer your question. Please try rephrasing or ask about a different topic.',
                  role: 'assistant'
                },
                ts: Date.now(),
                by: 'build-context-action'
              });
            }
            
            // Build context from retrieved documents
            const context = docs
              .map((doc, i) => `[Document ${i + 1}]\n${doc.document}`)
              .join('\n\n');
            
            const userPrompt = `Question: ${query}\n\nRelevant Documents:\n${context}\n\nPlease provide a clear, concise answer based on the documents above.`;
            
            // Build messages array for LLM
            const messages = [
              {
                role: 'system',
                content: 'You are a helpful documentation assistant. Answer questions based ONLY on the provided documents. If the documents don\'t contain enough information, say so.'
              },
              {
                role: 'user',
                content: userPrompt
              }
            ];
            
            return propose(ctx, {
              op: 'set',
              path: 'data.messages',
              value: messages,
              ts: Date.now(),
              by: 'build-context-action'
            });
          }
        }
      ]
    })
    
    // Step 4: Generate answer using LLM
    .node('generateAnswer', {
      label: 'Generate Answer',
      type: 'llmnode',
      execute: [
        {
          id: 'log-generation',
          run: async (ctx) => {
            console.log('🤔 Generating answer...\n');
            return ctx;
          }
        }
      ],
      meta: {
        llm: gpt4o({
          messagesPath: 'data.messages',
          temperature: 0.3,
          maxTokens: 500,
          responseStorePath: 'data.answer'
        })
      },
      policy: {
        timeoutMs: 30000,
        retries: 2,
        retryDelayMs: 2000
      }
    })
    
    .edge('embedQuery', 'searchDocs')
    .edge('searchDocs', 'buildPrompt')
    .edge('buildPrompt', 'generateAnswer')
    .start('embedQuery')
    .build();

  // Interactive query loop
  const rl = createInterface({
    input: process.stdin,
    output: process.stdout
  });

  const askQuestion = () => {
    rl.question('\n💬 Ask a question (or "exit" to quit): ', async (input) => {
      const query = input.trim();
      
      if (query.toLowerCase() === 'exit') {
        console.log('\n👋 Goodbye!\n');
        rl.close();
        return;
      }
      
      if (!query) {
        askQuestion();
        return;
      }
      
      try {
        const manager = new Manager(queryGraph, {
          maxSteps: 100,
          nodeTimeoutMs: 30000
        });
        
        const runId = await manager.start({
          initialContext: { 
            data: { query },
            services: {
                secrets,
                vectors,
                embeddings
            }
          } 
        });
        
        // Get the final snapshot
        const snapshot = await manager.getSnapshot(runId);
        
        // Check execution status
        if (snapshot?.status === 'failed') {
          const error = (snapshot as any).error;
          console.error('\n❌ Query failed:', error?.message || 'Unknown error');
          console.error('   Failed at node:', error?.nodeId || 'Unknown');
          askQuestion();
          return;
        }
        
        if (snapshot?.status !== 'completed') {
          console.error('\n❌ Query did not complete successfully');
          askQuestion();
          return;
        }
        
        // Extract answer from response
        const answerData = snapshot.ctx.data.answer as any;
        const answer = answerData?.content || 'No answer generated';
        
        // Display answer
        console.log('\n📝 Answer:');
        console.log('─'.repeat(60));
        console.log(answer);
        console.log('─'.repeat(60));
        
        askQuestion();
      } catch (error: any) {
        console.error('\n❌ Error:', error.message || error);
        askQuestion();
      }
    });
  };

  console.log('Ready! Ask questions about your documents.\n');
  askQuestion();
}

main();
