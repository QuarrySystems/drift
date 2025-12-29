# Middleware Guide

## Overview

Middleware provides extensibility points for observing and monitoring graph execution without modifying core logic. Middleware can track performance, log events, collect metrics, send telemetry, and more.

**Key Characteristics:**
- **Observer-only** (v1.0): Middleware observes events but cannot modify execution flow
- **Type-safe**: Full TypeScript support with generic context types
- **Composable**: Multiple middleware can be combined
- **Optional hooks**: Implement only the lifecycle events you need
- **Async-friendly**: All hooks support async operations

---

## Quick Start

### Using Built-in Middleware

```typescript
import { Manager, createLoggingMiddleware, createMetricsMiddleware } from '@quarry-systems/drift-core';

const metricsMiddleware = createMetricsMiddleware();

const manager = new Manager(graph, {
  middleware: [
    createLoggingMiddleware({ logNodes: true, logErrors: true }),
    metricsMiddleware
  ]
});

await manager.start();

// Access collected metrics
const metrics = metricsMiddleware.getMetrics();
console.log('Node performance:', metrics.nodes);
```

### Creating Custom Middleware

```typescript
import type { Middleware } from '@quarry-systems/drift-contracts';

const customMiddleware: Middleware = {
  name: 'my-middleware',
  version: '1.0.0',
  
  async onNodeEnd(event) {
    console.log(`Node ${event.nodeId} took ${event.duration}ms`);
  }
};

const manager = new Manager(graph, {
  middleware: [customMiddleware]
});
```

---

## Middleware Interface

```typescript
interface Middleware<TCtx extends Ctx = Ctx> {
  /** Middleware name (for identification) */
  name: string;
  
  /** Semantic version */
  version: string;
  
  /** Called when a node starts execution */
  onNodeStart?(event: NodeStartEvent<TCtx>): void | Promise<void>;
  
  /** Called when a node completes execution */
  onNodeEnd?(event: NodeEndEvent<TCtx>): void | Promise<void>;
  
  /** Called when a service method is invoked */
  onServiceCallStart?(event: ServiceCallStartEvent): void | Promise<void>;
  
  /** Called when a service method completes */
  onServiceCallEnd?(event: ServiceCallEndEvent): void | Promise<void>;
  
  /** Called when an error occurs */
  onError?(event: ErrorEvent): void | Promise<void>;
  
  /** Called when a snapshot is saved */
  onSnapshot?(event: SnapshotEvent<TCtx>): void | Promise<void>;
}
```

---

## Lifecycle Hooks

### onNodeStart

Fired when a node begins execution.

```typescript
interface NodeStartEvent<TCtx> {
  nodeId: string;
  timestamp: number;
  context: TCtx;
  runId: string;
  graphId: string;
}
```

**Use Cases:**
- Start performance timers
- Log node entry
- Track execution flow
- Initialize node-specific resources

**Example:**
```typescript
onNodeStart(event) {
  console.log(`[${event.graphId}] Starting node: ${event.nodeId}`);
  this.timers.set(event.nodeId, Date.now());
}
```

### onNodeEnd

Fired when a node completes execution (success or failure).

```typescript
interface NodeEndEvent<TCtx> {
  nodeId: string;
  timestamp: number;
  duration: number;
  context: TCtx;
  runId: string;
  graphId: string;
  success: boolean;
  error?: ExecutionError;
}
```

**Use Cases:**
- Record performance metrics
- Log completion status
- Send APM data
- Track success/failure rates

**Example:**
```typescript
onNodeEnd(event) {
  const status = event.success ? '✓' : '✗';
  console.log(`${status} ${event.nodeId} (${event.duration}ms)`);
  
  if (!event.success) {
    this.errorCount++;
  }
}
```

### onServiceCallStart

Fired when a service method is called.

```typescript
interface ServiceCallStartEvent {
  service: string;
  method: string;
  args: unknown[];
  timestamp: number;
  runId: string;
  nodeId?: string;
}
```

**Use Cases:**
- Track service dependencies
- Log service calls
- Monitor external API usage
- Debug service interactions

### onServiceCallEnd

Fired when a service method completes.

```typescript
interface ServiceCallEndEvent {
  service: string;
  method: string;
  args: unknown[];
  timestamp: number;
  duration: number;
  runId: string;
  nodeId?: string;
  success: boolean;
  result?: unknown;
  error?: Error;
}
```

**Use Cases:**
- Track service performance
- Monitor service reliability
- Log service errors
- Collect service metrics

### onError

Fired when an error occurs during execution.

```typescript
interface ErrorEvent {
  error: ExecutionError;
  timestamp: number;
  runId: string;
  graphId: string;
  nodeId?: string;
  recoverable: boolean;
}
```

**Use Cases:**
- Error tracking and alerting
- Send errors to monitoring services (Sentry, Rollbar)
- Log error details
- Track error rates

**Example:**
```typescript
async onError(event) {
  await fetch('https://api.sentry.io/errors', {
    method: 'POST',
    body: JSON.stringify({
      message: event.error.message,
      stack: event.error.stack,
      tags: {
        runId: event.runId,
        nodeId: event.nodeId,
        recoverable: event.recoverable
      }
    })
  });
}
```

### onSnapshot

Fired when a snapshot is saved.

```typescript
interface SnapshotEvent<TCtx> {
  runId: string;
  graphId: string;
  version: number;
  nodeId: string;
  context: TCtx;
  timestamp: number;
}
```

**Use Cases:**
- Track snapshot frequency
- Monitor snapshot size
- Debug state changes
- Audit trail

---

## Real-World Examples

### APM Integration (Datadog)

```typescript
import type { Middleware } from '@quarry-systems/drift-contracts';

export function createDatadogMiddleware(apiKey: string): Middleware {
  return {
    name: 'datadog-apm',
    version: '1.0.0',
    
    async onNodeEnd(event) {
      await fetch('https://api.datadoghq.com/api/v1/series', {
        method: 'POST',
        headers: { 'DD-API-KEY': apiKey },
        body: JSON.stringify({
          series: [{
            metric: 'mcg.node.duration',
            points: [[event.timestamp, event.duration]],
            tags: [
              `node:${event.nodeId}`,
              `graph:${event.graphId}`,
              `success:${event.success}`
            ]
          }]
        })
      });
    }
  };
}
```

### Distributed Tracing (OpenTelemetry)

```typescript
import { trace, context, SpanStatusCode } from '@opentelemetry/api';

export function createOpenTelemetryMiddleware(): Middleware {
  const tracer = trace.getTracer('mcg-tracer');
  const spans = new Map();
  
  return {
    name: 'opentelemetry',
    version: '1.0.0',
    
    onNodeStart(event) {
      const span = tracer.startSpan(`node.${event.nodeId}`, {
        attributes: {
          'mcg.run_id': event.runId,
          'mcg.graph_id': event.graphId,
          'mcg.node_id': event.nodeId
        }
      });
      spans.set(event.nodeId, span);
    },
    
    onNodeEnd(event) {
      const span = spans.get(event.nodeId);
      if (span) {
        span.setStatus({
          code: event.success ? SpanStatusCode.OK : SpanStatusCode.ERROR,
          message: event.error?.message
        });
        span.end();
        spans.delete(event.nodeId);
      }
    }
  };
}
```

### Error Tracking (Sentry)

```typescript
import * as Sentry from '@sentry/node';

export function createSentryMiddleware(): Middleware {
  return {
    name: 'sentry',
    version: '1.0.0',
    
    onError(event) {
      Sentry.captureException(event.error, {
        tags: {
          runId: event.runId,
          graphId: event.graphId,
          nodeId: event.nodeId,
          recoverable: event.recoverable
        },
        level: event.recoverable ? 'warning' : 'error'
      });
    }
  };
}
```

### Custom Analytics

```typescript
export function createAnalyticsMiddleware(analyticsUrl: string): Middleware {
  const events: any[] = [];
  
  return {
    name: 'analytics',
    version: '1.0.0',
    
    onNodeEnd(event) {
      events.push({
        type: 'node_execution',
        nodeId: event.nodeId,
        duration: event.duration,
        success: event.success,
        timestamp: event.timestamp
      });
      
      // Batch send every 10 events
      if (events.length >= 10) {
        fetch(analyticsUrl, {
          method: 'POST',
          body: JSON.stringify({ events })
        }).then(() => events.length = 0);
      }
    }
  };
}
```

---

## Best Practices

### 1. Name and Version Your Middleware

```typescript
// Good
{
  name: 'my-company-apm',
  version: '1.2.0'
}

// Bad
{
  name: 'middleware',
  version: '1.0'
}
```

### 2. Handle Errors Gracefully

```typescript
async onNodeEnd(event) {
  try {
    await sendMetrics(event);
  } catch (error) {
    // Don't let middleware errors break execution
    console.error('Middleware error:', error);
  }
}
```

### 3. Avoid Blocking Operations

```typescript
// Good - fire and forget
onNodeEnd(event) {
  sendMetrics(event).catch(console.error);
}

// Bad - blocks execution
async onNodeEnd(event) {
  await sendMetrics(event); // Only if necessary
}
```

### 4. Use Batching for High-Frequency Events

```typescript
const buffer: Event[] = [];

onNodeEnd(event) {
  buffer.push(event);
  
  if (buffer.length >= 100) {
    sendBatch(buffer.splice(0, 100));
  }
}
```

### 5. Implement Cleanup

```typescript
export function createMiddleware(): Middleware & { cleanup(): void } {
  const timers: NodeJS.Timeout[] = [];
  
  return {
    name: 'my-middleware',
    version: '1.0.0',
    
    onNodeEnd(event) {
      const timer = setTimeout(() => sendMetrics(event), 1000);
      timers.push(timer);
    },
    
    cleanup() {
      timers.forEach(clearTimeout);
    }
  };
}
```

---

## Composing Middleware

Use `composeMiddleware()` to combine multiple middleware:

```typescript
import { composeMiddleware } from '@quarry-systems/drift-contracts';

const composed = composeMiddleware([
  loggingMiddleware,
  metricsMiddleware,
  tracingMiddleware
]);

const manager = new Manager(graph, {
  middleware: [composed]
});
```

---

## Testing Middleware

```typescript
import { describe, it, expect } from 'vitest';

describe('CustomMiddleware', () => {
  it('should track node executions', () => {
    const middleware = createCustomMiddleware();
    const events: any[] = [];
    
    middleware.onNodeEnd?.({
      nodeId: 'test-node',
      duration: 100,
      success: true,
      timestamp: Date.now(),
      context: {} as any,
      runId: 'run-1',
      graphId: 'graph-1'
    });
    
    expect(events).toHaveLength(1);
    expect(events[0].nodeId).toBe('test-node');
  });
});
```

---

## TypeScript Tips

### Generic Context Types

```typescript
interface MyContext extends Ctx {
  global: { apiKey: string };
  injected: { userId: string };
}

const middleware: Middleware<MyContext> = {
  name: 'typed-middleware',
  version: '1.0.0',
  
  onNodeStart(event) {
    // event.context is typed as MyContext
    const apiKey = event.context.global.apiKey;
  }
};
```

### Extending Middleware

```typescript
interface ExtendedMiddleware extends Middleware {
  getMetrics(): Metrics;
  reset(): void;
}

export function createExtendedMiddleware(): ExtendedMiddleware {
  const metrics = { /* ... */ };
  
  return {
    name: 'extended',
    version: '1.0.0',
    
    onNodeEnd(event) { /* ... */ },
    
    getMetrics() { return metrics; },
    reset() { /* ... */ }
  };
}
```

---

## FAQ

**Q: Can middleware modify the context?**  
A: No, in v1.0 middleware is observer-only. Context modification may be added in future versions.

**Q: What happens if middleware throws an error?**  
A: Middleware errors should be caught internally. Uncaught errors may interrupt execution.

**Q: Can I access the graph definition in middleware?**  
A: Not directly. You have access to `graphId` and `nodeId` in events.

**Q: How do I share state between hooks?**  
A: Use closure variables or a Map keyed by `runId`.

**Q: Are hooks called in parallel or series?**  
A: Middleware are called in registration order, awaiting each async hook before proceeding.

---

## Next Steps

- Explore built-in middleware: `createLoggingMiddleware()`, `createMetricsMiddleware()`
- Check the [API Reference](./API_REFERENCE.md) for detailed type definitions
- See [Examples](./examples/) for more real-world use cases
