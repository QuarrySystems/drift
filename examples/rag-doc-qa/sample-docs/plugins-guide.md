# MCG Plugin System

## Overview

MCG supports two types of plugins:

1. **Execution Plugins** - Provide custom node handlers for graph execution
2. **Infrastructure Plugins** - Provide runtime services (secrets, storage, retrieval, vectors)

## Execution Plugins

Execution plugins extend the graph with new node types. Examples include:

- **HTTP Plugin** - Make REST API calls
- **Timer Plugin** - Delays and scheduling
- **LLM Plugin** - AI model interactions
- **Event Listener** - Webhooks and event handling

### Example Usage

```typescript
import { httpPlugin } from '@quarry-systems/mcg-http';

const graph = new ManagedCyclicGraph()
  .use(httpPlugin)
  .node('fetchData', {
    type: 'http',
    meta: {
      url: 'https://api.example.com/data',
      method: 'GET'
    }
  });
```

## Infrastructure Plugins

Infrastructure plugins provide services that are available throughout execution via `ctx.services`.

### Available Services

- **Secrets** - Secure credential management
- **Store** - Persistent state storage
- **Vectors** - Semantic search with embeddings
- **Retrieval** - Full-text search

### Example Usage

```typescript
import { defaultSecretsAdapter } from '@quarry-systems/mcg-secrets';
import { createChromaVector } from '@quarry-systems/mcg-vector-chroma';

const secrets = defaultSecretsAdapter();
const vectors = await createChromaVector({ collection: 'docs' });

const graph = new ManagedCyclicGraph()
  .use({
    services: {
      secrets,
      vectors
    }
  })
  .node('process', {
    execute: [
      async (ctx) => {
        // Access services via ctx.services
        const apiKey = await ctx.services.secrets.resolve('env:API_KEY');
        const results = await ctx.services.vectors.query(embedding, { topK: 5 });
        return ctx;
      }
    ]
  });
```

## Best Practices

### 1. Always Use ctx.services

Access services via `ctx.services` for portability:

```typescript
// ✅ GOOD: Portable and testable
const handler = async ({ ctx }) => {
  const key = await ctx.services.secrets.resolve('env:API_KEY');
  return ctx;
};

// ❌ BAD: Closure dependency
const secrets = defaultSecretsAdapter();
const handler = async ({ ctx }) => {
  const key = await secrets.resolve('env:API_KEY');
  return ctx;
};
```

### 2. Keep Nodes Stateless

All state must flow through context:

```typescript
// ✅ GOOD: Stateless
const handler = async ({ ctx }) => {
  const count = (ctx.data.counter ?? 0) + 1;
  return { ...ctx, data: { ...ctx.data, counter: count } };
};

// ❌ BAD: Module-level state
let counter = 0;
const handler = async ({ ctx }) => {
  counter++;
  return ctx;
};
```

### 3. Initialize Services Before Graph Creation

```typescript
// ✅ GOOD
const secrets = defaultSecretsAdapter();
const store = createSQLiteStore({ filename: './data.db' });

const graph = new ManagedCyclicGraph()
  .use({ services: { secrets, store } });

// ❌ BAD: Lazy initialization
const graph = new ManagedCyclicGraph()
  .node('process', {
    execute: [
      async (ctx) => {
        const secrets = defaultSecretsAdapter(); // New instance each time!
        return ctx;
      }
    ]
  });
```

## Plugin Lifecycle

Plugins support lifecycle hooks for resource management:

```typescript
const myPlugin: Plugin = {
  name: 'my-plugin',
  services: {
    database: createDatabase()
  },
  
  async onInit({ services }) {
    // Called once when manager is created
    await services.database.connect();
  },
  
  async onDispose({ services }) {
    // Called when manager is disposed
    await services.database.close();
  }
};
```

## Creating Custom Plugins

### Execution Plugin

```typescript
import { Plugin, NodeHandler } from '@quarry-systems/managed-cyclic-graph';

const customHandler: NodeHandler = async ({ ctx, node }) => {
  const result = await doSomething(node.meta);
  return {
    ...ctx,
    data: { ...ctx.data, [node.id]: result }
  };
};

export const customPlugin: Plugin = {
  name: 'custom-plugin',
  version: '1.0.0',
  nodes: {
    'custom-type': customHandler
  }
};
```

### Infrastructure Plugin

```typescript
export interface MyService {
  doSomething(input: string): Promise<string>;
  close(): void;
}

export function createMyService(config: any): MyService {
  return {
    async doSomething(input: string) {
      return `Processed: ${input}`;
    },
    close() {
      // Cleanup
    }
  };
}

export const myServicePlugin: Plugin = {
  name: 'my-service',
  version: '1.0.0',
  services: {
    myService: createMyService({})
  },
  async onDispose({ services }) {
    services.myService.close();
  }
};
```

## Learn More

- [Full Plugin Guide](../../PLUGINS.md)
- [Available Plugins](../../pluggins/)
- [Creating Custom Plugins](../../docs/custom-plugins.md)
