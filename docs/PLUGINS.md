# MCG Plugin System Guide

## Overview

The Managed Cyclic Graph (MCG) plugin system supports two types of plugins:

1. **Execution Plugins** - Provide custom node handlers for graph execution
2. **Infrastructure Plugins** - Provide runtime services/adapters (secrets, storage, retrieval, etc.)

Both types can be registered using the `.use()` method on `ManagedCyclicGraph`.

> **Terminology Note:** We use "Execution" and "Infrastructure" rather than "Node" and "Service" to describe behavior rather than implementation. This makes the distinction clearer and supports future DSL expansion.

---

## Plugin Types

### Execution Plugins

Execution plugins provide **node handlers** that execute custom logic during graph traversal. They extend the graph's capabilities with new node types.

**Characteristics:**
- Registered via `Plugin.nodes`
- Execute during graph traversal
- Receive context and return modified context
- Keyed by node type or ID
- **Must be stateless** - all state flows through `ctx`
- Examples: HTTP requests, timers, LLM calls, event listeners

**Interface:**
```typescript
interface Plugin<TServices extends Record<string, any> = Record<string, any>> {
  name?: string;
  version?: string;
  compatibleWith?: string;
  
  nodes?: Record<string, NodeHandler>;
  services?: Partial<TServices>;
  
  onInit?(args: { services: Partial<TServices> }): Promise<void> | void;
  onDispose?(args: { services: Partial<TServices> }): Promise<void> | void;
}

type NodeHandler = (args: {
  ctx: Ctx;
  node: NodeDef;
  runId: string;
  step: number;
}) => Promise<Ctx> | Ctx;
```

**Handler Resolution Order:**

> Node handlers are selected by:
> 1. `node.id` match (if handler exists for specific node ID), else
> 2. `node.type` match (if node has type field)
>
> If no handler is found, execution fails with `UnknownNodeTypeError`.

**Stateless Requirement:**

> ⚠️ **Critical Rule:** Execution plugins **must not** retain state between executions.
> All state must flow through `ctx` or services.

```typescript
// ❌ BAD: Stateful node handler
let counter = 0;
const handler = async ({ ctx }) => {
  counter++; // State leaks across executions!
  return ctx;
};

// ✅ GOOD: Stateless node handler
const handler = async ({ ctx }) => {
  const counter = (ctx.data.counter ?? 0) + 1;
  return {
    ...ctx,
    data: { ...ctx.data, counter }
  };
};
```

This matters for:
- Retries and replays
- Parallel execution
- Distributed execution
- Partial resumption

### Infrastructure Plugins

Infrastructure plugins provide **adapters and services** that are available throughout graph execution via `ctx.services`.

**Characteristics:**
- Registered via `Plugin.services`
- Available in `ctx.services` during execution
- Provide infrastructure (secrets, storage, retrieval, vectors)
- Can be stateful (connections, caches)
- Support lifecycle hooks for cleanup
- Examples: secrets resolution, database storage, vector search

**Interface:**
```typescript
interface Plugin<TServices extends Record<string, any> = Record<string, any>> {
  name?: string;
  version?: string;
  compatibleWith?: string;
  
  nodes?: Record<string, NodeHandler>;
  services?: Partial<TServices>;
  
  onInit?(args: { services: Partial<TServices> }): Promise<void> | void;
  onDispose?(args: { services: Partial<TServices> }): Promise<void> | void;
}
```

**Service Access Contract:**

> ⚠️ **Primary Access Pattern:** Services are **always** accessed via `ctx.services`

```typescript
// ✅ GOOD: Access via ctx.services (portable, testable)
const handler = async ({ ctx }) => {
  const apiKey = await ctx.services.secrets.resolve('env:API_KEY');
  const results = await ctx.services.vectors.query(embedding, { topK: 5 });
  return ctx;
};

// ⚠️ AVOID: Direct closure access (not portable)
const secrets = defaultSecretsAdapter();
const handler = async ({ ctx }) => {
  const apiKey = await secrets.resolve('env:API_KEY'); // Closure leak
  return ctx;
};
```

**Why `ctx.services`?**
- ✅ Works in distributed/hosted runners
- ✅ Makes node handlers pure and portable
- ✅ Enables service mocking and replay
- ✅ Avoids closure leakage in long-running graphs

> **Note:** `builder.getServices()` is available for debugging and setup, but is **not portable** to hosted execution.

---

## Plugin Lifecycle

Plugins support optional lifecycle hooks for resource management:

```typescript
const myPlugin: Plugin = {
  name: 'my-plugin',
  version: '1.0.0',
  compatibleWith: '^0.2.0',
  
  services: {
    database: createDatabaseConnection()
  },
  
  async onInit(services) {
    // Called once when Manager is created
    console.log('Initializing plugin...');
    await services.database.connect();
  },
  
  async onDispose(services) {
    // Called when Manager is disposed
    console.log('Cleaning up plugin...');
    await services.database.disconnect();
  }
};
```

**Lifecycle Timing:**
- `onInit`: Called once per Manager instance after all plugins are registered
- `onDispose`: Called when Manager is disposed (in reverse registration order)

**Service Isolation:**
- Each plugin receives **only its own services** in lifecycle hooks
- This prevents cross-plugin dependencies and ensures clean isolation
- Plugins cannot accidentally depend on services from other plugins

**Benefits:**
- Predictable cleanup
- Hosted execution safety
- Auto-close adapters
- Resource leak prevention
- Plugin isolation for third-party plugins

---

## Available Plugins

### Execution Plugins

| Plugin | Purpose | Node Types | Usage |
|--------|---------|------------|-------|
| **mcg-http** | HTTP requests | `http` | Make REST API calls |
| **mcg-timer** | Delays & scheduling | `timer` | Sleep, wait, cron schedules |
| **mcg-event-listener** | Event handling | `event-listener` | Webhooks, polling, pub/sub |
| **mcg-openai** | LLM completions | `llm` | GPT-4, GPT-3.5 chat |

### Infrastructure Plugins

| Plugin | Purpose | Service Type | Usage |
|--------|---------|--------------|-------|
| **mcg-secrets** | Secrets resolution | `SecretsAdapter` | Resolve env vars, literals |
| **mcg-secrets-ssm** | AWS SSM secrets | `SecretsAdapter` | Resolve AWS SSM parameters |
| **mcg-store-sqlite** | Run persistence | `RunStoreAdapter` | Store graph execution state |
| **mcg-retrieval-sqlite** | Full-text search | `RetrievalAdapter` | SQLite FTS queries |
| **mcg-vector-chroma** | Vector search | `VectorAdapter` | Semantic search with Chroma |

### Hybrid Plugins (Execution + Infrastructure)

Some plugins provide both execution handlers and infrastructure services:

| Plugin | Provides | Pattern |
|--------|----------|---------|
| **mcg-openai** | LLM nodes + Embedding service | Execution + Infrastructure |

**Hybrid Plugin Pattern:**

> If a node depends on a service, they **should ship together** unless the service is intentionally swappable.

```typescript
export const openAIPlugin: Plugin = {
  name: 'openai',
  version: '1.0.0',
  
  // Execution: LLM node handlers
  nodes: {
    llm: llmHandler,
    'llm-stream': streamHandler
  },
  
  // Infrastructure: Embedding service
  services: {
    embeddings: createEmbeddingAdapter()
  }
};
```

This prevents:
- Mismatched adapters
- Runtime surprises
- Version skew

---

## Usage Patterns

### Registering Execution Plugins

```typescript
import { ManagedCyclicGraph } from '@quarry-systems/managed-cyclic-graph';
import { httpPlugin } from '@quarry-systems/mcg-http';
import { timerPlugin } from '@quarry-systems/mcg-timer';

const graph = new ManagedCyclicGraph()
  .use(httpPlugin)
  .use(timerPlugin)
  .node('fetchData', {
    type: 'http',
    meta: {
      url: 'https://api.example.com/data',
      method: 'GET'
    }
  })
  .node('wait', {
    type: 'timer',
    meta: {
      sleepMs: 5000
    }
  })
  .build();
```

### Registering Infrastructure Plugins

```typescript
import { ManagedCyclicGraph } from '@quarry-systems/managed-cyclic-graph';
import { defaultSecretsAdapter } from '@quarry-systems/mcg-secrets';
import { createSQLiteStore } from '@quarry-systems/mcg-store-sqlite';
import { createChromaVector } from '@quarry-systems/mcg-vector-chroma';

// Create service instances
const secrets = defaultSecretsAdapter();
const store = createSQLiteStore({ filename: './data/mcg.db' });
const vectors = await createChromaVector({ collection: 'my_docs' });

// Register services
const graph = new ManagedCyclicGraph()
  .use({
    services: {
      secrets,
      store,
      vectors
    }
  })
  .node('processData', {
    label: 'Process with services',
    execute: [
      async (ctx) => {
        // ✅ Access services via ctx.services
        const apiKey = await ctx.services.secrets.resolve('env:API_KEY');
        const results = await ctx.services.vectors.query([0.1, 0.2, 0.3], { topK: 5 });
        
        return {
          ...ctx,
          data: { ...ctx.data, results }
        };
      }
    ]
  })
  .build();
```

### Registering Both

```typescript
import { ManagedCyclicGraph } from '@quarry-systems/managed-cyclic-graph';
import { httpPlugin } from '@quarry-systems/mcg-http';
import { defaultSecretsAdapter } from '@quarry-systems/mcg-secrets';

const secrets = defaultSecretsAdapter();

const graph = new ManagedCyclicGraph()
  .use(httpPlugin)
  .use({ services: { secrets } })
  
  // First resolve the API key
  .node('getApiKey', {
    execute: [
      async (ctx) => {
        const apiKey = await ctx.services.secrets.resolve('env:API_KEY');
        return {
          ...ctx,
          data: { ...ctx.data, apiKey }
        };
      }
    ]
  })
  
  // Then use the http plugin node type
  .node('callAPI', {
    type: 'http',
    meta: {
      url: 'https://api.example.com/data',
      method: 'GET',
      headers: {
        'Authorization': 'Bearer ${ctx.data.apiKey}'
      }
    }
  })
  
  .edge('getApiKey', 'callAPI')
  .start('getApiKey')
  .build();
```

---

## RAG Example

Here's a complete Retrieval-Augmented Generation (RAG) workflow showcasing both plugin types:

```typescript
import { ManagedCyclicGraph } from '@quarry-systems/managed-cyclic-graph';
import { openAIPlugin } from '@quarry-systems/mcg-openai';
import { createChromaVector } from '@quarry-systems/mcg-vector-chroma';

// Infrastructure: Vector store
const vectors = await createChromaVector({ collection: 'docs' });

const ragGraph = new ManagedCyclicGraph()
  // Register execution + infrastructure
  .use(openAIPlugin)
  .use({
    services: {
      vectors
    }
  })
  
  // Step 1: Embed the user query using embedding service
  .node('embedQuery', {
    execute: [
      async (ctx) => {
        const embedding = await ctx.services.embeddings.embed({
          input: ctx.data.query
        });
        
        return {
          ...ctx,
          data: { ...ctx.data, queryEmbedding: embedding.embeddings[0] }
        };
      }
    ]
  })
  
  // Step 2: Search for relevant documents
  .node('searchDocs', {
    execute: [
      async (ctx) => {
        const results = await ctx.services.vectors.query(
          ctx.data.queryEmbedding,
          { topK: 5, minScore: 0.7 }
        );
        
        return {
          ...ctx,
          data: { ...ctx.data, docs: results }
        };
      }
    ]
  })
  
  // Step 3: Generate answer with LLM execution plugin
  .node('generateAnswer', {
    type: 'llm',
    meta: {
      model: 'gpt-4o',
      messages: [
        {
          role: 'system',
          content: 'Answer the question using only the provided documents.'
        },
        {
          role: 'user',
          content: `
            Question: {{data.query}}
            
            Documents:
            {{#each data.docs}}
            - {{this.document}}
            {{/each}}
          `
        }
      ]
    }
  })
  
  .edge('embedQuery', 'searchDocs')
  .edge('searchDocs', 'generateAnswer')
  .start('embedQuery')
  .build();

// Execute RAG query
const result = await ragGraph.run({
  input: { query: 'What is machine learning?' }
});

console.log(result.data.answer);
```

This example demonstrates:
- ✅ Hybrid plugin usage (OpenAI: execution + infrastructure)
- ✅ Infrastructure plugin composition (vectors + retrieval)
- ✅ Service access via `ctx.services`
- ✅ Stateless node handlers
- ✅ Real-world AI orchestration

---

## Security & Isolation

> ⚠️ **Production Consideration:** Infrastructure plugins may handle secrets and external I/O.
> In hosted runtimes, plugins should be sandboxed and subject to allowlists (network, filesystem, env access).

This architecture enables:
- Plugin isolation for multi-tenant environments
- Network/filesystem access controls
- Secret management boundaries
- Audit logging per plugin

---

## When to Use Each Type

### Use Execution Plugins When:

✅ You need to **execute custom logic** during graph traversal  
✅ You want to **encapsulate reusable behavior** (HTTP calls, timers, etc.)  
✅ You need **node-specific configuration** (URL, timeout, retry logic)  
✅ You want to **extend the graph DSL** with new node types  
✅ The logic is **stateless** or **request-scoped**

**Examples:**
- Making HTTP requests
- Waiting/sleeping
- Calling LLMs
- Listening for events
- Transforming data

### Use Infrastructure Plugins When:

✅ You need **infrastructure services** available throughout execution  
✅ You want to **share state** across multiple nodes  
✅ You need **external adapters** (databases, APIs, caches)  
✅ The service has **lifecycle management** (connections, cleanup)  
✅ You want to **inject dependencies** into the graph

**Examples:**
- Secrets resolution
- Database connections
- Vector stores
- Caching layers
- External API clients

---

## Best Practices

### 1. Separation of Concerns

```typescript
// ✅ GOOD: Separate execution logic from infrastructure
const graph = new ManagedCyclicGraph()
  .use(httpPlugin)                    // Execution handlers
  .use({ services: { secrets } })     // Infrastructure
  .node('fetch', { type: 'http', ... });

// ❌ BAD: Mixing concerns
const graph = new ManagedCyclicGraph()
  .node('fetch', {
    execute: [
      async (ctx) => {
        // Hardcoded HTTP logic instead of using plugin
        const response = await fetch('...');
        return ctx;
      }
    ]
  });
```

### 2. Service Initialization

```typescript
// ✅ GOOD: Initialize services before graph creation
const secrets = defaultSecretsAdapter();
const store = createSQLiteStore({ filename: './data.db' });

const graph = new ManagedCyclicGraph()
  .use({ services: { secrets, store } });

// ❌ BAD: Lazy initialization in nodes
const graph = new ManagedCyclicGraph()
  .node('process', {
    execute: [
      async (ctx) => {
        const secrets = defaultSecretsAdapter(); // Creates new instance each time
        return ctx;
      }
    ]
  });
```

### 3. Type Safety

```typescript
// ✅ GOOD: Use typed service interfaces
import type { SecretsAdapter, VectorAdapter } from '@quarry-systems/mcg-contracts';

interface MyServices {
  secrets: SecretsAdapter;
  vectors: VectorAdapter;
}

const graph = new ManagedCyclicGraph<unknown, unknown, MyServices>()
  .use({ services: { secrets, vectors } });

// Now TypeScript knows about ctx.services.secrets and ctx.services.vectors
```

### 4. Plugin Composition

```typescript
// ✅ GOOD: Compose multiple plugins
const graph = new ManagedCyclicGraph()
  .use(httpPlugin)
  .use(timerPlugin)
  .use(llmPlugin)
  .use({
    services: {
      secrets,
      store,
      vectors
    }
  });

// Plugins can be chained and combined
```

### 5. Lifecycle Management

```typescript
// ✅ GOOD: Use lifecycle hooks for cleanup
const myPlugin: Plugin = {
  name: 'my-plugin',
  services: {
    database: createDatabase()
  },
  
  async onInit({ services }) {
    // Receives only this plugin's services
    await services.database.connect();
  },
  
  async onDispose({ services }) {
    // Receives only this plugin's services
    await services.database.close();
  }
};

// The framework will call onInit/onDispose automatically
```

### 6. Stateless Execution

```typescript
// ✅ GOOD: All state in ctx
const handler = async ({ ctx }) => {
  const count = (ctx.data.processCount ?? 0) + 1;
  return {
    ...ctx,
    data: { ...ctx.data, processCount: count }
  };
};

// ❌ BAD: Module-level state
let processCount = 0;
const handler = async ({ ctx }) => {
  processCount++; // Breaks retries, replays, parallel execution
  return ctx;
};
```

---

## Creating Custom Plugins

### Custom Execution Plugin

```typescript
import { Plugin, NodeHandler, Ctx } from '@quarry-systems/managed-cyclic-graph';

// Define your handler
const customHandler: NodeHandler = async ({ ctx, node, runId, step }) => {
  // Your custom logic here
  const result = await doSomething(node.meta);
  
  return {
    ...ctx,
    data: {
      ...ctx.data,
      [node.id]: result
    }
  };
};

// Export as plugin
export const customPlugin: Plugin = {
  name: 'custom-plugin',
  version: '1.0.0',
  compatibleWith: '^0.2.0',
  
  nodes: {
    'custom-type': customHandler
  }
};

// Usage
const graph = new ManagedCyclicGraph()
  .use(customPlugin)
  .node('myNode', {
    type: 'custom-type',
    meta: { /* config */ }
  });
```

### Custom Infrastructure Plugin

```typescript
// Define your service interface
export interface MyService {
  doSomething(input: string): Promise<string>;
  close(): void;
}

// Implement the service
export function createMyService(config: MyServiceConfig): MyService {
  // Initialize resources
  const connection = connect(config);
  
  return {
    async doSomething(input: string): Promise<string> {
      return connection.query(input);
    },
    
    close(): void {
      connection.disconnect();
    }
  };
}

// Export as plugin with lifecycle
export const myServicePlugin: Plugin = {
  name: 'my-service',
  version: '1.0.0',
  compatibleWith: '^0.2.0',
  
  services: {
    myService: createMyService({ endpoint: 'https://api.example.com' })
  },
  
  async onDispose({ services }) {
    // Only this plugin's services are passed
    services.myService.close();
  }
};

// Usage
const graph = new ManagedCyclicGraph()
  .use(myServicePlugin)
  .node('process', {
    execute: [
      async (ctx) => {
        const result = await ctx.services.myService.doSomething(ctx.data.input);
        return { ...ctx, data: { ...ctx.data, result } };
      }
    ]
  });
```

---

## Plugin Versioning

Plugins should declare their version and compatibility:

```typescript
export const myPlugin: Plugin = {
  name: 'my-plugin',
  version: '1.2.3',              // Plugin version (semver)
  compatibleWith: '^0.2.0',      // MCG core version range
  
  nodes: { /* ... */ },
  services: { /* ... */ }
};
```

**Benefits:**
- Plugin registry support
- Compatibility warnings
- Hosted plugin installs
- Version conflict detection

---

## Migration Guide

### From Direct Service Usage to Plugin System

**Before:**
```typescript
const graph = new ManagedCyclicGraph()
  .node('fetch', {
    execute: [
      async (ctx) => {
        const secrets = defaultSecretsAdapter();
        const apiKey = await secrets.resolve('env:API_KEY');
        // ... use apiKey
        return ctx;
      }
    ]
  });
```

**After:**
```typescript
const secrets = defaultSecretsAdapter();

const graph = new ManagedCyclicGraph()
  .use({ services: { secrets } })
  .node('fetch', {
    execute: [
      async (ctx) => {
        // ✅ Access via ctx.services
        const apiKey = await ctx.services.secrets.resolve('env:API_KEY');
        return ctx;
      }
    ]
  });
```

---

## Summary

| Aspect | Execution Plugins | Infrastructure Plugins |
|--------|-------------------|------------------------|
| **Purpose** | Execute logic during traversal | Provide infrastructure |
| **Registration** | `Plugin.nodes` | `Plugin.services` |
| **Lifecycle** | Per-node execution | Graph-wide availability |
| **State** | Stateless (context-based) | Stateful (connections, caches) |
| **Access** | Via node type/ID | Via `ctx.services` |
| **Examples** | HTTP, Timer, LLM, Events | Secrets, Store, Retrieval, Vectors |
| **Cleanup** | Automatic | Via `onDispose` hook |
| **Portability** | Fully portable | Portable via `ctx.services` |

**Key Takeaways:**

1. **Access Pattern:** Always use `ctx.services` for infrastructure (not closures)
2. **Stateless Rule:** Execution plugins must not retain state between calls
3. **Lifecycle Hooks:** Use `onInit`/`onDispose` for resource management
4. **Hybrid Pattern:** Ship dependent nodes and services together
5. **Versioning:** Declare compatibility for future-proofing

This architecture enables:
- ✅ Distributed execution
- ✅ Service mocking and testing
- ✅ Replay and retry safety
- ✅ Resource leak prevention
- ✅ Production-grade orchestration
