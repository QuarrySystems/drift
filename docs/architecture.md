# Architecture

Understand how Drift works under the hood.

---

## Table of Contents

- [Core Concepts](#core-concepts)
- [Execution Flow](#execution-flow)
- [Component Architecture](#component-architecture)
- [Data Flow](#data-flow)
- [Extension Points](#extension-points)

---

## Core Concepts

### Graph Definition

A graph is a declarative structure defining nodes, edges, and execution rules:

```typescript
interface GraphDef<TCtx extends Ctx = Ctx> {
  id: string;                          // Unique graph identifier
  nodes: Record<string, NodeDef<TCtx>>; // Node definitions
  edges: EdgeDef<TCtx>[];              // Edge definitions
  rules?: GraphRule<TCtx>[];           // Graph-level rules
  onAnyStep?: Action<TCtx>[];          // Execute on every step
  onAnyError?: Action<TCtx>[];         // Execute on any error
  limits?: GraphLimits;                // Execution constraints
}
```

### Context (Ctx)

The execution context carries state through the workflow:

```typescript
interface Ctx<TData = Record<string, unknown>> {
  // Workflow data (mutable)
  data: TData;
  
  // External inputs (immutable)
  injected: Record<string, unknown>;
  
  // Service dependencies
  services: Record<string, unknown>;
  
  // Per-node metadata
  node: Record<string, Record<string, unknown>>;
  
  // Artifacts storage
  artifacts: Record<string, string>;
  
  // Execution metadata
  timestamp: number;
  
  // State proposal method
  propose(patch: Partial<TData>): void;
  
  // Navigation control
  goto?: string;
  error?: Error;
}
```

### Nodes

Nodes represent execution points in the workflow:

```typescript
interface NodeDef<TCtx extends Ctx = Ctx> {
  id: string;                    // Unique node ID
  label?: string;                // Human-readable label
  isEndpoint?: boolean;          // Terminal node flag
  required?: boolean;            // Must be visited
  autoGuard?: boolean | string;  // Auto-generate completion guard
  execute?: Action<TCtx>[];      // Actions to execute
  onEnter?: Action<TCtx>[];      // Entry actions
  policy?: {                     // Execution policy
    timeoutMs?: number;
    retries?: number;
    retryDelayMs?: number;
  };
}
```

### Edges

Edges define transitions between nodes:

```typescript
interface EdgeDef<TCtx extends Ctx = Ctx> {
  id: string;                    // Unique edge ID
  source: string;                // Source node ID
  target: string;                // Target node ID
  guards?: Guard<TCtx>[];        // Conditional guards
  rules?: Rule<TCtx>[];          // State transformation rules
  onTransit?: Action<TCtx>[];    // Transit actions
  priority?: number;             // Selection priority
}
```

---

## Execution Flow

### 1. Graph Building

```
ManagedCyclicGraph (Builder)
  ↓ .node() / .edge() / .guard()
  ↓ .build()
GraphDef (Declarative Definition)
```

The builder provides a fluent API for constructing graphs:

```typescript
const graph = new ManagedCyclicGraph<MyData>('workflow')
  .node('start', { label: 'Start' })
  .node('process', { label: 'Process' })
  .node('end', { label: 'End', isEndpoint: true })
  .edge({ from: 'start', to: 'process' })
  .edge({ from: 'process', to: 'end' })
  .start('start')
  .build();
```

### 2. Manager Initialization

```
GraphDef + Handlers + Options
  ↓
Manager (Execution Engine)
  ├─ Traverser (Navigation)
  ├─ Middleware Pipeline
  └─ Handler Registry
```

The Manager orchestrates execution:

```typescript
const manager = new Manager(graph, {
  handlers: {
    start: async (ctx) => ({ data: ctx.data }),
    process: async (ctx) => ({ data: { processed: true } }),
    end: async (ctx) => ({ data: ctx.data })
  },
  services: { db, logger },
  middleware: [metrics, trace]
});
```

### 3. Execution Loop

```
1. Initialize Context
   ↓
2. Enter Node
   ↓ onEnter actions
3. Execute Handler
   ↓ node.execute actions
4. Evaluate Guards
   ↓ filter edges
5. Apply Rules
   ↓ transform context
6. Select Edge
   ↓ priority-based
7. Transit to Next Node
   ↓ onTransit actions
8. Repeat until Endpoint
```

### Detailed Execution Steps

#### Step 1: Context Initialization

```typescript
const initialCtx: Ctx<TData> = {
  data: initialData,
  injected: options.injected || {},
  services: options.services || {},
  node: {},
  artifacts: {},
  timestamp: Date.now(),
  propose: (patch) => { /* merge patch into data */ },
  goto: undefined,
  error: undefined
};
```

#### Step 2: Node Entry

```typescript
// Execute onEnter actions
for (const action of node.onEnter || []) {
  ctx = await action(ctx);
}

// Execute node handler
const result = await handler(ctx);

// Merge result
ctx = {
  ...ctx,
  data: result.data || ctx.data,
  goto: result.goto,
  error: result.error
};
```

#### Step 3: Edge Selection

```typescript
// Get outgoing edges
const candidates = graph.edges.filter(e => e.source === currentNode);

// Evaluate guards
const passedEdges = candidates.filter(edge => {
  return edge.guards?.every(guard => guard.evaluate(ctx).ok) ?? true;
});

// Select by priority
const selectedEdge = passedEdges.sort((a, b) => 
  (a.priority ?? 0) - (b.priority ?? 0)
)[0];
```

#### Step 4: State Transformation

```typescript
// Apply edge rules
for (const rule of selectedEdge.rules || []) {
  ctx = await rule(ctx);
}

// Execute transit actions
for (const action of selectedEdge.onTransit || []) {
  ctx = await action(ctx);
}
```

---

## Component Architecture

### Manager

The execution engine:

```typescript
class Manager<TCtx extends Ctx = Ctx> {
  constructor(
    private graph: GraphDef<TCtx>,
    private options: ManagerOptions<TCtx>
  ) {
    this.traverser = new Traverser(graph);
    this.middleware = new MiddlewarePipeline(options.middleware);
  }

  async run(input: RunInput<TCtx>): Promise<RunResult<TCtx>> {
    let ctx = this.initializeContext(input);
    
    while (!this.isComplete(ctx)) {
      ctx = await this.middleware.execute(async () => {
        return await this.traverser.step(ctx, this.handlers);
      });
    }
    
    return this.buildResult(ctx);
  }
}
```

### Traverser

Handles graph navigation:

```typescript
class Traverser<TCtx extends Ctx = Ctx> {
  constructor(private graph: GraphDef<TCtx>) {}

  async step(
    ctx: TCtx,
    handlers: HandlerRegistry<TCtx>
  ): Promise<TCtx> {
    const currentNode = this.getCurrentNode(ctx);
    const handler = handlers[currentNode.id];
    
    // Execute node
    const result = await this.executeNode(currentNode, handler, ctx);
    
    // Select next edge
    const edge = this.selectEdge(currentNode, result);
    
    // Transit
    return await this.transit(edge, result);
  }
}
```

### Middleware Pipeline

Wraps execution with cross-cutting concerns:

```typescript
class MiddlewarePipeline<TCtx extends Ctx = Ctx> {
  constructor(private middleware: Middleware<TCtx>[]) {}

  async execute(
    next: () => Promise<TCtx>
  ): Promise<TCtx> {
    let index = 0;
    
    const dispatch = async (): Promise<TCtx> => {
      if (index >= this.middleware.length) {
        return await next();
      }
      
      const mw = this.middleware[index++];
      return await mw.execute(ctx, dispatch);
    };
    
    return await dispatch();
  }
}
```

---

## Data Flow

### Immutable Context Pattern

Context is treated as immutable—each transformation creates a new context:

```typescript
// ❌ Don't mutate
async function handler(ctx: Ctx) {
  ctx.data.value = 42; // Mutation!
  return { data: ctx.data };
}

// ✅ Create new object
async function handler(ctx: Ctx) {
  return {
    data: {
      ...ctx.data,
      value: 42
    }
  };
}
```

### State Proposal Pattern

Use `propose()` for incremental updates:

```typescript
async function handler(ctx: Ctx) {
  ctx.propose({ step1Complete: true });
  await doWork();
  ctx.propose({ step2Complete: true });
  
  return { data: ctx.data };
}
```

### Service Injection

Services are injected at manager creation and available in context:

```typescript
const manager = new Manager(graph, {
  services: {
    db: databaseClient,
    logger: loggerService,
    cache: cacheClient
  }
});

// Access in handlers
async function handler(ctx: Ctx) {
  const data = await ctx.services.db.query('...');
  ctx.services.logger.info('Fetched:', data);
  return { data: { result: data } };
}
```

---

## Extension Points

### 1. Middleware

Add cross-cutting concerns:

```typescript
interface Middleware<TCtx extends Ctx = Ctx> {
  execute(
    ctx: TCtx,
    next: () => Promise<TCtx>
  ): Promise<TCtx>;
}

class CustomMiddleware implements Middleware {
  async execute(ctx, next) {
    console.log('Before:', ctx.currentNode);
    const result = await next();
    console.log('After:', result.currentNode);
    return result;
  }
}
```

### 2. Custom Guards

Implement reusable conditions:

```typescript
interface Guard<TCtx extends Ctx = Ctx> {
  id: string;
  evaluate(ctx: TCtx): GuardResult;
}

const customGuard: Guard = {
  id: 'myGuard',
  evaluate: (ctx) => ({
    ok: ctx.data.value > 100,
    reason: ctx.data.value <= 100 ? 'Value too low' : undefined
  })
};
```

### 3. Custom Rules

Transform context during transitions:

```typescript
interface Rule<TCtx extends Ctx = Ctx> {
  id: string;
  apply(ctx: TCtx): TCtx | Promise<TCtx>;
}

const customRule: Rule = {
  id: 'myRule',
  apply: (ctx) => ({
    ...ctx,
    data: {
      ...ctx.data,
      transformed: true
    }
  })
};
```

### 4. Custom Actions

Execute side effects:

```typescript
interface Action<TCtx extends Ctx = Ctx> {
  (ctx: TCtx): Promise<TCtx> | TCtx;
}

const customAction: Action = async (ctx) => {
  await sendNotification(ctx.data);
  return ctx;
};
```

---

## Performance Considerations

### 1. Handler Optimization

Keep handlers lightweight:

```typescript
// ✅ Good - fast handler
async function handler(ctx: Ctx) {
  return { data: { processed: true } };
}

// ❌ Avoid - heavy computation in handler
async function handler(ctx: Ctx) {
  const result = await heavyComputation(); // Move to service
  return { data: { result } };
}
```

### 2. Guard Evaluation

Guards are evaluated frequently—keep them simple:

```typescript
// ✅ Good - simple check
.guard('isReady', ctx => ctx.data.ready === true)

// ❌ Avoid - expensive operation
.guard('isReady', ctx => {
  const result = complexCalculation(ctx.data); // Too expensive
  return result > threshold;
})
```

### 3. Middleware Overhead

Minimize middleware count and keep them efficient:

```typescript
// ✅ Good - lightweight middleware
class FastMiddleware implements Middleware {
  async execute(ctx, next) {
    this.count++;
    return await next();
  }
}

// ❌ Avoid - heavy middleware
class SlowMiddleware implements Middleware {
  async execute(ctx, next) {
    await this.db.log(ctx); // I/O in hot path
    return await next();
  }
}
```

---

## Memory Management

### Context Size

Keep context data lean:

```typescript
// ✅ Good - minimal data
interface WorkflowData {
  userId: string;
  status: string;
}

// ❌ Avoid - large objects
interface WorkflowData {
  userId: string;
  status: string;
  fullUserProfile: { /* 100+ fields */ };
  allTransactions: Transaction[]; // Large array
}
```

### Artifact Storage

Use artifacts for large data:

```typescript
// Store large data in artifacts
async function handler(ctx: Ctx) {
  const largeData = await fetchLargeDataset();
  const artifactId = await ctx.services.storage.save(largeData);
  
  return {
    data: {
      ...ctx.data,
      artifactId // Store reference, not data
    }
  };
}
```

---

## Debugging

### Trace Middleware

Use `TraceMiddleware` to debug execution:

```typescript
import { TraceMiddleware } from '@quarry-systems/drift-core';

const trace = new TraceMiddleware();
const manager = new Manager(graph, {
  handlers: { /* ... */ },
  middleware: [trace]
});

await manager.run({ data: {} });

console.log('Execution trace:', trace.getTrace());
// Shows: node visits, edge traversals, timing
```

### Metrics Middleware

Track performance:

```typescript
import { MetricsMiddleware } from '@quarry-systems/drift-core';

const metrics = new MetricsMiddleware();
const manager = new Manager(graph, { middleware: [metrics] });

await manager.run({ data: {} });

const stats = metrics.getMetrics();
console.log('Total duration:', stats.totalDuration);
console.log('Node executions:', stats.nodeExecutions);
```

---

## Next Steps

- **[Getting Started](./getting-started.md)** - Build your first workflow
- **[Common Patterns](./patterns.md)** - Learn proven patterns
- **[Testing Guide](./testing.md)** - Test your workflows
- **[API Reference](../index.html)** - Explore the full API
