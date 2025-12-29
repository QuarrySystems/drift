# MCG Plugin System - AI Agent Reference

**Focus:** Deep dive into MCG's plugin architecture, service injection, and extensibility

---

## 🔌 Plugin Architecture

### Plugin Interface

```typescript
interface Plugin<TCtx extends Ctx = Ctx, TServices = any> {
  /** Unique plugin identifier */
  name: string;
  
  /** Plugin version (semver) */
  version?: string;
  
  /** Compatible MCG core version range */
  compatibleWith?: string;
  
  /** Node handlers keyed by node.type or node.id */
  nodes?: Record<string, NodeHandler<TCtx>>;
  
  /** Services to inject into ctx.services */
  services?: Partial<TServices>;
  
  /** Called when plugin is registered */
  onInit?(args: { services: Partial<TServices> }): Promise<void> | void;
  
  /** Called when graph/manager is disposed */
  onDispose?(args: { services: Partial<TServices> }): Promise<void> | void;
}
```

### Node Handler

```typescript
type NodeHandler<TCtx extends Ctx = Ctx, TNode extends NodeDef<TCtx> = NodeDef<TCtx>> = (args: {
  ctx: TCtx;
  node: TNode;
  runId: string;
  step: number;
}) => Promise<TCtx> | TCtx;
```

---

## 🎯 Plugin Types

### 1. **Node Handler Plugins**

Plugins that process nodes with specific types or metadata.

```typescript
const myNodePlugin: Plugin = {
  name: 'my-node-plugin',
  version: '1.0.0',
  
  nodes: {
    // Handler for nodes with type='mynode'
    'mynode': async ({ ctx, node }) => {
      const config = node.meta?.myConfig;
      const result = await processNode(config);
      
      return propose(ctx, {
        op: 'set',
        path: 'data.result',
        value: result,
        ts: Date.now(),
        by: node.id
      });
    }
  }
};

// Usage
const graph = new ManagedCyclicGraph('my-graph')
  .use(myNodePlugin)
  .node('process', {
    type: 'mynode',  // Triggers myNodePlugin handler
    meta: {
      myConfig: { /* config */ }
    }
  })
  .build();
```

### 2. **Service Injection Plugins**

Plugins that provide infrastructure services (secrets, vectors, LLM, etc.).

```typescript
const servicesPlugin: Plugin = {
  name: 'my-services',
  version: '1.0.0',
  
  services: {
    secrets: mySecretsAdapter,
    vectors: myVectorAdapter,
    embeddings: myEmbeddingAdapter,
    llm: myLLMAdapter
  },
  
  async onInit({ services }) {
    // Initialize services
    await services.vectors?.connect();
    console.log('Services initialized');
  },
  
  async onDispose({ services }) {
    // Cleanup services
    await services.vectors?.disconnect();
    console.log('Services disposed');
  }
};

// Usage
const graph = new ManagedCyclicGraph('my-graph')
  .use(servicesPlugin as any)  // Cast needed until types published
  .node('useService', {
    execute: [{
      id: 'use-vector',
      run: async (ctx) => {
        const services = (ctx as any).services;
        const results = await services.vectors.query(embedding);
        return propose(ctx, {
          op: 'set',
          path: 'data.results',
          value: results,
          ts: Date.now(),
          by: 'use-vector'
        });
      }
    }]
  })
  .build();
```

### 3. **Hybrid Plugins**

Plugins that provide both node handlers and services.

```typescript
const hybridPlugin: Plugin = {
  name: 'hybrid-plugin',
  version: '1.0.0',
  
  // Provide services
  services: {
    myService: createMyService()
  },
  
  // Provide node handlers
  nodes: {
    'mynode': async ({ ctx, node }) => {
      // Access plugin's own services
      const services = (ctx as any).services;
      const result = await services.myService.process(node.meta);
      
      return propose(ctx, {
        op: 'set',
        path: 'data.result',
        value: result,
        ts: Date.now(),
        by: node.id
      });
    }
  },
  
  async onInit({ services }) {
    await services.myService?.initialize();
  },
  
  async onDispose({ services }) {
    await services.myService?.cleanup();
  }
};
```

---

## 🏗️ Built-in Plugins

### MCG OpenAI Plugin

**Package:** `@quarry-systems/mcg-openai`

Provides LLM and embedding capabilities via OpenAI.

```typescript
import { 
  mcgOpenAIPlugin,
  gpt4o,
  gpt4oMini,
  embeddingSmall,
  getOpenAIEmbeddingAdapter,
  configureOpenAI
} from '@quarry-systems/mcg-openai';

// Configure API key
configureOpenAI({ apiKey: process.env.OPENAI_API_KEY });

// Get embedding adapter
const embeddings = getOpenAIEmbeddingAdapter();

// Use plugin
const graph = new ManagedCyclicGraph('ai-graph')
  .use(mcgOpenAIPlugin)
  
  // LLM node
  .node('generateAnswer', {
    type: 'llmnode',  // Handled by mcgOpenAIPlugin
    meta: {
      llm: gpt4o({
        systemPrompt: 'You are a helpful assistant',
        userPromptPath: 'data.userPrompt',
        temperature: 0.7,
        maxTokens: 500,
        responseStorePath: 'data.answer'
      })
    }
  })
  
  .build();
```

**LLM Configuration Options:**

```typescript
gpt4o({
  // Prompts
  systemPrompt?: string;              // System message
  userPromptPath?: string;            // Path to user prompt in ctx.data
  messagesPath?: string;              // Path to full message array
  
  // Generation
  temperature?: number;               // 0-2, default 1
  maxTokens?: number;                 // Max response tokens
  topP?: number;                      // Nucleus sampling
  frequencyPenalty?: number;          // -2 to 2
  presencePenalty?: number;           // -2 to 2
  
  // Output
  responseStorePath?: string;         // Where to store response
  responseFormat?: 'text' | 'json';   // Response format
  
  // Tools
  tools?: ToolDefinition[];           // Function calling
  toolChoice?: 'auto' | 'none' | { type: 'function', function: { name: string } };
  
  // Streaming
  stream?: boolean;                   // Enable streaming
})
```

**Embedding Usage:**

```typescript
const embeddings = getOpenAIEmbeddingAdapter();

const result = await embeddings.embed({
  input: 'text to embed',
  model: 'text-embedding-3-small'
});

const embedding = result.embeddings[0];  // number[]
```

---

## 🗄️ Infrastructure Adapter Plugins

### Vector Database Plugin

**Package:** `@quarry-systems/mcg-vector-chroma`

```typescript
import { createChromaVector } from '@quarry-systems/mcg-vector-chroma';

const vectors = await createChromaVector({
  collection: 'my-collection',
  url: process.env.CHROMA_URL || 'http://localhost:8000'
});

// Use in plugin
const servicesPlugin = {
  name: 'my-services',
  services: { vectors }
};

// Query vectors
const results = await vectors.query(
  embedding,
  { topK: 5, minScore: 0.7 }
);
```

### Secrets Plugin

**Package:** `@quarry-systems/mcg-secrets`

```typescript
import { defaultSecretsAdapter } from '@quarry-systems/mcg-secrets';

const secrets = defaultSecretsAdapter();

// Resolve secrets
const apiKey = await secrets.resolve('env:OPENAI_API_KEY');
const dbPassword = await secrets.resolve('vault:db/password');

// Use in plugin
const servicesPlugin = {
  name: 'my-services',
  services: { secrets }
};
```

---

## 🔧 Creating Custom Plugins

### Simple Node Handler Plugin

```typescript
import { Plugin, Ctx } from '@quarry-systems/mcg-contracts';
import { propose } from '@quarry-systems/managed-cyclic-graph';

interface MyNodeConfig {
  apiUrl: string;
  timeout: number;
}

export const myCustomPlugin: Plugin = {
  name: 'my-custom-plugin',
  version: '1.0.0',
  compatibleWith: '^0.1.0',
  
  nodes: {
    'customnode': async ({ ctx, node }) => {
      const config = node.meta?.config as MyNodeConfig;
      
      // Validate config
      if (!config?.apiUrl) {
        throw new Error('apiUrl is required in node.meta.config');
      }
      
      // Process node
      const response = await fetch(config.apiUrl, {
        timeout: config.timeout || 5000
      });
      const data = await response.json();
      
      // Update context
      return propose(ctx, {
        op: 'set',
        path: `data.${node.id}.response`,
        value: data,
        ts: Date.now(),
        by: node.id
      });
    }
  }
};

// Usage
const graph = new ManagedCyclicGraph('my-graph')
  .use(myCustomPlugin)
  .node('fetchData', {
    type: 'customnode',
    meta: {
      config: {
        apiUrl: 'https://api.example.com/data',
        timeout: 10000
      }
    }
  })
  .build();
```

### Service Provider Plugin

```typescript
interface MyService {
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  query(input: string): Promise<any>;
}

function createMyService(config: any): MyService {
  let connection: any = null;
  
  return {
    async connect() {
      connection = await establishConnection(config);
    },
    
    async disconnect() {
      await connection?.close();
    },
    
    async query(input: string) {
      if (!connection) throw new Error('Not connected');
      return await connection.query(input);
    }
  };
}

export const myServicePlugin: Plugin = {
  name: 'my-service',
  version: '1.0.0',
  
  services: {
    myService: createMyService({
      host: 'localhost',
      port: 5432
    })
  },
  
  async onInit({ services }) {
    await services.myService?.connect();
    console.log('MyService connected');
  },
  
  async onDispose({ services }) {
    await services.myService?.disconnect();
    console.log('MyService disconnected');
  }
};
```

### Full-Featured Plugin

```typescript
interface MyPluginConfig {
  apiKey: string;
  endpoint: string;
}

interface MyPluginServices {
  api: MyAPIClient;
  cache: MyCacheClient;
}

export function createMyPlugin(config: MyPluginConfig): Plugin<Ctx, MyPluginServices> {
  const api = new MyAPIClient(config);
  const cache = new MyCacheClient();
  
  return {
    name: 'my-full-plugin',
    version: '2.0.0',
    compatibleWith: '^0.1.0',
    
    // Provide services
    services: {
      api,
      cache
    },
    
    // Provide node handlers
    nodes: {
      'mynode': async ({ ctx, node }) => {
        const services = (ctx as any).services as MyPluginServices;
        
        // Check cache first
        const cacheKey = `${node.id}:${JSON.stringify(node.meta)}`;
        const cached = await services.cache.get(cacheKey);
        
        if (cached) {
          return propose(ctx, {
            op: 'set',
            path: `data.${node.id}.result`,
            value: cached,
            ts: Date.now(),
            by: node.id
          });
        }
        
        // Call API
        const result = await services.api.call(node.meta);
        
        // Cache result
        await services.cache.set(cacheKey, result, { ttl: 3600 });
        
        // Update context
        return propose(ctx, {
          op: 'set',
          path: `data.${node.id}.result`,
          value: result,
          ts: Date.now(),
          by: node.id
        });
      }
    },
    
    // Initialize
    async onInit({ services }) {
      await services.api?.connect();
      await services.cache?.connect();
      console.log('Plugin initialized');
    },
    
    // Cleanup
    async onDispose({ services }) {
      await services.api?.disconnect();
      await services.cache?.disconnect();
      console.log('Plugin disposed');
    }
  };
}

// Usage
const myPlugin = createMyPlugin({
  apiKey: process.env.MY_API_KEY!,
  endpoint: 'https://api.example.com'
});

const graph = new ManagedCyclicGraph('my-graph')
  .use(myPlugin as any)
  .node('process', {
    type: 'mynode',
    meta: { operation: 'analyze' }
  })
  .build();
```

---

## 🎨 Plugin Patterns

### 1. **Configuration Validation**

```typescript
nodes: {
  'mynode': async ({ ctx, node }) => {
    const config = node.meta?.config;
    
    // Validate required fields
    if (!config?.apiUrl) {
      throw new Error(`Node ${node.id}: apiUrl is required`);
    }
    
    if (!config?.apiKey) {
      throw new Error(`Node ${node.id}: apiKey is required`);
    }
    
    // Process with validated config
    // ...
  }
}
```

### 2. **Error Handling**

```typescript
nodes: {
  'mynode': async ({ ctx, node }) => {
    try {
      const result = await riskyOperation();
      
      return propose(ctx, {
        op: 'set',
        path: `data.${node.id}.result`,
        value: result,
        ts: Date.now(),
        by: node.id
      });
    } catch (error) {
      // Log error
      console.error(`Node ${node.id} failed:`, error);
      
      // Store error in context
      return propose(ctx, {
        op: 'set',
        path: `data.${node.id}.error`,
        value: {
          message: error.message,
          code: error.code,
          timestamp: Date.now()
        },
        ts: Date.now(),
        by: node.id
      });
    }
  }
}
```

### 3. **Retry Logic**

```typescript
nodes: {
  'mynode': async ({ ctx, node }) => {
    const maxRetries = node.meta?.maxRetries || 3;
    const retryDelay = node.meta?.retryDelay || 1000;
    
    let lastError: Error | null = null;
    
    for (let attempt = 0; attempt < maxRetries; attempt++) {
      try {
        const result = await unstableOperation();
        
        return propose(ctx, {
          op: 'set',
          path: `data.${node.id}.result`,
          value: result,
          ts: Date.now(),
          by: node.id
        });
      } catch (error) {
        lastError = error;
        
        if (attempt < maxRetries - 1) {
          await new Promise(resolve => setTimeout(resolve, retryDelay));
        }
      }
    }
    
    throw new Error(`Failed after ${maxRetries} attempts: ${lastError?.message}`);
  }
}
```

### 4. **Caching**

```typescript
nodes: {
  'mynode': async ({ ctx, node }) => {
    const services = (ctx as any).services;
    const cacheKey = `${node.id}:${JSON.stringify(node.meta)}`;
    
    // Check cache
    const cached = await services.cache?.get(cacheKey);
    if (cached) {
      console.log(`Cache hit for ${node.id}`);
      return propose(ctx, {
        op: 'set',
        path: `data.${node.id}.result`,
        value: cached,
        ts: Date.now(),
        by: node.id
      });
    }
    
    // Compute
    const result = await expensiveOperation();
    
    // Cache result
    await services.cache?.set(cacheKey, result, { ttl: 3600 });
    
    return propose(ctx, {
      op: 'set',
      path: `data.${node.id}.result`,
      value: result,
      ts: Date.now(),
      by: node.id
    });
  }
}
```

### 5. **Progress Tracking**

```typescript
nodes: {
  'mynode': async ({ ctx, node }) => {
    const items = node.meta?.items || [];
    
    for (let i = 0; i < items.length; i++) {
      // Update progress
      ctx = propose(ctx, {
        op: 'set',
        path: `data.${node.id}.progress`,
        value: { current: i + 1, total: items.length },
        ts: Date.now(),
        by: node.id
      });
      
      // Process item
      await processItem(items[i]);
    }
    
    return ctx;
  }
}
```

---

## 🧪 Testing Plugins

### Unit Test Node Handler

```typescript
import { describe, it, expect } from 'vitest';
import { myCustomPlugin } from './my-plugin';
import { Ctx } from '@quarry-systems/mcg-contracts';

describe('myCustomPlugin', () => {
  it('should process node correctly', async () => {
    const mockCtx: Ctx = {
      global: {},
      injected: {},
      services: {},
      data: {},
      node: {},
      now: new Date(),
      version: 1,
      journal: [],
      events: [],
      idempotency: {},
      metrics: { traversals: 0, errors: 0, byNode: {} }
    };
    
    const mockNode = {
      id: 'test-node',
      type: 'customnode',
      meta: {
        config: {
          apiUrl: 'https://api.test.com',
          timeout: 5000
        }
      }
    };
    
    const handler = myCustomPlugin.nodes!['customnode'];
    const result = await handler({
      ctx: mockCtx,
      node: mockNode,
      runId: 'test-run',
      step: 1
    });
    
    expect(result.journal).toHaveLength(1);
    expect(result.journal[0].path).toBe('data.test-node.response');
  });
});
```

### Integration Test

```typescript
import { ManagedCyclicGraph, Manager } from '@quarry-systems/managed-cyclic-graph';
import { myCustomPlugin } from './my-plugin';

describe('myCustomPlugin integration', () => {
  it('should work in full graph', async () => {
    const graph = new ManagedCyclicGraph('test-graph')
      .use(myCustomPlugin)
      .node('fetch', {
        type: 'customnode',
        meta: {
          config: {
            apiUrl: 'https://api.test.com/data'
          }
        }
      })
      .node('end', { isEndpoint: true })
      .edge('fetch', 'end')
      .start('fetch')
      .build();
    
    const manager = new Manager(graph);
    const runId = await manager.start({
      initialContext: { data: {} }
    });
    
    const snapshot = await manager.getSnapshot(runId);
    expect(snapshot?.status).toBe('completed');
    expect(snapshot?.ctx.data.fetch).toBeDefined();
  });
});
```

---

## 📚 Plugin Best Practices

### ✅ DO: Version your plugins

```typescript
export const myPlugin: Plugin = {
  name: 'my-plugin',
  version: '1.2.3',  // Semantic versioning
  compatibleWith: '^0.1.0'  // MCG version range
};
```

### ✅ DO: Validate configuration

```typescript
nodes: {
  'mynode': async ({ ctx, node }) => {
    const config = node.meta?.config;
    if (!config) {
      throw new Error(`Node ${node.id}: config is required in meta`);
    }
    // Process...
  }
}
```

### ✅ DO: Clean up resources

```typescript
async onDispose({ services }) {
  await services.connection?.close();
  await services.cache?.flush();
  console.log('Resources cleaned up');
}
```

### ✅ DO: Use descriptive names

```typescript
// GOOD
export const mcgOpenAIPlugin: Plugin = { name: 'mcg-openai' };
export const mcgVectorChromaPlugin: Plugin = { name: 'mcg-vector-chroma' };

// BAD
export const plugin1: Plugin = { name: 'p1' };
```

### ❌ DON'T: Mutate context directly

```typescript
// WRONG
nodes: {
  'mynode': async ({ ctx }) => {
    ctx.data.value = 'new';  // Don't mutate!
    return ctx;
  }
}

// CORRECT
nodes: {
  'mynode': async ({ ctx }) => {
    return propose(ctx, {
      op: 'set',
      path: 'data.value',
      value: 'new',
      ts: Date.now(),
      by: 'mynode'
    });
  }
}
```

### ❌ DON'T: Throw errors silently

```typescript
// WRONG
nodes: {
  'mynode': async ({ ctx }) => {
    try {
      await riskyOp();
    } catch (e) {
      // Silent failure!
    }
    return ctx;
  }
}

// CORRECT
nodes: {
  'mynode': async ({ ctx, node }) => {
    try {
      await riskyOp();
    } catch (error) {
      console.error(`Node ${node.id} failed:`, error);
      throw error;  // Re-throw or handle properly
    }
    return ctx;
  }
}
```

---

## 📚 Related Documentation

- **Main Guide**: `./ai_agent.md`
- **Context Management**: `./ai_agent_context.md`
- **Execution**: `./ai_agent_execution.md` (coming)
- **Patterns**: `./ai_agent_patterns.md` (coming)

---

**Last Updated:** 2025-12-22  
**For:** AI Agents implementing MCG plugins
