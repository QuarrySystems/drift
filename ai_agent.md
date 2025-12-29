# MCG (Managed Cyclic Graph) - AI Agent Reference

**Version:** 0.1.6  
**Purpose:** Quick-reference guide for AI agents to understand and implement MCG workflows

---

## 🎯 What is MCG?

MCG is a TypeScript library for building and executing **managed cyclic graphs** - workflows that can loop, iterate, and converge intelligently. Unlike DAGs (Directed Acyclic Graphs), MCG supports controlled iteration with convergence detection, bounded loops, and multi-path remediation.

### Key Differentiators

| Capability | DAG | Cyclic Graph | MCG |
|-----------|-----|--------------|-----|
| Loops/Iteration | ❌ | ✅ | ✅ |
| Convergence Detection | ❌ | ❌ | ✅ |
| Bounded Retries | ❌ | ❌ | ✅ |
| State Tracking | ❌ | ❌ | ✅ |
| Multi-Path Remediation | ❌ | ❌ | ✅ |
| Full Audit Trail | ❌ | ❌ | ✅ |

---

## 📦 Architecture Overview

### Core Packages

```
@quarry-systems/managed-cyclic-graph    # Core library
@quarry-systems/mcg-contracts           # Shared types
@quarry-systems/mcg-openai              # OpenAI plugin
@quarry-systems/mcg-vector-chroma       # Chroma vector DB
@quarry-systems/mcg-secrets             # Secrets management
```

### Module Structure

```
src/
├── core/                    # Foundation types (re-exports from mcg-contracts)
│   ├── types/              # Context, behaviors, graph, events
│   └── utils/              # Context helpers, path utils
├── builder/                # Graph construction (ManagedCyclicGraph)
│   ├── managed-cyclic-graph.ts
│   ├── types.ts
│   └── presets/
└── manager/                # Execution orchestration
    ├── manager.ts          # Lifecycle management
    ├── traverser.ts        # Step execution engine
    ├── snapshot-store.ts   # Persistence
    └── types.ts
```

---

## 🔑 Core Concepts

### 1. Context (`Ctx<G, I, S>`)

The context is the **immutable state container** that flows through the graph.

```typescript
type Ctx<G = unknown, I = unknown, S = unknown> = Readonly<{
  global: G;              // Graph-level config (environment, tenancy)
  injected: I;            // Per-run parameters (request info)
  services: S;            // Infrastructure adapters (secrets, vectors, LLM)
  data: Record<string, unknown>;     // Shared key/value store
  node: Record<string, Record<string, unknown>>;  // Node-local state
  now: Date;              // Deterministic timestamp
  version: number;        // Increments on each commit
  journal: Patch[];       // Append-only patch log
  events: Event[];        // Append-only event log
  idempotency: Record<string, string>;  // Idempotency keys
  metrics?: {             // Execution metrics
    traversals: number;
    errors: number;
    byNode: Record<string, number>;
  };
}>;
```

**Key Principles:**
- Context is **immutable** - never mutate directly
- Use `propose()` to add patches to the journal
- The traverser commits patches automatically
- Services are injected via plugins or `initialContext`

### 2. Patch System (Immutable Updates)

```typescript
type Patch = {
  op: 'set' | 'del' | 'inc' | 'push-uniq';
  path: string;           // Dot-notation path (e.g., 'data.user.name')
  value?: unknown;
  ts: number;
  by: string;             // Node/action ID that created the patch
};
```

**Usage:**
```typescript
import { propose } from '@quarry-systems/managed-cyclic-graph';

// In an action
return propose(ctx, {
  op: 'set',
  path: 'data.result',
  value: computedValue,
  ts: Date.now(),
  by: 'myAction'
});
```

### 3. Behaviors

**Guard** - Pure predicate for conditional edge traversal:
```typescript
interface Guard<TCtx = Ctx> {
  id: string;
  evaluate(ctx: TCtx): MaybePromise<EvalResult>;
}
```

**Rule** - Conditional transformation:
```typescript
interface Rule<TCtx = Ctx> {
  id: string;
  when(ctx: TCtx): MaybePromise<EvalResult>;
  then?(ctx: TCtx): MaybePromise<TCtx>;
}
```

**Action** - Side effect function:
```typescript
interface Action<TCtx = Ctx> {
  id: string;
  run(ctx: TCtx): MaybePromise<TCtx>;
  onError?(err: unknown, ctx: TCtx): MaybePromise<TCtx>;
}
```

### 4. Graph Structure

**NodeDef** - Node definition:
```typescript
interface NodeDef<TCtx extends Ctx = Ctx> {
  id: string;
  label?: string;
  type?: string;          // For plugin handler lookup
  meta?: Record<string, unknown>;  // Plugin configuration
  execute?: Action<TCtx>[];
  onEnter?: Action<TCtx>[];
  isEndpoint?: boolean;
  policy?: {
    timeoutMs?: number;
    retries?: number;
    retryDelayMs?: number;
  };
}
```

**EdgeDef** - Edge definition:
```typescript
interface EdgeDef<TCtx extends Ctx = Ctx> {
  id: string;
  source: string;
  target: string;
  guards?: Guard<TCtx>[];
  rules?: Rule<TCtx>[];
  priority?: number;      // Lower = higher priority
}
```

---

## 🛠️ Building Graphs

### Basic Pattern

```typescript
import { ManagedCyclicGraph, Manager } from '@quarry-systems/managed-cyclic-graph';

const graph = new ManagedCyclicGraph('my-workflow')
  // Define nodes
  .node('start', {
    label: 'Start',
    execute: [{
      id: 'init-action',
      run: async (ctx) => {
        return propose(ctx, {
          op: 'set',
          path: 'data.initialized',
          value: true,
          ts: Date.now(),
          by: 'init-action'
        });
      }
    }]
  })
  .node('process', {
    label: 'Process Data',
    execute: [{
      id: 'process-action',
      run: async (ctx) => {
        const input = ctx.data.input;
        const result = await processData(input);
        return propose(ctx, {
          op: 'set',
          path: 'data.result',
          value: result,
          ts: Date.now(),
          by: 'process-action'
        });
      }
    }]
  })
  .node('end', {
    label: 'Complete',
    isEndpoint: true
  })
  
  // Define edges
  .edge('start', 'process')
  .edge('process', 'end')
  
  // Set start node
  .start('start')
  .build();

// Execute
const manager = new Manager(graph);
const runId = await manager.start({
  initialContext: { data: { input: 'test' } }
});

// Get result
const snapshot = await manager.getSnapshot(runId);
console.log(snapshot.ctx.data.result);
```

### With Guards and Branching

```typescript
const graph = new ManagedCyclicGraph('conditional-flow')
  .guard('isValid', {
    id: 'isValid',
    evaluate: (ctx) => ({
      ok: ctx.data.valid === true
    })
  })
  .guard('needsRetry', {
    id: 'needsRetry',
    evaluate: (ctx) => ({
      ok: ctx.data.retries < 3
    })
  })
  
  .node('validate', { label: 'Validate' })
  .node('process', { label: 'Process' })
  .node('retry', { label: 'Retry' })
  .node('success', { label: 'Success', isEndpoint: true })
  .node('failure', { label: 'Failure', isEndpoint: true })
  
  .edge('validate', 'process', ['isValid'])
  .edge('validate', 'retry', ['needsRetry'])
  .edge('validate', 'failure')  // Default path
  .edge('retry', 'validate')    // Loop back
  .edge('process', 'success')
  
  .start('validate')
  .build();
```

---

## 🔌 Plugin System

### Plugin Interface

```typescript
interface Plugin<TCtx extends Ctx = Ctx, TServices = any> {
  name: string;
  version?: string;
  
  // Node handlers (keyed by node.type or node.id)
  nodes?: Record<string, NodeHandler<TCtx>>;
  
  // Services to inject into ctx.services
  services?: Partial<TServices>;
  
  // Lifecycle hooks
  onInit?(args: { services: Partial<TServices> }): Promise<void> | void;
  onDispose?(args: { services: Partial<TServices> }): Promise<void> | void;
}
```

### Using Plugins

```typescript
import { mcgOpenAIPlugin } from '@quarry-systems/mcg-openai';

// Create services plugin
const servicesPlugin = {
  name: 'my-services',
  services: {
    secrets: mySecretsAdapter,
    vectors: myVectorAdapter,
    embeddings: myEmbeddingAdapter
  }
};

const graph = new ManagedCyclicGraph('my-graph')
  .use(mcgOpenAIPlugin)
  .use(servicesPlugin as any)  // Cast needed until types published
  
  .node('llm', {
    type: 'llmnode',  // Handled by mcgOpenAIPlugin
    meta: {
      llm: gpt4o({
        systemPrompt: 'You are a helpful assistant',
        userPromptPath: 'data.userPrompt',
        responseStorePath: 'data.answer'
      })
    }
  })
  .build();
```

### Accessing Services

```typescript
.node('myNode', {
  execute: [{
    id: 'use-service',
    run: async (ctx) => {
      // Access services from context
      const services = (ctx as any).services;
      const result = await services.embeddings.embed({
        input: 'text to embed'
      });
      
      return propose(ctx, {
        op: 'set',
        path: 'data.embedding',
        value: result.embeddings[0],
        ts: Date.now(),
        by: 'use-service'
      });
    }
  }]
})
```

---

## 🎬 Execution

### Manager API

```typescript
class Manager<TCtx extends Ctx = Ctx> {
  constructor(graph: GraphDef<TCtx>, options?: ManagerOptions);
  
  // Start a new run
  start(options: StartOptions): Promise<UUID>;
  
  // Resume a paused run
  resume(runId: UUID, options?: ResumeOptions): Promise<void>;
  
  // Abort a running execution
  abort(runId: UUID): Promise<void>;
  
  // Get snapshot of a run
  getSnapshot(runId: UUID): Promise<RunSnapshot<TCtx> | null>;
  
  // Get execution history
  getHistory(runId: UUID): Promise<RunSnapshot<TCtx>[]>;
  
  // Get current run state
  getRunState(runId: UUID): RunState | undefined;
  
  // Get all active runs
  getActiveRuns(): UUID[];
}
```

### StartOptions

```typescript
interface StartOptions {
  initialContext?: {
    global?: unknown;
    injected?: unknown;
    data?: Record<string, unknown>;
  };
  startNode?: string;  // Override graph's default start node
}
```

### RunSnapshot

```typescript
interface RunSnapshot<TCtx extends Ctx = Ctx> {
  runId: UUID;
  seq: number;
  status: RunStatus;  // 'running' | 'completed' | 'failed' | 'aborted'
  step: number;
  nodeId: string | null;
  ctx: TCtx;
  error?: {
    message: string;
    code?: string;
    nodeId?: string;
  };
  ts: number;
}
```

---

## 🔍 Common Patterns

### 1. RAG (Retrieval-Augmented Generation)

```typescript
const ragGraph = new ManagedCyclicGraph('rag-workflow')
  .use(mcgOpenAIPlugin)
  .use(servicesPlugin)
  
  .node('embedQuery', {
    execute: [{
      id: 'embed',
      run: async (ctx) => {
        const query = ctx.data.query as string;
        const services = (ctx as any).services;
        const result = await services.embeddings.embed({ input: query });
        
        return propose(ctx, {
          op: 'set',
          path: 'data.queryEmbedding',
          value: result.embeddings[0],
          ts: Date.now(),
          by: 'embed'
        });
      }
    }]
  })
  
  .node('searchDocs', {
    execute: [{
      id: 'search',
      run: async (ctx) => {
        const embedding = ctx.data.queryEmbedding as number[];
        const services = (ctx as any).services;
        const results = await services.vectors.query(embedding, { topK: 5 });
        
        return propose(ctx, {
          op: 'set',
          path: 'data.retrievedDocs',
          value: results,
          ts: Date.now(),
          by: 'search'
        });
      }
    }]
  })
  
  .node('generateAnswer', {
    type: 'llmnode',
    execute: [{
      id: 'build-prompt',
      run: async (ctx) => {
        const query = ctx.data.query as string;
        const docs = ctx.data.retrievedDocs as any[];
        const context = docs.map(d => d.document).join('\n\n');
        const prompt = `Question: ${query}\n\nContext:\n${context}`;
        
        return propose(ctx, {
          op: 'set',
          path: 'data.userPrompt',
          value: prompt,
          ts: Date.now(),
          by: 'build-prompt'
        });
      }
    }],
    meta: {
      llm: gpt4o({
        systemPrompt: 'Answer based on provided context',
        userPromptPath: 'data.userPrompt',
        responseStorePath: 'data.answer'
      })
    }
  })
  
  .edge('embedQuery', 'searchDocs')
  .edge('searchDocs', 'generateAnswer')
  .start('embedQuery')
  .build();
```

### 2. Iterative Loop with Convergence

```typescript
const iterativeGraph = new ManagedCyclicGraph('iterative')
  .guard('notConverged', {
    id: 'notConverged',
    evaluate: (ctx) => ({
      ok: !ctx.data.converged && ctx.data.iteration < ctx.data.maxIterations
    })
  })
  .guard('converged', {
    id: 'converged',
    evaluate: (ctx) => ({
      ok: ctx.data.converged || ctx.data.iteration >= ctx.data.maxIterations
    })
  })
  
  .node('iterate', {
    execute: [{
      id: 'iterate-action',
      run: async (ctx) => {
        const iteration = (ctx.data.iteration as number) + 1;
        const result = await computeIteration(ctx.data);
        
        // Check convergence
        const converged = checkConvergence(result, ctx.data.previousResult);
        
        return propose(ctx, {
          op: 'set',
          path: 'data',
          value: {
            ...ctx.data,
            iteration,
            result,
            previousResult: ctx.data.result,
            converged
          },
          ts: Date.now(),
          by: 'iterate-action'
        });
      }
    }]
  })
  
  .node('complete', { isEndpoint: true })
  
  .edge('iterate', 'iterate', ['notConverged'])  // Loop back
  .edge('iterate', 'complete', ['converged'])    // Exit
  
  .start('iterate')
  .build();
```

### 3. Multi-Path Remediation

```typescript
const remediationGraph = new ManagedCyclicGraph('remediation')
  .guard('canRetry', {
    id: 'canRetry',
    evaluate: (ctx) => ({ ok: ctx.data.retries < 3 })
  })
  .guard('canEscalate', {
    id: 'canEscalate',
    evaluate: (ctx) => ({ ok: ctx.data.retries >= 3 })
  })
  
  .node('process', {
    execute: [{
      id: 'process-action',
      run: async (ctx) => {
        try {
          const result = await riskyOperation();
          return propose(ctx, {
            op: 'set',
            path: 'data.result',
            value: result,
            ts: Date.now(),
            by: 'process-action'
          });
        } catch (error) {
          return propose(ctx, {
            op: 'inc',
            path: 'data.retries',
            value: 1,
            ts: Date.now(),
            by: 'process-action'
          });
        }
      }
    }]
  })
  
  .node('retry', { label: 'Retry with backoff' })
  .node('escalate', { label: 'Escalate to human' })
  .node('success', { isEndpoint: true })
  
  .edge('process', 'success')  // Happy path
  .edge('process', 'retry', ['canRetry'])
  .edge('retry', 'process')  // Loop back
  .edge('process', 'escalate', ['canEscalate'])
  
  .start('process')
  .build();
```

---

## 🚨 Common Pitfalls

### ❌ DON'T: Mutate context directly
```typescript
// WRONG
ctx.data.value = 'new value';
return ctx;
```

### ✅ DO: Use propose()
```typescript
// CORRECT
return propose(ctx, {
  op: 'set',
  path: 'data.value',
  value: 'new value',
  ts: Date.now(),
  by: 'my-action'
});
```

### ❌ DON'T: Return new context object
```typescript
// WRONG
return { ...ctx, data: { ...ctx.data, newField: value } };
```

### ✅ DO: Use propose() for all updates
```typescript
// CORRECT
return propose(ctx, {
  op: 'set',
  path: 'data.newField',
  value: value,
  ts: Date.now(),
  by: 'my-action'
});
```

### ❌ DON'T: Access ctx.services without type cast (until types published)
```typescript
// WRONG (TypeScript error)
const result = await ctx.services.embeddings.embed(...);
```

### ✅ DO: Cast to any temporarily
```typescript
// CORRECT (temporary until types published)
const services = (ctx as any).services;
const result = await services.embeddings.embed(...);
```

---

## 📚 Type Reference

### Key Imports

```typescript
// Core library
import { 
  ManagedCyclicGraph,
  Manager,
  propose,
  commit
} from '@quarry-systems/managed-cyclic-graph';

// Types (from mcg-contracts)
import {
  Ctx,
  Patch,
  Event,
  Guard,
  Rule,
  Action,
  NodeDef,
  EdgeDef,
  GraphDef,
  Plugin
} from '@quarry-systems/mcg-contracts';

// OpenAI plugin
import {
  mcgOpenAIPlugin,
  gpt4o,
  getOpenAIEmbeddingAdapter,
  configureOpenAI
} from '@quarry-systems/mcg-openai';

// Vector DB
import { createChromaVector } from '@quarry-systems/mcg-vector-chroma';

// Secrets
import { defaultSecretsAdapter } from '@quarry-systems/mcg-secrets';
```

---

## 🎓 Learning Path

1. **Start with basics**: Build a simple linear workflow
2. **Add branching**: Use guards for conditional paths
3. **Add loops**: Create iterative workflows with convergence
4. **Add plugins**: Integrate LLM and vector services
5. **Add remediation**: Implement error handling and retries
6. **Production**: Add monitoring, persistence, and observability

---

## 📖 Additional Resources

- **Main README**: `./README.md`
- **File Structure**: `./FILE_STRUCTURE.md`
- **Plugin Guide**: `./PLUGINS.md`
- **Examples**: `./examples/`
- **Type Contracts**: `./packages/mcg-contracts/`
- **Source Code**: `./src/`

---

**Last Updated:** 2025-12-22  
**For:** AI Agents implementing MCG workflows
