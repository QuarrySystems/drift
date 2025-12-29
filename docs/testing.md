# Testing Guide

Learn how to write comprehensive tests for your Drift workflows.

---

## Table of Contents

- [Testing Philosophy](#testing-philosophy)
- [Unit Testing Handlers](#unit-testing-handlers)
- [Integration Testing Graphs](#integration-testing-graphs)
- [Recording and Replay](#recording-and-replay)
- [Mocking Dependencies](#mocking-dependencies)
- [Testing Patterns](#testing-patterns)

---

## Testing Philosophy

Drift workflows have multiple layers to test:

1. **Handler Logic** - Pure functions that transform context
2. **Graph Structure** - Node connections and edge conditions
3. **Guard Conditions** - Business logic for routing
4. **End-to-End Flows** - Complete workflow execution

---

## Unit Testing Handlers

Test handlers in isolation:

```typescript
import { describe, it, expect } from 'vitest';
import type { Ctx } from '@quarry-systems/drift-contracts';

// Handler to test
async function processHandler(ctx: Ctx<{ value: number }>) {
  return {
    data: {
      value: ctx.data.value * 2
    }
  };
}

describe('processHandler', () => {
  it('should double the value', async () => {
    const ctx: Ctx<{ value: number }> = {
      data: { value: 5 },
      injected: {},
      services: {},
      node: {},
      artifacts: {},
      timestamp: Date.now(),
      propose: () => {},
      goto: undefined,
      error: undefined
    };

    const result = await processHandler(ctx);
    
    expect(result.data.value).toBe(10);
  });

  it('should handle zero', async () => {
    const ctx: Ctx<{ value: number }> = {
      data: { value: 0 },
      injected: {},
      services: {},
      node: {},
      artifacts: {},
      timestamp: Date.now(),
      propose: () => {},
      goto: undefined,
      error: undefined
    };

    const result = await processHandler(ctx);
    
    expect(result.data.value).toBe(0);
  });
});
```

---

## Integration Testing Graphs

Test complete graph execution:

```typescript
import { describe, it, expect } from 'vitest';
import { ManagedCyclicGraph, Manager } from '@quarry-systems/drift-core';

describe('Data Pipeline Graph', () => {
  it('should process data through all nodes', async () => {
    const graph = new ManagedCyclicGraph<{ input: string; output?: string }>('test-pipeline')
      .node('fetch', { label: 'Fetch' })
      .node('transform', { label: 'Transform' })
      .node('complete', { label: 'Complete', isEndpoint: true })
      .edge({ from: 'fetch', to: 'transform' })
      .edge({ from: 'transform', to: 'complete' })
      .start('fetch')
      .build();

    const manager = new Manager(graph, {
      handlers: {
        fetch: async (ctx) => ({
          data: { ...ctx.data, input: 'raw data' }
        }),
        transform: async (ctx) => ({
          data: { ...ctx.data, output: ctx.data.input.toUpperCase() }
        }),
        complete: async (ctx) => ({ data: ctx.data })
      }
    });

    const result = await manager.run({ data: { input: '' } });

    expect(result.data.input).toBe('raw data');
    expect(result.data.output).toBe('RAW DATA');
  });

  it('should handle conditional routing', async () => {
    const graph = new ManagedCyclicGraph<{ score: number; result?: string }>('conditional')
      .guard('highScore', ctx => ctx.data.score >= 80)
      .node('evaluate', { label: 'Evaluate' })
      .node('pass', { label: 'Pass', isEndpoint: true })
      .node('fail', { label: 'Fail', isEndpoint: true })
      .edge({ from: 'evaluate', to: 'pass', guards: ['highScore'] })
      .edge({ from: 'evaluate', to: 'fail', guards: ['!highScore'] })
      .start('evaluate')
      .build();

    const manager = new Manager(graph, {
      handlers: {
        evaluate: async (ctx) => ({ data: ctx.data }),
        pass: async (ctx) => ({ data: { ...ctx.data, result: 'PASS' } }),
        fail: async (ctx) => ({ data: { ...ctx.data, result: 'FAIL' } })
      }
    });

    // Test high score
    const highResult = await manager.run({ data: { score: 90 } });
    expect(highResult.data.result).toBe('PASS');

    // Test low score
    const lowResult = await manager.run({ data: { score: 50 } });
    expect(lowResult.data.result).toBe('FAIL');
  });
});
```

---

## Recording and Replay

Use `RecordingMiddleware` and `ReplayMiddleware` for deterministic testing:

### Recording Execution

```typescript
import { RecordingMiddleware } from '@quarry-systems/drift-testing';

describe('Workflow Recording', () => {
  it('should record execution for replay', async () => {
    const recorder = new RecordingMiddleware();
    
    const manager = new Manager(graph, {
      handlers: { /* ... */ },
      middleware: [recorder]
    });

    await manager.run({ data: { input: 'test' } });

    // Export recording
    const recording = recorder.export();
    
    expect(recording.nodes).toHaveLength(3);
    expect(recording.edges).toHaveLength(2);
    
    // Save for replay
    fs.writeFileSync('test-recording.json', JSON.stringify(recording));
  });
});
```

### Replaying Execution

```typescript
import { ReplayMiddleware } from '@quarry-systems/drift-testing';

describe('Workflow Replay', () => {
  it('should replay recorded execution deterministically', async () => {
    // Load recording
    const recording = JSON.parse(fs.readFileSync('test-recording.json', 'utf-8'));
    
    const replayer = new ReplayMiddleware(recording);
    
    const manager = new Manager(graph, {
      handlers: { /* ... */ },
      middleware: [replayer]
    });

    const result = await manager.run({ data: { input: 'test' } });

    // Result should match original recording
    expect(result.data).toEqual(recording.finalState);
  });

  it('should detect deviations from recording', async () => {
    const recording = JSON.parse(fs.readFileSync('test-recording.json', 'utf-8'));
    const replayer = new ReplayMiddleware(recording, { strict: true });
    
    const manager = new Manager(graph, {
      handlers: {
        // Modified handler that deviates from recording
        fetch: async (ctx) => ({
          data: { ...ctx.data, input: 'DIFFERENT' }
        })
      },
      middleware: [replayer]
    });

    await expect(manager.run({ data: {} })).rejects.toThrow('Replay deviation detected');
  });
});
```

---

## Mocking Dependencies

### Mocking Services

```typescript
import { describe, it, expect, vi } from 'vitest';

describe('Service Integration', () => {
  it('should use mocked services', async () => {
    // Create mock services
    const mockDb = {
      query: vi.fn().mockResolvedValue([{ id: 1, name: 'Test' }])
    };

    const mockLogger = {
      info: vi.fn(),
      error: vi.fn()
    };

    const manager = new Manager(graph, {
      handlers: {
        fetch: async (ctx) => {
          const data = await ctx.services.db.query('SELECT * FROM users');
          ctx.services.logger.info('Fetched users:', data.length);
          return { data: { users: data } };
        }
      },
      services: {
        db: mockDb,
        logger: mockLogger
      }
    });

    const result = await manager.run({ data: {} });

    expect(mockDb.query).toHaveBeenCalledWith('SELECT * FROM users');
    expect(mockLogger.info).toHaveBeenCalledWith('Fetched users:', 1);
    expect(result.data.users).toHaveLength(1);
  });
});
```

### Mocking External APIs

```typescript
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import nock from 'nock';

describe('External API Integration', () => {
  beforeEach(() => {
    nock('https://api.example.com')
      .get('/data')
      .reply(200, { value: 'test data' });
  });

  afterEach(() => {
    nock.cleanAll();
  });

  it('should fetch from external API', async () => {
    const manager = new Manager(graph, {
      handlers: {
        fetch: async (ctx) => {
          const response = await fetch('https://api.example.com/data');
          const data = await response.json();
          return { data: { apiData: data } };
        }
      }
    });

    const result = await manager.run({ data: {} });

    expect(result.data.apiData.value).toBe('test data');
  });
});
```

---

## Testing Patterns

### Testing Retry Logic

```typescript
describe('Retry Pattern', () => {
  it('should retry on failure', async () => {
    let attempts = 0;

    const graph = new ManagedCyclicGraph<{ attempts: number }>('retry')
      .guard('canRetry', ctx => ctx.data.attempts < 3)
      .node('execute', { label: 'Execute' })
      .node('success', { label: 'Success', isEndpoint: true })
      .node('failed', { label: 'Failed', isEndpoint: true })
      .edge({ from: 'execute', to: 'success', guards: ['success'] })
      .edge({ from: 'execute', to: 'execute', guards: ['!success', 'canRetry'] })
      .edge({ from: 'execute', to: 'failed', guards: ['!success', '!canRetry'] })
      .start('execute')
      .build();

    const manager = new Manager(graph, {
      handlers: {
        execute: async (ctx) => {
          attempts++;
          // Fail first 2 times, succeed on 3rd
          if (attempts < 3) {
            return {
              data: { attempts: ctx.data.attempts + 1 },
              goto: 'execute'
            };
          }
          return { data: ctx.data, goto: 'success' };
        },
        success: async (ctx) => ({ data: ctx.data }),
        failed: async (ctx) => ({ data: ctx.data })
      }
    });

    const result = await manager.run({ data: { attempts: 0 } });

    expect(attempts).toBe(3);
    expect(result.currentNode).toBe('success');
  });
});
```

### Testing Error Handling

```typescript
describe('Error Handling', () => {
  it('should handle errors gracefully', async () => {
    const graph = new ManagedCyclicGraph<{ error?: string }>('error-handling')
      .node('risky', { label: 'Risky Operation' })
      .node('error', { label: 'Error Handler', isEndpoint: true })
      .edge({ from: 'risky', to: 'error' })
      .start('risky')
      .build();

    const manager = new Manager(graph, {
      handlers: {
        risky: async (ctx) => {
          try {
            throw new Error('Something went wrong');
          } catch (error) {
            return {
              data: { error: error.message },
              goto: 'error'
            };
          }
        },
        error: async (ctx) => ({ data: ctx.data })
      }
    });

    const result = await manager.run({ data: {} });

    expect(result.data.error).toBe('Something went wrong');
    expect(result.currentNode).toBe('error');
  });
});
```

### Testing Middleware

```typescript
import { MetricsMiddleware } from '@quarry-systems/drift-core';

describe('Middleware', () => {
  it('should collect metrics', async () => {
    const metrics = new MetricsMiddleware();

    const manager = new Manager(graph, {
      handlers: { /* ... */ },
      middleware: [metrics]
    });

    await manager.run({ data: {} });

    const collected = metrics.getMetrics();

    expect(collected.nodeExecutions).toBeGreaterThan(0);
    expect(collected.totalDuration).toBeGreaterThan(0);
    expect(collected.nodesVisited).toContain('start');
  });
});
```

---

## Test Organization

### Recommended Structure

```
tests/
├── unit/
│   ├── handlers/
│   │   ├── fetch.test.ts
│   │   ├── process.test.ts
│   │   └── validate.test.ts
│   └── guards/
│       └── conditions.test.ts
├── integration/
│   ├── workflows/
│   │   ├── data-pipeline.test.ts
│   │   └── approval-flow.test.ts
│   └── services/
│       └── external-api.test.ts
└── e2e/
    └── complete-flows.test.ts
```

### Test Helpers

```typescript
// test-utils.ts
import type { Ctx } from '@quarry-systems/drift-contracts';

export function createMockContext<T>(data: T): Ctx<T> {
  return {
    data,
    injected: {},
    services: {},
    node: {},
    artifacts: {},
    timestamp: Date.now(),
    propose: () => {},
    goto: undefined,
    error: undefined
  };
}

export function createMockServices() {
  return {
    db: {
      query: vi.fn(),
      insert: vi.fn(),
      update: vi.fn()
    },
    logger: {
      info: vi.fn(),
      error: vi.fn(),
      warn: vi.fn()
    },
    cache: {
      get: vi.fn(),
      set: vi.fn(),
      del: vi.fn()
    }
  };
}
```

---

## Best Practices

### 1. **Test Business Logic, Not Implementation**

```typescript
// ✅ Good - tests behavior
it('should approve high-value orders', async () => {
  const result = await manager.run({ data: { amount: 10000 } });
  expect(result.currentNode).toBe('approved');
});

// ❌ Avoid - tests implementation
it('should call approveOrder function', async () => {
  const spy = vi.spyOn(handlers, 'approveOrder');
  await manager.run({ data: { amount: 10000 } });
  expect(spy).toHaveBeenCalled();
});
```

### 2. **Use Descriptive Test Names**

```typescript
// ✅ Good
it('should retry failed API calls up to 3 times before giving up', async () => {
  // ...
});

// ❌ Avoid
it('test retry', async () => {
  // ...
});
```

### 3. **Test Edge Cases**

```typescript
describe('Edge Cases', () => {
  it('should handle empty input', async () => { /* ... */ });
  it('should handle null values', async () => { /* ... */ });
  it('should handle maximum retry count', async () => { /* ... */ });
  it('should handle concurrent executions', async () => { /* ... */ });
});
```

### 4. **Keep Tests Isolated**

```typescript
// ✅ Good - each test is independent
describe('Workflow', () => {
  it('test 1', async () => {
    const manager = new Manager(graph, { /* ... */ });
    await manager.run({ data: {} });
  });

  it('test 2', async () => {
    const manager = new Manager(graph, { /* ... */ });
    await manager.run({ data: {} });
  });
});

// ❌ Avoid - shared state
let sharedManager;
beforeAll(() => {
  sharedManager = new Manager(graph, { /* ... */ });
});
```

---

## Coverage Goals

Aim for:
- **90%+ handler coverage** - All logic paths tested
- **100% guard coverage** - All conditions tested
- **80%+ integration coverage** - Key workflows tested
- **Critical paths** - All happy paths and error paths covered

---

## Next Steps

- **[Common Patterns](./patterns.md)** - Patterns to test
- **[Architecture](./architecture.md)** - Understand what to test
- **[API Reference](../index.html)** - Testing utilities
