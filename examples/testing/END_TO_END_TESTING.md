# End-to-End Testing Guide

Complete guide for testing MCG workflows with mock services and recording/replay.

---

## Table of Contents

1. [Overview](#overview)
2. [Basic Workflow Testing](#basic-workflow-testing)
3. [RAG Workflow Testing](#rag-workflow-testing)
4. [Record and Replay Testing](#record-and-replay-testing)
5. [Integration Testing](#integration-testing)
6. [Best Practices](#best-practices)

---

## Overview

The drift-testing package provides comprehensive tools for testing MCG workflows:

- **Mock Services** - Test with fake services (secrets, HTTP, store, vectors)
- **Recording** - Capture real service calls during execution
- **Replay** - Deterministic testing with recorded data
- **Assertions** - Verify service calls and behavior

---

## Basic Workflow Testing

### Simple Linear Workflow

```typescript
import { describe, it, expect } from 'vitest';
import { mockSecrets, mockHttp } from '@quarry-systems/drift-testing';
import { createManager } from '@quarry-systems/drift-core';

describe('API Workflow', () => {
  it('should fetch user data with API key', async () => {
    // Setup mocks
    const secrets = mockSecrets({
      'API_KEY': 'test-key-123'
    });

    const http = mockHttp()
      .getReturns('/api/user/123', {
        id: 123,
        name: 'Test User',
        email: 'test@example.com'
      });

    // Create graph
    const graph = {
      nodes: {
        'fetch-user': {
          id: 'fetch-user',
          meta: { type: 'http-get' }
        }
      },
      edges: []
    };

    // Create manager with mocks
    const manager = createManager(graph, {
      services: {
        secrets: secrets.build(),
        http: http.build()
      }
    });

    // Execute
    const result = await manager.start({ userId: 123 });

    // Assert service calls
    expect(secrets.wasResolveCalledWith('API_KEY')).toBe(true);
    expect(http.wasGetCalledWith('/api/user/123')).toBe(true);
    expect(http.getGetCallCount()).toBe(1);

    // Assert result
    expect(result.data.user).toEqual({
      id: 123,
      name: 'Test User',
      email: 'test@example.com'
    });
  });

  it('should handle API errors gracefully', async () => {
    const secrets = mockSecrets({ 'API_KEY': 'test-key' });
    const http = mockHttp()
      .getThrows('/api/user/999', new Error('User not found'));

    const graph = { /* ... */ };
    const manager = createManager(graph, {
      services: {
        secrets: secrets.build(),
        http: http.build()
      }
    });

    await expect(manager.start({ userId: 999 })).rejects.toThrow('User not found');
  });
});
```

---

## RAG Workflow Testing

### Testing Vector Search and LLM Integration

```typescript
import { mockVectors, mockSecrets, mockHttp } from '@quarry-systems/drift-testing';

describe('RAG Workflow', () => {
  it('should retrieve relevant docs and generate response', async () => {
    // Setup vector database mock
    const vectors = mockVectors()
      .queryReturns([0.1, 0.2, 0.3], [
        {
          id: 'doc-1',
          document: 'TypeScript is a typed superset of JavaScript',
          score: 0.95,
          metadata: { source: 'docs' }
        },
        {
          id: 'doc-2',
          document: 'TypeScript adds static types to JavaScript',
          score: 0.87,
          metadata: { source: 'tutorial' }
        }
      ]);

    // Setup LLM API mock
    const secrets = mockSecrets({ 'OPENAI_API_KEY': 'sk-test-key' });
    const http = mockHttp()
      .postReturns('https://api.openai.com/v1/chat/completions', {
        choices: [{
          message: {
            role: 'assistant',
            content: 'TypeScript is a typed superset of JavaScript that adds static types.'
          }
        }]
      });

    // Create RAG graph
    const graph = {
      nodes: {
        'embed-query': { id: 'embed-query', meta: { type: 'embedding' } },
        'search-docs': { id: 'search-docs', meta: { type: 'vector-search' } },
        'generate': { id: 'generate', meta: { type: 'llm' } }
      },
      edges: [
        { from: 'embed-query', to: 'search-docs' },
        { from: 'search-docs', to: 'generate' }
      ]
    };

    const manager = createManager(graph, {
      services: {
        vectors: vectors.build(),
        secrets: secrets.build(),
        http: http.build()
      }
    });

    const result = await manager.start({
      query: 'What is TypeScript?'
    });

    // Assert vector search was called
    expect(vectors.getQueryCallCount()).toBe(1);
    expect(vectors.wasQueryCalledWith([0.1, 0.2, 0.3])).toBe(true);

    // Assert LLM was called with context
    expect(http.getPostCallCount()).toBe(1);
    const llmCalls = http.getCallsFor('post');
    expect(llmCalls[0].args[0]).toBe('https://api.openai.com/v1/chat/completions');

    // Assert final response
    expect(result.data.response).toContain('TypeScript');
  });

  it('should handle no relevant documents found', async () => {
    const vectors = mockVectors()
      .queryReturns([0.1, 0.2, 0.3], []); // No results

    const graph = { /* ... */ };
    const manager = createManager(graph, {
      services: { vectors: vectors.build() }
    });

    const result = await manager.start({ query: 'Obscure topic' });

    expect(vectors.getQueryCallCount()).toBe(1);
    expect(result.data.documents).toHaveLength(0);
  });
});
```

---

## Record and Replay Testing

### Recording Real Execution

```typescript
import { createRecorder } from '@quarry-systems/drift-testing';
import fs from 'fs';

describe('Record Real Execution', () => {
  it('should record service calls from real execution', async () => {
    const recorder = createRecorder({
      services: ['http', 'vectors'], // Only record these services
      excludeMethods: ['ping'],       // Exclude health checks
      maxCalls: 100                   // Limit recording size
    });

    // Use real services but wrap them for recording
    const manager = createManager(graph, {
      services: recorder.wrapServices({
        secrets: realSecretsService,
        http: realHttpService,
        vectors: realVectorService
      })
    });

    await manager.start({ query: 'test query' });

    // Save recording
    const recording = recorder.getRecording('run-123', 'graph-456');
    fs.writeFileSync('./recordings/test-run.json', JSON.stringify(recording, null, 2));

    // Verify recording
    expect(recorder.getCallCount()).toBeGreaterThan(0);
    expect(recording.metadata.services).toContain('http');
    expect(recording.calls.length).toBeGreaterThan(0);
  });
});
```

### Replaying Recorded Execution

```typescript
import { createReplayer, loadRecording } from '@quarry-systems/drift-testing';

describe('Replay Recorded Execution', () => {
  it('should replay from recording file', async () => {
    // Load recording
    const recordingJson = fs.readFileSync('./recordings/test-run.json', 'utf-8');
    const recording = loadRecording(recordingJson);

    // Create replayer
    const replayer = createReplayer(recording, {
      validateSequence: true,  // Ensure calls happen in same order
      validateArgs: true,      // Ensure arguments match
      throwOnMismatch: false   // Don't fail on minor differences
    });

    // Use real services but intercept with replayer
    const manager = createManager(graph, {
      services: replayer.wrapServices({
        secrets: realSecretsService,
        http: realHttpService,
        vectors: realVectorService
      })
    });

    // Execute - will use recorded responses
    const result = await manager.start({ query: 'test query' });

    // Validate replay
    const validation = replayer.getValidation();
    expect(validation.valid).toBe(true);
    expect(validation.callsReplayed).toBe(validation.callsExpected);
    expect(validation.errors).toHaveLength(0);

    // Verify result matches original
    expect(result.status).toBe('completed');
  });

  it('should detect mismatched calls during replay', async () => {
    const recording = loadRecording(recordingJson);
    const replayer = createReplayer(recording, {
      validateSequence: true,
      throwOnMismatch: true  // Fail on mismatches
    });

    const manager = createManager(graph, {
      services: replayer.wrapServices({ /* ... */ })
    });

    // Different input will cause mismatch
    await expect(
      manager.start({ query: 'different query' })
    ).rejects.toThrow('Arguments mismatch');
  });
});
```

---

## Integration Testing

### Testing Multiple Services Together

```typescript
describe('Multi-Service Integration', () => {
  it('should coordinate between store, vectors, and HTTP', async () => {
    // Setup cache
    const store = mockStore({
      'cache:query:123': {
        results: ['cached result'],
        timestamp: Date.now()
      }
    });

    // Setup vector search (won't be called due to cache)
    const vectors = mockVectors()
      .queryReturns([0.1, 0.2], [
        { id: '1', document: 'Fresh result', score: 0.9 }
      ]);

    // Setup HTTP for external API
    const http = mockHttp()
      .postReturns('/api/enrich', {
        enriched: true,
        data: { /* ... */ }
      });

    const graph = {
      nodes: {
        'check-cache': { id: 'check-cache', meta: { type: 'cache-lookup' } },
        'search-vectors': { id: 'search-vectors', meta: { type: 'vector-search' } },
        'enrich-data': { id: 'enrich-data', meta: { type: 'http-post' } }
      },
      edges: [
        { from: 'check-cache', to: 'search-vectors', condition: 'cache-miss' },
        { from: 'search-vectors', to: 'enrich-data' }
      ]
    };

    const manager = createManager(graph, {
      services: {
        store: store.build(),
        vectors: vectors.build(),
        http: http.build()
      }
    });

    const result = await manager.start({ queryId: 123 });

    // Assert cache was checked
    expect(store.wasGetCalledWith('cache:query:123')).toBe(true);

    // Assert vectors were NOT called (cache hit)
    expect(vectors.getQueryCallCount()).toBe(0);

    // Assert result came from cache
    expect(result.data.results).toEqual(['cached result']);
  });
});
```

---

## Best Practices

### 1. Test Isolation

```typescript
describe('Isolated Tests', () => {
  let secrets, http, vectors;

  beforeEach(() => {
    // Create fresh mocks for each test
    secrets = mockSecrets({ 'API_KEY': 'test-key' });
    http = mockHttp();
    vectors = mockVectors();
  });

  afterEach(() => {
    // Reset mocks (optional, beforeEach already creates new ones)
    secrets.reset();
    http.reset();
    vectors.reset();
  });

  it('test 1', async () => {
    // Test uses fresh mocks
  });

  it('test 2', async () => {
    // Test uses fresh mocks, no interference from test 1
  });
});
```

### 2. Realistic Test Data

```typescript
// ❌ Bad - unrealistic data
const vectors = mockVectors()
  .queryReturns([1, 2, 3], [
    { id: '1', document: 'test', score: 1.0 }
  ]);

// ✅ Good - realistic embeddings and scores
const vectors = mockVectors()
  .queryReturns(
    [0.123, -0.456, 0.789, /* ... 1536 dimensions */],
    [
      {
        id: 'doc-abc123',
        document: 'Complete sentence with actual content about TypeScript',
        score: 0.87,
        metadata: { source: 'documentation', page: 42 }
      }
    ]
  );
```

### 3. Test Error Paths

```typescript
describe('Error Handling', () => {
  it('should retry on transient HTTP errors', async () => {
    const http = mockHttp()
      .getThrows('/api/data', new Error('Timeout'))  // First call fails
      .getReturns('/api/data', { data: 'success' }); // Second call succeeds

    // Test retry logic...
  });

  it('should fallback when vector search fails', async () => {
    const vectors = mockVectors()
      .queryThrows(new Error('Database unavailable'));

    const store = mockStore({
      'fallback:data': { /* fallback data */ }
    });

    // Test fallback logic...
  });
});
```

### 4. Performance Testing

```typescript
describe('Performance', () => {
  it('should complete within time budget', async () => {
    const vectors = mockVectors()
      .queryReturns([0.1, 0.2], [/* results */])
      .withDelay(50); // Simulate 50ms latency

    const http = mockHttp()
      .postReturns('/api/llm', { /* response */ })
      .withDelay(200); // Simulate 200ms LLM call

    const start = Date.now();
    await manager.start({ query: 'test' });
    const duration = Date.now() - start;

    expect(duration).toBeLessThan(500); // Should complete in <500ms
  });
});
```

### 5. Snapshot Testing with Recordings

```typescript
describe('Regression Testing', () => {
  it('should match baseline recording', async () => {
    const baseline = loadRecording('./recordings/baseline-v1.json');
    const replayer = createReplayer(baseline);

    const result = await manager.start({ /* same input */ });

    // Result should match baseline
    expect(result).toMatchSnapshot();

    // Calls should match baseline
    const validation = replayer.getValidation();
    expect(validation.valid).toBe(true);
  });
});
```

---

## Summary

**Key Takeaways:**

1. **Use mocks for unit tests** - Fast, isolated, deterministic
2. **Use recording for integration tests** - Capture real behavior once
3. **Use replay for regression tests** - Ensure consistency over time
4. **Test error paths** - Don't just test the happy path
5. **Keep tests isolated** - Fresh mocks for each test
6. **Use realistic data** - Makes tests more valuable

**Testing Pyramid:**

```
        /\
       /  \      E2E Tests (Record/Replay)
      /____\     
     /      \    Integration Tests (Multiple Mocks)
    /________\   
   /          \  Unit Tests (Single Mock)
  /____________\ 
```

Start with unit tests using mocks, add integration tests with multiple services, and use record/replay for end-to-end validation.
