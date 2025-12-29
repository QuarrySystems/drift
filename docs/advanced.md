# Advanced Topics

Deep dive into advanced Drift features and techniques.

---

## Table of Contents

- [Dynamic Graph Construction](#dynamic-graph-construction)
- [Graph Composition](#graph-composition)
- [Custom Middleware](#custom-middleware)
- [Performance Optimization](#performance-optimization)
- [Advanced Guard Patterns](#advanced-guard-patterns)
- [Error Recovery Strategies](#error-recovery-strategies)

---

## Dynamic Graph Construction

Build graphs programmatically based on runtime conditions:

```typescript
interface DynamicWorkflowConfig {
  steps: Array<{ id: string; type: 'process' | 'validate' | 'transform' }>;
  conditions: Record<string, (ctx: Ctx) => boolean>;
}

function buildDynamicGraph(config: DynamicWorkflowConfig) {
  const builder = new ManagedCyclicGraph('dynamic-workflow');
  
  // Add nodes dynamically
  config.steps.forEach(step => {
    builder.node(step.id, {
      label: step.id,
      isEndpoint: step === config.steps[config.steps.length - 1]
    });
  });
  
  // Add conditional edges
  for (let i = 0; i < config.steps.length - 1; i++) {
    const current = config.steps[i];
    const next = config.steps[i + 1];
    
    const guardId = `can_${current.id}_to_${next.id}`;
    const condition = config.conditions[guardId];
    
    if (condition) {
      builder.guard(guardId, condition);
      builder.edge({
        from: current.id,
        to: next.id,
        guards: [guardId]
      });
    } else {
      builder.edge({ from: current.id, to: next.id });
    }
  }
  
  builder.start(config.steps[0].id);
  return builder.build();
}

// Usage
const config: DynamicWorkflowConfig = {
  steps: [
    { id: 'fetch', type: 'process' },
    { id: 'validate', type: 'validate' },
    { id: 'transform', type: 'transform' },
    { id: 'complete', type: 'process' }
  ],
  conditions: {
    'can_validate_to_transform': (ctx) => ctx.data.isValid === true
  }
};

const graph = buildDynamicGraph(config);
```

---

## Graph Composition

Combine multiple graphs into larger workflows:

```typescript
class GraphComposer {
  private graphs: Map<string, GraphDef> = new Map();
  
  register(name: string, graph: GraphDef) {
    this.graphs.set(name, graph);
  }
  
  compose(composition: {
    main: string;
    subgraphs: Array<{ at: string; graph: string }>;
  }): GraphDef {
    const mainGraph = this.graphs.get(composition.main);
    if (!mainGraph) throw new Error(`Graph not found: ${composition.main}`);
    
    const composed = { ...mainGraph };
    
    // Inject subgraphs at specified nodes
    for (const { at, graph: graphName } of composition.subgraphs) {
      const subgraph = this.graphs.get(graphName);
      if (!subgraph) throw new Error(`Subgraph not found: ${graphName}`);
      
      // Merge nodes with prefixed IDs
      for (const [nodeId, node] of Object.entries(subgraph.nodes)) {
        const prefixedId = `${at}_${nodeId}`;
        composed.nodes[prefixedId] = { ...node, id: prefixedId };
      }
      
      // Merge edges with prefixed IDs
      for (const edge of subgraph.edges) {
        composed.edges.push({
          ...edge,
          id: `${at}_${edge.id}`,
          source: `${at}_${edge.source}`,
          target: `${at}_${edge.target}`
        });
      }
      
      // Connect main graph to subgraph
      const entryNode = Object.keys(subgraph.nodes)[0];
      composed.edges.push({
        id: `entry_${at}`,
        source: at,
        target: `${at}_${entryNode}`
      });
    }
    
    return composed;
  }
}

// Usage
const composer = new GraphComposer();

composer.register('main', mainWorkflow);
composer.register('validation', validationSubgraph);
composer.register('processing', processingSubgraph);

const composedGraph = composer.compose({
  main: 'main',
  subgraphs: [
    { at: 'validate', graph: 'validation' },
    { at: 'process', graph: 'processing' }
  ]
});
```

---

## Custom Middleware

Build sophisticated middleware for cross-cutting concerns:

### Logging Middleware

```typescript
class DetailedLoggingMiddleware implements Middleware {
  private logs: Array<{
    timestamp: number;
    node: string;
    duration: number;
    data: unknown;
  }> = [];
  
  async execute(ctx: Ctx, next: () => Promise<Ctx>): Promise<Ctx> {
    const startTime = Date.now();
    const currentNode = ctx.currentNode;
    
    console.log(`[${new Date().toISOString()}] Entering node: ${currentNode}`);
    console.log('Context data:', JSON.stringify(ctx.data, null, 2));
    
    try {
      const result = await next();
      const duration = Date.now() - startTime;
      
      this.logs.push({
        timestamp: startTime,
        node: currentNode,
        duration,
        data: result.data
      });
      
      console.log(`[${new Date().toISOString()}] Exited node: ${currentNode} (${duration}ms)`);
      
      return result;
    } catch (error) {
      console.error(`[${new Date().toISOString()}] Error in node: ${currentNode}`, error);
      throw error;
    }
  }
  
  getLogs() {
    return this.logs;
  }
  
  exportLogs(format: 'json' | 'csv' = 'json'): string {
    if (format === 'json') {
      return JSON.stringify(this.logs, null, 2);
    }
    
    // CSV export
    const headers = 'timestamp,node,duration,data\n';
    const rows = this.logs.map(log =>
      `${log.timestamp},${log.node},${log.duration},"${JSON.stringify(log.data)}"`
    ).join('\n');
    
    return headers + rows;
  }
}
```

### Caching Middleware

```typescript
class CachingMiddleware implements Middleware {
  private cache: Map<string, { result: Ctx; expiry: number }> = new Map();
  
  constructor(private ttlMs: number = 60000) {}
  
  async execute(ctx: Ctx, next: () => Promise<Ctx>): Promise<Ctx> {
    const cacheKey = this.getCacheKey(ctx);
    const cached = this.cache.get(cacheKey);
    
    if (cached && Date.now() < cached.expiry) {
      console.log(`Cache hit for node: ${ctx.currentNode}`);
      return cached.result;
    }
    
    const result = await next();
    
    this.cache.set(cacheKey, {
      result,
      expiry: Date.now() + this.ttlMs
    });
    
    return result;
  }
  
  private getCacheKey(ctx: Ctx): string {
    return `${ctx.currentNode}:${JSON.stringify(ctx.data)}`;
  }
  
  clear() {
    this.cache.clear();
  }
}
```

### Rate Limiting Middleware

```typescript
class RateLimitMiddleware implements Middleware {
  private requests: Map<string, number[]> = new Map();
  
  constructor(
    private maxRequests: number = 10,
    private windowMs: number = 60000
  ) {}
  
  async execute(ctx: Ctx, next: () => Promise<Ctx>): Promise<Ctx> {
    const key = ctx.currentNode;
    const now = Date.now();
    
    // Get request timestamps for this node
    const timestamps = this.requests.get(key) || [];
    
    // Remove expired timestamps
    const validTimestamps = timestamps.filter(ts => now - ts < this.windowMs);
    
    if (validTimestamps.length >= this.maxRequests) {
      const oldestTimestamp = validTimestamps[0];
      const waitTime = this.windowMs - (now - oldestTimestamp);
      
      throw new Error(
        `Rate limit exceeded for node ${key}. Retry after ${waitTime}ms`
      );
    }
    
    // Record this request
    validTimestamps.push(now);
    this.requests.set(key, validTimestamps);
    
    return await next();
  }
}
```

---

## Performance Optimization

### Handler Optimization

Keep handlers lightweight and focused:

```typescript
// ✅ Good - lightweight handler
async function processHandler(ctx: Ctx) {
  const result = await ctx.services.processor.process(ctx.data.input);
  return { data: { ...ctx.data, result } };
}

// ❌ Avoid - heavy computation in handler
async function processHandler(ctx: Ctx) {
  // Move heavy work to services
  const result = heavyComputation(ctx.data); // Too slow
  return { data: { ...ctx.data, result } };
}
```

### Guard Performance

Guards are evaluated frequently—keep them simple:

```typescript
// ✅ Good - simple boolean check
.guard('isReady', ctx => ctx.data.ready === true)

// ❌ Avoid - expensive computation
.guard('isReady', ctx => {
  const score = complexCalculation(ctx.data); // Too expensive
  return score > threshold;
})
```

### Middleware Efficiency

Minimize middleware overhead:

```typescript
// ✅ Good - lightweight tracking
class CounterMiddleware implements Middleware {
  private count = 0;
  
  async execute(ctx: Ctx, next: () => Promise<Ctx>): Promise<Ctx> {
    this.count++;
    return await next();
  }
}

// ❌ Avoid - I/O in hot path
class LoggingMiddleware implements Middleware {
  async execute(ctx: Ctx, next: () => Promise<Ctx>): Promise<Ctx> {
    await this.db.log(ctx); // Slow I/O operation
    return await next();
  }
}
```

### Memory Management

Keep context data lean:

```typescript
// ✅ Good - minimal context
interface WorkflowData {
  userId: string;
  status: string;
  resultId: string; // Reference, not full data
}

// ❌ Avoid - large objects in context
interface WorkflowData {
  userId: string;
  status: string;
  fullUserProfile: { /* 100+ fields */ };
  allResults: LargeObject[]; // Heavy array
}
```

### Using Artifact Store

Store large data outside context:

```typescript
async function processLargeDataHandler(ctx: Ctx) {
  const largeData = await fetchLargeDataset();
  
  // Store in artifact store, keep reference in context
  const artifactId = await ctx.services.artifacts.save('dataset', largeData);
  
  return {
    data: {
      ...ctx.data,
      datasetRef: artifactId // Just the reference
    }
  };
}

// Later, retrieve from artifact store
async function consumeDataHandler(ctx: Ctx) {
  const largeData = await ctx.services.artifacts.get(ctx.data.datasetRef);
  // Process largeData
  return { data: ctx.data };
}
```

---

## Advanced Guard Patterns

### Composite Guards

Combine multiple guards with logic operators:

```typescript
class CompositeGuard implements Guard {
  constructor(
    private operator: 'AND' | 'OR' | 'XOR',
    private guards: Guard[]
  ) {}
  
  evaluate(ctx: Ctx): GuardResult {
    const results = this.guards.map(g => g.evaluate(ctx));
    
    switch (this.operator) {
      case 'AND':
        return {
          ok: results.every(r => r.ok),
          reason: results.find(r => !r.ok)?.reason
        };
      
      case 'OR':
        return {
          ok: results.some(r => r.ok),
          reason: results.every(r => !r.ok) 
            ? 'All guards failed' 
            : undefined
        };
      
      case 'XOR':
        const passCount = results.filter(r => r.ok).length;
        return {
          ok: passCount === 1,
          reason: passCount !== 1 
            ? `Expected exactly 1 guard to pass, got ${passCount}` 
            : undefined
        };
    }
  }
}

// Usage
const compositeGuard = new CompositeGuard('AND', [
  { id: 'auth', evaluate: ctx => ({ ok: ctx.data.authenticated }) },
  { id: 'permission', evaluate: ctx => ({ ok: ctx.data.hasPermission }) }
]);
```

### Time-Based Guards

Guards that depend on time:

```typescript
class TimeWindowGuard implements Guard {
  constructor(
    public id: string,
    private startHour: number,
    private endHour: number
  ) {}
  
  evaluate(ctx: Ctx): GuardResult {
    const hour = new Date().getHours();
    const inWindow = hour >= this.startHour && hour < this.endHour;
    
    return {
      ok: inWindow,
      reason: inWindow 
        ? undefined 
        : `Outside time window (${this.startHour}-${this.endHour})`
    };
  }
}

// Usage
.guard('businessHours', new TimeWindowGuard('businessHours', 9, 17))
```

---

## Error Recovery Strategies

### Graceful Degradation

Handle failures without crashing the workflow:

```typescript
async function fetchWithFallbackHandler(ctx: Ctx) {
  try {
    const data = await ctx.services.api.fetch('/data');
    return { data: { ...ctx.data, result: data } };
  } catch (error) {
    // Fallback to cached data
    const cached = await ctx.services.cache.get('last-known-data');
    return {
      data: {
        ...ctx.data,
        result: cached,
        degraded: true
      }
    };
  }
}
```

### Retry with Circuit Breaker

Combine retry logic with circuit breaker pattern:

```typescript
import { retry, CircuitBreaker } from '@quarry-systems/drift-core';

const circuitBreaker = new CircuitBreaker({
  failureThreshold: 5,
  resetTimeoutMs: 60000
});

async function resilientHandler(ctx: Ctx) {
  return await circuitBreaker.execute(async () => {
    return await retry(
      async () => {
        return await ctx.services.api.call();
      },
      {
        maxAttempts: 3,
        delayMs: 1000,
        backoff: 'exponential'
      }
    );
  });
}
```

### Error Boundaries

Isolate failures to specific workflow sections:

```typescript
const graph = new ManagedCyclicGraph('error-boundary')
  .node('criticalPath', { label: 'Critical Path' })
  .node('riskyOperation', { label: 'Risky Operation' })
  .node('errorHandler', { label: 'Error Handler' })
  .node('success', { label: 'Success', isEndpoint: true })
  
  .edge({ from: 'criticalPath', to: 'riskyOperation' })
  .edge({ from: 'riskyOperation', to: 'success', guards: ['success'] })
  .edge({ from: 'riskyOperation', to: 'errorHandler', guards: ['!success'] })
  .edge({ from: 'errorHandler', to: 'success' }) // Continue after handling
  
  .start('criticalPath')
  .build();
```

---

## Next Steps

- **[Getting Started](./getting-started.md)** - Build your first workflow
- **[Common Patterns](./patterns.md)** - Learn proven patterns
- **[Testing Guide](./testing.md)** - Test advanced features
- **[Architecture](./architecture.md)** - Understand the internals
