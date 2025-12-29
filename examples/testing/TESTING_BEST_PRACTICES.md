# Testing Best Practices for MCG Workflows

Comprehensive guide to testing patterns, anti-patterns, and best practices.

---

## Table of Contents

1. [Testing Philosophy](#testing-philosophy)
2. [Mock Service Patterns](#mock-service-patterns)
3. [Recording & Replay Patterns](#recording--replay-patterns)
4. [Common Anti-Patterns](#common-anti-patterns)
5. [Performance Testing](#performance-testing)
6. [Debugging Failed Tests](#debugging-failed-tests)

---

## Testing Philosophy

### The Testing Pyramid

```
     /\
    /E2\     End-to-End (Record/Replay) - 10%
   /____\    
  /      \   Integration (Multiple Mocks) - 30%
 /________\  
/   Unit   \ Unit (Single Mock) - 60%
\__________/
```

**Guidelines:**
- **60% Unit Tests** - Fast, isolated, test single nodes/functions
- **30% Integration Tests** - Test service interactions
- **10% E2E Tests** - Record/replay full workflows

### Test Characteristics

**Good Tests Are:**
- ✅ **Fast** - Run in milliseconds
- ✅ **Isolated** - No dependencies between tests
- ✅ **Deterministic** - Same input = same output
- ✅ **Readable** - Clear intent and assertions
- ✅ **Maintainable** - Easy to update when code changes

---

## Mock Service Patterns

### Pattern 1: Arrange-Act-Assert

```typescript
describe('User Workflow', () => {
  it('should fetch and cache user data', async () => {
    // ARRANGE - Setup mocks and data
    const http = mockHttp()
      .getReturns('/api/user/123', {
        id: 123,
        name: 'Alice'
      });

    const store = mockStore();

    const manager = createManager(graph, {
      services: {
        http: http.build(),
        store: store.build()
      }
    });

    // ACT - Execute the workflow
    const result = await manager.start({ userId: 123 });

    // ASSERT - Verify behavior
    expect(http.wasGetCalledWith('/api/user/123')).toBe(true);
    expect(store.wasSetCalledWith('user:123')).toBe(true);
    expect(result.data.user.name).toBe('Alice');
  });
});
```

### Pattern 2: Builder Pattern for Complex Mocks

```typescript
// ✅ Good - Fluent builder makes intent clear
const http = mockHttp()
  .getReturns('/api/users', { users: [] })
  .getReturns('/api/posts', { posts: [] })
  .postReturns('/api/users', { id: 1 }, 201)
  .withDelay(50);

// ❌ Bad - Manual setup is verbose
const http = mockHttp();
http.setBehavior('get', { returns: { users: [] } });
http.setBehavior('post', { returns: { id: 1 } });
```

### Pattern 3: Test Fixtures

```typescript
// fixtures/users.ts
export const testUsers = {
  alice: { id: 123, name: 'Alice', email: 'alice@example.com' },
  bob: { id: 456, name: 'Bob', email: 'bob@example.com' }
};

export const testVectorResults = [
  { id: 'doc-1', document: 'TypeScript guide', score: 0.95 },
  { id: 'doc-2', document: 'JavaScript basics', score: 0.87 }
];

// In tests
import { testUsers, testVectorResults } from './fixtures/users';

const http = mockHttp()
  .getReturns('/api/user/123', testUsers.alice);

const vectors = mockVectors()
  .queryReturns([0.1, 0.2], testVectorResults);
```

### Pattern 4: Custom Mock Builders

```typescript
// test-helpers/mocks.ts
export function createAuthenticatedHttp(apiKey: string) {
  return mockHttp()
    .getReturns('/api/auth/verify', { valid: true })
    .withDelay(10);
}

export function createPopulatedStore(data: Record<string, unknown>) {
  return mockStore(data)
    .withDelay(5);
}

// In tests
const http = createAuthenticatedHttp('test-key');
const store = createPopulatedStore({
  'user:123': testUsers.alice,
  'config:theme': 'dark'
});
```

### Pattern 5: Parameterized Tests

```typescript
describe.each([
  { userId: 123, expected: 'Alice' },
  { userId: 456, expected: 'Bob' },
  { userId: 789, expected: 'Charlie' }
])('User Fetch Tests', ({ userId, expected }) => {
  it(`should fetch user ${userId}`, async () => {
    const http = mockHttp()
      .getReturns(`/api/user/${userId}`, {
        id: userId,
        name: expected
      });

    const result = await manager.start({ userId });
    expect(result.data.user.name).toBe(expected);
  });
});
```

---

## Recording & Replay Patterns

### Pattern 1: Record Once, Replay Many

```typescript
// Step 1: Record real execution (run once)
describe('Record Baseline', () => {
  it.skip('should record baseline execution', async () => {
    const recorder = createRecorder();

    const manager = createManager(graph, {
      services: recorder.wrapServices({
        secrets: realSecretsService,
        http: realHttpService,
        vectors: realVectorService
      })
    });

    await manager.start({ query: 'What is TypeScript?' });

    fs.writeFileSync(
      './recordings/baseline-typescript-query.json',
      recorder.toJSON()
    );
  });
});

// Step 2: Replay in tests (run always)
describe('Regression Tests', () => {
  it('should match baseline behavior', async () => {
    const recording = loadRecording(
      fs.readFileSync('./recordings/baseline-typescript-query.json', 'utf-8')
    );

    const replayer = createReplayer(recording);

    const manager = createManager(graph, {
      services: replayer.wrapServices({
        secrets: realSecretsService,
        http: realHttpService,
        vectors: realVectorService
      })
    });

    const result = await manager.start({ query: 'What is TypeScript?' });

    const validation = replayer.getValidation();
    expect(validation.valid).toBe(true);
    expect(result).toMatchSnapshot();
  });
});
```

### Pattern 2: Conditional Recording

```typescript
const shouldRecord = process.env.RECORD_TESTS === 'true';

describe('API Integration', () => {
  it('should handle user workflow', async () => {
    if (shouldRecord) {
      // Record mode
      const recorder = createRecorder();
      const manager = createManager(graph, {
        services: recorder.wrapServices({ /* real services */ })
      });

      await manager.start({ userId: 123 });
      fs.writeFileSync('./recordings/user-workflow.json', recorder.toJSON());
    } else {
      // Replay mode
      const recording = loadRecording(
        fs.readFileSync('./recordings/user-workflow.json', 'utf-8')
      );
      const replayer = createReplayer(recording);

      const manager = createManager(graph, {
        services: replayer.wrapServices({ /* real services */ })
      });

      const result = await manager.start({ userId: 123 });
      expect(replayer.getValidation().valid).toBe(true);
    }
  });
});
```

### Pattern 3: Partial Replay

```typescript
// Replay some services, mock others
const recording = loadRecording(recordingJson);
const replayer = createReplayer(recording, {
  services: ['http', 'vectors'] // Only replay these
});

const secrets = mockSecrets({ 'API_KEY': 'test-key' }); // Mock this

const manager = createManager(graph, {
  services: {
    ...replayer.wrapServices({
      http: realHttpService,
      vectors: realVectorService
    }),
    secrets: secrets.build() // Use mock instead of replay
  }
});
```

---

## Common Anti-Patterns

### ❌ Anti-Pattern 1: Shared Mocks Between Tests

```typescript
// ❌ BAD - Shared state causes test interference
describe('User Tests', () => {
  const http = mockHttp(); // Shared!

  it('test 1', async () => {
    http.getReturns('/api/user', { name: 'Alice' });
    // ...
  });

  it('test 2', async () => {
    // Still has behavior from test 1!
    // ...
  });
});

// ✅ GOOD - Fresh mocks for each test
describe('User Tests', () => {
  let http;

  beforeEach(() => {
    http = mockHttp(); // Fresh for each test
  });

  it('test 1', async () => {
    http.getReturns('/api/user', { name: 'Alice' });
    // ...
  });

  it('test 2', async () => {
    http.getReturns('/api/user', { name: 'Bob' });
    // ...
  });
});
```

### ❌ Anti-Pattern 2: Testing Implementation Details

```typescript
// ❌ BAD - Testing internal implementation
it('should call getUserById then cacheUser', async () => {
  expect(http.getCallsFor('get')[0].args[0]).toBe('/api/user/123');
  expect(store.getCallsFor('set')[0].args[0]).toBe('user:123');
});

// ✅ GOOD - Testing behavior and outcomes
it('should fetch and cache user data', async () => {
  const result = await manager.start({ userId: 123 });
  
  expect(result.data.user).toBeDefined();
  expect(http.wasGetCalledWith('/api/user/123')).toBe(true);
  expect(store.wasSetCalledWith('user:123')).toBe(true);
});
```

### ❌ Anti-Pattern 3: Overly Specific Assertions

```typescript
// ❌ BAD - Too specific, brittle
expect(http.getCallCount()).toBe(3);
expect(http.getCalls()[0].timestamp).toBe(1234567890);

// ✅ GOOD - Test what matters
expect(http.getCallCount()).toBeGreaterThan(0);
expect(http.wasGetCalledWith('/api/user/123')).toBe(true);
```

### ❌ Anti-Pattern 4: Not Testing Error Paths

```typescript
// ❌ BAD - Only testing happy path
it('should fetch user', async () => {
  const http = mockHttp()
    .getReturns('/api/user/123', { name: 'Alice' });
  // ...
});

// ✅ GOOD - Test error handling too
describe('User Fetch', () => {
  it('should fetch user successfully', async () => {
    const http = mockHttp()
      .getReturns('/api/user/123', { name: 'Alice' });
    // ...
  });

  it('should handle network errors', async () => {
    const http = mockHttp()
      .getThrows('/api/user/123', new Error('Network timeout'));
    
    await expect(manager.start({ userId: 123 }))
      .rejects.toThrow('Network timeout');
  });

  it('should handle 404 errors', async () => {
    const http = mockHttp()
      .getReturns('/api/user/999', null);
    
    const result = await manager.start({ userId: 999 });
    expect(result.error).toBeDefined();
  });
});
```

### ❌ Anti-Pattern 5: Unrealistic Test Data

```typescript
// ❌ BAD - Unrealistic data
const vectors = mockVectors()
  .queryReturns([1, 2, 3], [
    { id: '1', document: 'a', score: 1.0 }
  ]);

// ✅ GOOD - Realistic data
const vectors = mockVectors()
  .queryReturns(
    generateEmbedding('What is TypeScript?'), // 1536 dimensions
    [
      {
        id: 'doc-ts-intro-001',
        document: 'TypeScript is a strongly typed programming language that builds on JavaScript.',
        score: 0.87,
        metadata: {
          source: 'typescript-handbook',
          section: 'introduction',
          lastUpdated: '2024-01-15'
        }
      }
    ]
  );
```

---

## Performance Testing

### Pattern 1: Latency Simulation

```typescript
it('should complete within SLA', async () => {
  const http = mockHttp()
    .getReturns('/api/data', { data: [] })
    .withDelay(100); // Simulate 100ms API latency

  const vectors = mockVectors()
    .queryReturns([0.1, 0.2], [])
    .withDelay(50); // Simulate 50ms vector search

  const start = Date.now();
  await manager.start({ query: 'test' });
  const duration = Date.now() - start;

  expect(duration).toBeLessThan(500); // SLA: 500ms
});
```

### Pattern 2: Load Testing

```typescript
it('should handle concurrent requests', async () => {
  const http = mockHttp()
    .getReturns('/api/data', { data: [] });

  const promises = Array.from({ length: 100 }, (_, i) =>
    manager.start({ id: i })
  );

  const results = await Promise.all(promises);

  expect(results).toHaveLength(100);
  expect(http.getCallCount()).toBe(100);
});
```

---

## Debugging Failed Tests

### Strategy 1: Inspect Call History

```typescript
it('debug failing test', async () => {
  const http = mockHttp();
  const store = mockStore();

  await manager.start({ userId: 123 });

  // Inspect what actually happened
  console.log('HTTP calls:', http.getCalls());
  console.log('Store calls:', store.getCalls());

  // Check specific calls
  const getCalls = http.getCallsFor('get');
  console.log('GET calls:', getCalls.map(c => c.args));
});
```

### Strategy 2: Replay Validation Errors

```typescript
it('debug replay mismatch', async () => {
  const replayer = createReplayer(recording, {
    validateSequence: true,
    validateArgs: true,
    throwOnMismatch: false // Don't throw, collect errors
  });

  await manager.start({ query: 'test' });

  const validation = replayer.getValidation();
  
  if (!validation.valid) {
    console.log('Validation errors:', validation.errors);
    console.log('Mismatches:', validation.mismatches);
    
    validation.mismatches?.forEach(mismatch => {
      console.log('Expected:', mismatch.expected);
      console.log('Actual:', mismatch.actual);
      console.log('Reason:', mismatch.reason);
    });
  }
});
```

### Strategy 3: Incremental Testing

```typescript
// Test each node individually first
describe('Node Tests', () => {
  it('should process node 1', async () => {
    const http = mockHttp();
    // Test just node 1
  });

  it('should process node 2', async () => {
    const vectors = mockVectors();
    // Test just node 2
  });
});

// Then test integration
describe('Integration Tests', () => {
  it('should process full workflow', async () => {
    // Test all nodes together
  });
});
```

---

## Summary

### Quick Reference

**DO:**
- ✅ Use fresh mocks for each test
- ✅ Test error paths, not just happy paths
- ✅ Use realistic test data
- ✅ Keep tests fast and isolated
- ✅ Record once, replay many times
- ✅ Use fixtures for complex data
- ✅ Test behavior, not implementation

**DON'T:**
- ❌ Share mocks between tests
- ❌ Test implementation details
- ❌ Use unrealistic data
- ❌ Skip error testing
- ❌ Make tests dependent on each other
- ❌ Over-specify assertions
- ❌ Ignore performance

### Testing Checklist

Before committing tests, verify:

- [ ] Tests are isolated (fresh mocks)
- [ ] Tests are deterministic (same result every time)
- [ ] Tests are fast (<100ms per test)
- [ ] Error paths are tested
- [ ] Assertions are meaningful
- [ ] Test data is realistic
- [ ] Tests are readable and maintainable

---

**Remember:** Good tests are an investment. They catch bugs early, document behavior, and enable confident refactoring.
