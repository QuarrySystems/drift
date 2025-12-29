# Getting Started with Drift

This guide walks you through building your first graph-based workflow with Drift.

---

## Installation

```bash
npm install @quarry-systems/drift-core @quarry-systems/drift-contracts
```

For testing utilities:
```bash
npm install --save-dev @quarry-systems/drift-testing
```

---

## Your First Graph

### Step 1: Define Your Workflow

Let's build a simple data processing pipeline:

```typescript
import { ManagedCyclicGraph, Manager } from '@quarry-systems/drift-core';

// Define your data types
interface WorkflowData {
  input: string;
  processed?: string;
  validated?: boolean;
}

// Build the graph
const graph = new ManagedCyclicGraph<WorkflowData>('data-pipeline')
  .node('fetch', { label: 'Fetch Data' })
  .node('process', { label: 'Process Data' })
  .node('validate', { label: 'Validate Results' })
  .node('complete', { label: 'Complete', isEndpoint: true })
  
  .edge({ from: 'fetch', to: 'process' })
  .edge({ from: 'process', to: 'validate' })
  .edge({ from: 'validate', to: 'complete' })
  
  .start('fetch')
  .build();
```

### Step 2: Implement Node Handlers

Each node needs a handler function:

```typescript
import type { Ctx } from '@quarry-systems/drift-contracts';

// Fetch handler
async function fetchHandler(ctx: Ctx<WorkflowData>) {
  console.log('Fetching data...');
  return {
    data: {
      ...ctx.data,
      input: 'raw data from source'
    }
  };
}

// Process handler
async function processHandler(ctx: Ctx<WorkflowData>) {
  console.log('Processing:', ctx.data.input);
  return {
    data: {
      ...ctx.data,
      processed: ctx.data.input.toUpperCase()
    }
  };
}

// Validate handler
async function validateHandler(ctx: Ctx<WorkflowData>) {
  const isValid = ctx.data.processed && ctx.data.processed.length > 0;
  console.log('Validation:', isValid ? 'PASS' : 'FAIL');
  return {
    data: {
      ...ctx.data,
      validated: isValid
    }
  };
}

// Complete handler
async function completeHandler(ctx: Ctx<WorkflowData>) {
  console.log('Workflow complete!', ctx.data);
  return { data: ctx.data };
}
```

### Step 3: Register Handlers and Execute

```typescript
// Create manager with handlers
const manager = new Manager(graph, {
  handlers: {
    fetch: fetchHandler,
    process: processHandler,
    validate: validateHandler,
    complete: completeHandler
  }
});

// Execute the workflow
const result = await manager.run({
  data: { input: '' }
});

console.log('Final result:', result.data);
```

---

## Adding Conditional Logic

### Guards for Branching

Guards control which edges can be traversed:

```typescript
const graph = new ManagedCyclicGraph<{ score: number }>('scoring')
  .guard('highScore', ctx => ctx.data.score >= 80)
  .guard('lowScore', ctx => ctx.data.score < 80)
  
  .node('evaluate', { label: 'Evaluate' })
  .node('success', { label: 'Success Path', isEndpoint: true })
  .node('retry', { label: 'Retry Path', isEndpoint: true })
  
  .edge({ from: 'evaluate', to: 'success', guards: ['highScore'] })
  .edge({ from: 'evaluate', to: 'retry', guards: ['lowScore'] })
  
  .start('evaluate')
  .build();
```

### Rules for State Transformation

Rules modify context data during edge traversal:

```typescript
const graph = new ManagedCyclicGraph<{ count: number }>('counter')
  .rule('increment', (ctx) => ({
    ...ctx,
    data: { count: ctx.data.count + 1 }
  }))
  
  .node('start', { label: 'Start' })
  .node('end', { label: 'End', isEndpoint: true })
  
  .edge({ from: 'start', to: 'end', rules: ['increment'] })
  
  .start('start')
  .build();
```

---

## Working with Context

The `Ctx` object carries state through your workflow:

```typescript
interface Ctx<TData = Record<string, unknown>> {
  // Your workflow data
  data: TData;
  
  // External dependencies
  injected: Record<string, unknown>;
  
  // Injected services
  services: Record<string, unknown>;
  
  // Execution metadata
  node: Record<string, Record<string, unknown>>;
  timestamp: number;
  
  // Methods
  propose(patch: Partial<TData>): void;
}
```

### Example: Using Services

```typescript
// Inject services
const manager = new Manager(graph, {
  handlers: { /* ... */ },
  services: {
    db: databaseClient,
    logger: loggerService,
    cache: redisClient
  }
});

// Access in handlers
async function handler(ctx: Ctx) {
  const data = await ctx.services.db.query('SELECT * FROM users');
  ctx.services.logger.info('Fetched users:', data.length);
  return { data: { users: data } };
}
```

---

## Error Handling

### Try-Catch in Handlers

```typescript
async function riskyHandler(ctx: Ctx) {
  try {
    const result = await externalAPI.call();
    return { data: { result } };
  } catch (error) {
    console.error('API call failed:', error);
    return {
      data: { error: error.message },
      goto: 'error-handler' // Jump to error node
    };
  }
}
```

### Retry Logic with Guards

```typescript
const graph = new ManagedCyclicGraph<{ attempts: number }>('retry-flow')
  .guard('canRetry', ctx => ctx.data.attempts < 3)
  
  .node('process', { label: 'Process' })
  .node('verify', { label: 'Verify' })
  .node('failed', { label: 'Failed', isEndpoint: true })
  
  .edge({ from: 'process', to: 'verify' })
  .edge({ from: 'verify', to: 'process', guards: ['canRetry'] })
  .edge({ from: 'verify', to: 'failed', guards: ['!canRetry'] })
  
  .start('process')
  .build();
```

---

## Middleware

Add cross-cutting concerns with middleware:

```typescript
import { MetricsMiddleware, TraceMiddleware } from '@quarry-systems/drift-core';

const metrics = new MetricsMiddleware();
const trace = new TraceMiddleware();

const manager = new Manager(graph, {
  handlers: { /* ... */ },
  middleware: [metrics, trace]
});

// After execution
console.log('Metrics:', metrics.getMetrics());
console.log('Trace:', trace.getTrace());
```

---

## Next Steps

- **[Common Patterns](./patterns.md)** - Learn advanced workflow patterns
- **[Testing Guide](./testing.md)** - Write tests for your graphs
- **[Architecture](./architecture.md)** - Understand how Drift works internally
- **[API Reference](../index.html)** - Explore the full API

---

## Quick Reference

### Essential Imports

```typescript
// Core
import { ManagedCyclicGraph, Manager } from '@quarry-systems/drift-core';
import type { Ctx } from '@quarry-systems/drift-contracts';

// Middleware
import { MetricsMiddleware, TraceMiddleware } from '@quarry-systems/drift-core';

// Testing
import { RecordingMiddleware, ReplayMiddleware } from '@quarry-systems/drift-testing';
```

### Basic Graph Template

```typescript
const graph = new ManagedCyclicGraph<YourDataType>('graph-id')
  .node('start', { label: 'Start' })
  .node('end', { label: 'End', isEndpoint: true })
  .edge({ from: 'start', to: 'end' })
  .start('start')
  .build();

const manager = new Manager(graph, {
  handlers: {
    start: async (ctx) => ({ data: ctx.data }),
    end: async (ctx) => ({ data: ctx.data })
  }
});

const result = await manager.run({ data: {} });
```
