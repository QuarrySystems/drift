# RAG Documentation Q&A System

A production-ready Retrieval-Augmented Generation (RAG) system built with MCG (Managed Cyclic Graph) that allows you to ask questions about your documentation.

## Features

- 📚 **Document Ingestion** - Load and process markdown/text files with validation
- 🔍 **Semantic Search** - Find relevant content using vector similarity
- 🤖 **AI-Powered Answers** - Generate accurate answers using GPT-4o
- 💬 **Interactive CLI** - Ask questions in real-time
- ✅ **Error Handling** - Comprehensive error handling and retries
- 🔄 **Immutable Updates** - Context updates via `propose()` pattern
- ⚡ **Batch Processing** - Efficient batch embedding and storage
- 🛡️ **Input Validation** - Query and document validation

## Architecture

This example demonstrates MCG's plugin system with two workflows:

### Ingestion Workflow
```
Load Docs → Chunk Text → Generate Embeddings → Store in Chroma
```

### Query Workflow
```
User Question → Embed Query → Search Vectors → Generate Answer
```

## Prerequisites

1. **Node.js** 18+ and npm/pnpm
2. **Docker** (for Chroma vector database)
3. **OpenAI API Key**

## Setup

### 1. Install Dependencies

From the repository root:

```bash
npm install
```

### 2. Start Chroma Vector Database

```bash
docker run -p 8000:8000 chromadb/chroma
```

Leave this running in a separate terminal.

### 3. Configure Environment

```bash
cd examples/rag-doc-qa
cp .env.example .env
```

Edit `.env` and add your OpenAI API key:

```env
OPENAI_API_KEY=sk-your-key-here
CHROMA_URL=http://localhost:8000
```

### 4. Add Documents

Sample documents are provided in `sample-docs/` directory. You can add your own markdown or text files there:

```bash
# Add your .md or .txt files to sample-docs/
cp your-docs/*.md sample-docs/
```

The ingestion script will automatically discover and process all `.md` and `.txt` files.

## Usage

### Ingest Documents

Process and index your documents:

```bash
npm run ingest
```

This will:
1. Load all `.md` and `.txt` files from `sample-docs/`
2. Validate and split them into chunks (~500 chars)
3. Generate embeddings using OpenAI (batch processing)
4. Store vectors in Chroma with retry logic
5. Report progress and final count

### Query the System

Start the interactive Q&A session:

```bash
npm run query
```

Example interaction:

```
🤖 RAG Documentation Q&A System

Ready! Ask questions about your documents.

💬 Ask a question (or "exit" to quit): What is MCG?

🔍 Searching for: "What is MCG?"

📚 Found 5 relevant documents:

   1. README.md (score: 0.892)
   2. PLUGINS.md (score: 0.845)
   3. concepts.md (score: 0.823)
   4. getting-started.md (score: 0.801)
   5. architecture.md (score: 0.789)

🤔 Generating answer...

📝 Answer:
────────────────────────────────────────────────────────────
MCG (Managed Cyclic Graph) is a TypeScript framework for building
stateful, event-driven workflows using directed graphs. It provides
a declarative API for defining nodes, edges, and execution logic,
with built-in support for error handling, retries, and state
management.
────────────────────────────────────────────────────────────
```

## Project Structure

```
rag-doc-qa/
├── src/
│   ├── ingest.ts          # Document ingestion workflow (refactored)
│   └── query.ts           # Query and answer workflow (refactored)
├── sample-docs/           # Your documentation files
│   ├── getting-started.md
│   ├── plugins-guide.md
│   └── ...               # Add your docs here
├── package.json
├── tsconfig.json
├── .env.example
└── README.md
```

## How It Works

### Services Used

This example uses MCG's plugin system with three infrastructure services:

1. **`@quarry-systems/mcg-secrets`** - Manages API keys
2. **`@quarry-systems/mcg-vector-chroma`** - Vector storage and search
3. **`@quarry-systems/mcg-openai`** - Embeddings and LLM

All services are accessed via `ctx.services` for portability and testability.

### Ingestion Graph

```typescript
// Create services plugin
const servicesPlugin = {
  name: 'ingest-services',
  version: '1.0.0',
  services: { secrets, vectors, embeddings }
};

const ingestGraph = new ManagedCyclicGraph('rag-ingest-graph')
  .use(servicesPlugin as any)
  
  .node('loadDocs', {
    execute: [{
      id: 'load-docs-action',
      run: async (ctx) => {
        // Load and validate documents
        return propose(ctx, { /* ... */ });
      }
    }],
    policy: { timeoutMs: 30000, retries: 1 }
  })
  
  .node('chunkDocs', {
    execute: [{ /* Chunk with validation */ }],
    policy: { timeoutMs: 30000, retries: 1 }
  })
  
  .node('embedChunks', {
    execute: [{ /* Batch embed with error handling */ }],
    policy: { timeoutMs: 120000, retries: 2 }
  })
  
  .node('storeVectors', {
    execute: [{ /* Batch store with retries */ }],
    policy: { timeoutMs: 120000, retries: 2 }
  })
  
  .edge('loadDocs', 'chunkDocs')
  .edge('chunkDocs', 'embedChunks')
  .edge('embedChunks', 'storeVectors')
  .start('loadDocs')
  .build();
```

### Query Graph

```typescript
// Create services plugin
const servicesPlugin = {
  name: 'rag-services',
  version: '1.0.0',
  services: { secrets, vectors, embeddings }
};

const queryGraph = new ManagedCyclicGraph('rag-query-graph')
  .use(mcgOpenAIPlugin)
  .use(servicesPlugin as any)
  
  .node('embedQuery', {
    execute: [{
      id: 'embed-query-action',
      run: async (ctx) => {
        // Validate query (length, emptiness)
        // Generate embedding
        return propose(ctx, { /* ... */ });
      },
      onError: async (err, ctx) => {
        console.error('Failed to embed query:', err.message);
        throw err;
      }
    }],
    policy: { timeoutMs: 10000, retries: 2 }
  })
  
  .node('searchDocs', {
    execute: [{ /* Search with validation */ }],
    policy: { timeoutMs: 10000, retries: 2 }
  })
  
  .node('generateAnswer', {
    type: 'llmnode',  // Handled by mcgOpenAIPlugin
    execute: [{ /* Build prompt, handle no results */ }],
    meta: { llm: gpt4o({ /* ... */ }) },
    policy: { timeoutMs: 30000, retries: 2 }
  })
  
  .edge('embedQuery', 'searchDocs')
  .edge('searchDocs', 'generateAnswer')
  .start('embedQuery')
  .build();
```

## Customization

### Adjust Chunk Size

Edit `src/ingest.ts`, line ~132:

```typescript
if (para.length > 500) {  // Change chunk size here
  // Split long paragraphs by sentences
```

### Change Search Parameters

Edit `src/query.ts`, line ~120:

```typescript
const results = await services.vectors.query(
  queryEmbedding,
  { 
    topK: 5,        // Number of results
    minScore: 0.5   // Minimum similarity score
  }
);
```

### Adjust Retry and Timeout Policies

Each node has configurable policies:

```typescript
.node('myNode', {
  execute: [{ /* ... */ }],
  policy: {
    timeoutMs: 30000,      // 30 second timeout
    retries: 2,            // Retry twice on failure
    retryDelayMs: 1000     // Wait 1s between retries
  }
})
```

### Use Different LLM

Edit `src/query.ts`, line ~210:

```typescript
meta: {
  llm: gpt4o({  // Change to gpt4oMini() for cheaper/faster
    systemPrompt: 'You are a helpful documentation assistant...',
    temperature: 0.3,  // Lower = more deterministic
    maxTokens: 500     // Adjust response length
  })
}
```

## Troubleshooting

### "Cannot connect to Chroma"

Ensure Docker is running and Chroma is accessible:

```bash
curl http://localhost:8000/api/v1/heartbeat
```

### "OpenAI API Error"

Check your API key in `.env` and ensure you have credits.

### "No documents found"

Ensure you have `.md` or `.txt` files in the `sample-docs/` directory.

### "Query too long" or "Query cannot be empty"

The refactored implementation validates queries:
- Minimum: 1 character (after trimming)
- Maximum: 1000 characters

Adjust validation in `src/query.ts` if needed.

## Key Refactoring Improvements

This example has been refactored to follow MCG best practices:

✅ **Immutable Context Updates** - All updates use `propose()` instead of object spreading  
✅ **Error Handling** - Every node has `onError` handlers and try-catch blocks  
✅ **Input Validation** - Queries and documents are validated before processing  
✅ **Retry Policies** - Configurable retries with exponential backoff  
✅ **Timeouts** - Per-node timeout configuration  
✅ **Batch Processing** - Efficient batch operations for embeddings and storage  
✅ **Progress Tracking** - Clear console output showing progress  
✅ **Service Injection** - Clean plugin-based service injection  
✅ **Type Safety** - Proper TypeScript types throughout  

## Next Steps

- **Add more documents** - Expand your knowledge base
- **Tune parameters** - Adjust chunk size, search topK, timeouts, retries
- **Add filters** - Filter by document metadata (source, date, etc.)
- **Implement caching** - Cache embeddings to reduce API calls
- **Add streaming** - Stream LLM responses in real-time
- **Add monitoring** - Track metrics via `ctx.metrics`
- **Deploy to Render** - Host as a web service

## Learn More

### MCG Documentation
- [Main Guide](../../ai_agent.md) - Core concepts and quick reference
- [Context Management](../../ai_agent_context.md) - Deep dive into context and state
- [Plugin System](../../ai_agent_plugins.md) - Building and using plugins
- [Execution System](../../ai_agent_execution.md) - Manager and Traverser details
- [Common Patterns](../../ai_agent_patterns.md) - Production-ready patterns

### External Resources
- [OpenAI Embeddings](https://platform.openai.com/docs/guides/embeddings)
- [Chroma Vector Database](https://docs.trychroma.com/)
- [RAG Overview](https://www.pinecone.io/learn/retrieval-augmented-generation/)

## License

MIT
