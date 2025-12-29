import 'dotenv/config';
import { ManagedCyclicGraph, Manager, propose, getServices } from '@quarry-systems/managed-cyclic-graph';
import { createChromaVector } from '@quarry-systems/mcg-vector-chroma';
import { getOpenAIEmbeddingAdapter } from '@quarry-systems/mcg-openai';
import { defaultSecretsAdapter } from '@quarry-systems/mcg-secrets';
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';

/**
 * RAG Document Ingestion Workflow
 * 
 * This graph implements a document ingestion pipeline:
 * 1. Loads documents from ./sample-docs directory
 * 2. Chunks text into manageable pieces (max 500 chars)
 * 3. Generates embeddings using OpenAI
 * 4. Stores vectors in Chroma vector database
 * 
 * Features:
 * - Proper error handling and validation
 * - Batch processing for efficiency
 * - Immutable context updates via propose()
 * - Progress tracking
 */

async function main() {
  console.log('🚀 Starting document ingestion...\n');

  // Initialize services
  const secrets = defaultSecretsAdapter();
  const vectors = await createChromaVector({ 
    collection: 'doc_qa',
    url: process.env.CHROMA_URL 
  });
  const embeddings = getOpenAIEmbeddingAdapter();

  // Build ingestion graph
  const ingestGraph = new ManagedCyclicGraph('rag-ingest-graph')
    
    // Step 1: Load documents from sample-docs directory
    .node('loadDocs', {
      label: 'Load Documents',
      execute: [
        {
          id: 'load-docs-action',
          run: async (ctx) => {
            console.log('📂 Loading documents...');
            
            const docsDir = join(process.cwd(), 'sample-docs');
            
            // Validate directory exists
            try {
              const files = readdirSync(docsDir).filter(f => f.endsWith('.md') || f.endsWith('.txt'));
              
              if (files.length === 0) {
                throw new Error(`No .md or .txt files found in ${docsDir}`);
              }
              
              const documents = files.map(file => {
                const content = readFileSync(join(docsDir, file), 'utf-8');
                return {
                  id: file,
                  content,
                  metadata: { filename: file, source: 'sample-docs' }
                };
              });
              
              console.log(`   ✓ Loaded ${documents.length} documents\n`);
              
              return propose(ctx, {
                op: 'set',
                path: 'data.documents',
                value: documents,
                ts: Date.now(),
                by: 'load-docs-action'
              });
            } catch (error: any) {
              console.error(`   ❌ Failed to load documents: ${error.message}`);
              throw error;
            }
          }
        }
      ],
      policy: {
        timeoutMs: 30000,
        retries: 1
      }
    })
    
    // Step 2: Chunk documents into smaller pieces
    .node('chunkDocs', {
      label: 'Chunk Documents',
      execute: [
        {
          id: 'chunk-docs-action',
          run: async (ctx) => {
            console.log('✂️  Chunking documents...');
            
            const documents = ctx.data.documents as Array<{
              id: string;
              content: string;
              metadata: Record<string, unknown>;
            }>;
            
            if (!documents || documents.length === 0) {
              throw new Error('No documents to chunk');
            }
            
            const chunks: Array<{
              id: string;
              text: string;
              metadata: Record<string, unknown>;
            }> = [];
            
            // Simple chunking: split by paragraphs, max 500 chars
            for (const doc of documents) {
              const paragraphs = doc.content.split('\n\n').filter(p => p.trim());
              
              let chunkIndex = 0;
              for (const para of paragraphs) {
                if (para.length > 500) {
                  // Split long paragraphs by sentences
                  const sentences = para.split('. ');
                  let currentChunk = '';
                  
                  for (const sentence of sentences) {
                    if (currentChunk.length + sentence.length > 500) {
                      if (currentChunk) {
                        chunks.push({
                          id: `${doc.id}-chunk-${chunkIndex++}`,
                          text: currentChunk.trim(),
                          metadata: { ...doc.metadata, chunkIndex }
                        });
                      }
                      currentChunk = sentence;
                    } else {
                      currentChunk += (currentChunk ? '. ' : '') + sentence;
                    }
                  }
                  
                  if (currentChunk) {
                    chunks.push({
                      id: `${doc.id}-chunk-${chunkIndex++}`,
                      text: currentChunk.trim(),
                      metadata: { ...doc.metadata, chunkIndex }
                    });
                  }
                } else {
                  chunks.push({
                    id: `${doc.id}-chunk-${chunkIndex++}`,
                    text: para.trim(),
                    metadata: { ...doc.metadata, chunkIndex }
                  });
                }
              }
            }
            
            console.log(`   ✓ Created ${chunks.length} chunks\n`);
            
            return propose(ctx, {
              op: 'set',
              path: 'data.chunks',
              value: chunks,
              ts: Date.now(),
              by: 'chunk-docs-action'
            });
          }
        }
      ],
      policy: {
        timeoutMs: 30000,
        retries: 1
      }
    })
    
    // Step 3: Generate embeddings for all chunks
    .node('embedChunks', {
      label: 'Generate Embeddings',
      execute: [
        {
          id: 'embed-chunks-action',
          run: async (ctx) => {
            console.log('🧮 Generating embeddings...');
            
            const chunks = ctx.data.chunks as Array<{
              id: string;
              text: string;
              metadata: Record<string, unknown>;
            }>;
            
            if (!chunks || chunks.length === 0) {
              throw new Error('No chunks to embed');
            }
            
            // Access services safely
            const services = getServices<{ embeddings: any; vectors: any }>(ctx as any);
            
            // Batch embed (OpenAI supports up to 2048 texts per request)
            const batchSize = 100;
            const embeddedChunks = [];
            
            for (let i = 0; i < chunks.length; i += batchSize) {
              const batch = chunks.slice(i, i + batchSize);
              const texts = batch.map(c => c.text);
              
              try {
                const result = await services.embeddings.embed({
                  input: texts,
                  model: 'text-embedding-3-small'
                });
                
                for (let j = 0; j < batch.length; j++) {
                  embeddedChunks.push({
                    ...batch[j],
                    embedding: result.embeddings[j]
                  });
                }
                
                console.log(`   Embedded ${Math.min(i + batchSize, chunks.length)}/${chunks.length} chunks`);
              } catch (error: any) {
                console.error(`   ❌ Failed to embed batch ${i}-${i + batchSize}: ${error.message}`);
                throw error;
              }
            }
            
            console.log(`   ✓ Generated ${embeddedChunks.length} embeddings\n`);
            
            return propose(ctx, {
              op: 'set',
              path: 'data.embeddedChunks',
              value: embeddedChunks,
              ts: Date.now(),
              by: 'embed-chunks-action'
            });
          }
        }
      ],
      policy: {
        timeoutMs: 120000,
        retries: 2,
        retryDelayMs: 2000
      }
    })
    
    // Step 4: Store vectors in Chroma database
    .node('storeVectors', {
      label: 'Store Vectors',
      execute: [
        {
          id: 'store-vectors-action',
          run: async (ctx) => {
            console.log('💾 Storing vectors in Chroma...');
            
            const embeddedChunks = ctx.data.embeddedChunks as Array<{
              id: string;
              text: string;
              embedding: number[];
              metadata: Record<string, unknown>;
            }>;
            
            if (!embeddedChunks || embeddedChunks.length === 0) {
              throw new Error('No embedded chunks to store');
            }
            
            // Access services safely
            const services = getServices<{ embeddings: any; vectors: any }>(ctx as any);
            
            // Store in batches
            const batchSize = 100;
            for (let i = 0; i < embeddedChunks.length; i += batchSize) {
              const batch = embeddedChunks.slice(i, i + batchSize);
              
              try {
                // Convert to VectorItem format expected by the adapter
                const vectorItems = batch.map(c => ({
                  id: c.id,
                  vector: c.embedding,
                  metadata: c.metadata,
                  document: c.text
                }));
                
                await services.vectors.upsert(vectorItems);
                
                console.log(`   Stored ${Math.min(i + batchSize, embeddedChunks.length)}/${embeddedChunks.length} vectors`);
              } catch (error: any) {
                console.error(`   ❌ Failed to store batch ${i}-${i + batchSize}: ${error.message}`);
                throw error;
              }
            }
            
            console.log(`   ✓ Stored ${embeddedChunks.length} vectors\n`);
            
            return propose(ctx, {
              op: 'set',
              path: 'data.stored',
              value: embeddedChunks.length,
              ts: Date.now(),
              by: 'store-vectors-action'
            });
          }
        }
      ],
      policy: {
        timeoutMs: 120000,
        retries: 2,
        retryDelayMs: 2000
      }
    })
    
    .edge('loadDocs', 'chunkDocs')
    .edge('chunkDocs', 'embedChunks')
    .edge('embedChunks', 'storeVectors')
    .start('loadDocs')
    .build();

  // Execute ingestion
  const manager = new Manager(ingestGraph, {
    maxSteps: 100,
    nodeTimeoutMs: 120000
  });
  
  try {
    const runId = await manager.start({
      initialContext: { 
        data: {},
        injected: {
          services: {
            secrets,
            vectors,
            embeddings
          }
        }
      }
    });
    
    // Get final snapshot
    const snapshot = await manager.getSnapshot(runId);
    
    if (snapshot?.status === 'completed') {
      const stored = snapshot.ctx.data.stored as number;
      console.log(`✅ Ingestion complete! Stored ${stored} vectors\n`);
    } else if (snapshot?.status === 'failed') {
      const error = (snapshot as any).error;
      console.error('❌ Ingestion failed:', error?.message || 'Unknown error');
      console.error('   Failed at node:', error?.nodeId || 'Unknown');
      process.exit(1);
    } else {
      console.error('❌ Ingestion did not complete successfully');
      process.exit(1);
    }
  } catch (error: any) {
    console.error('❌ Ingestion failed:', error.message || error);
    process.exit(1);
  }
}

main();
