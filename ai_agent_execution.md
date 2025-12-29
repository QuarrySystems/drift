# MCG Execution System - AI Agent Reference

**Focus:** Deep dive into Manager, Traverser, and execution lifecycle

---

## 🎬 Execution Architecture

### Two-Layer Design

MCG separates orchestration from execution:

```
┌─────────────────────────────────────┐
│         Manager                     │
│  (Orchestration & Lifecycle)        │
│  - Start/Resume/Abort runs          │
│  - Snapshot persistence             │
│  - Event emission                   │
│  - Multi-run management             │
└──────────────┬──────────────────────┘
               │
               ▼
┌─────────────────────────────────────┐
│         Traverser                   │
│  (Pure Execution Engine)            │
│  - Step-by-step execution           │
│  - Edge selection                   │
│  - Action execution                 │
│  - Patch commitment                 │
└─────────────────────────────────────┘
```

---

## 🎯 Manager API

### Constructor

```typescript
class Manager<TCtx extends Ctx = Ctx> {
  constructor(
    graph: GraphDef<TCtx>,
    options?: ManagerOptions
  );
}

interface ManagerOptions {
  maxSteps?: number;           // Max traversals (default: 1000)
  maxPath?: number;            // Max path length (default: 100)
  actionRetries?: number;      // Action retry attempts (default: 2)
  actionRetryDelayMs?: number; // Delay between retries (default: 100)
  snapshotEvery?: number;      // Snapshot frequency (default: 10)
  nodeTimeoutMs?: number;      // Node timeout (default: 30000)
  env?: Env;                   // Custom environment (time, ID gen)
  store?: SnapshotStore<TCtx>; // Persistence store
}
```

### Core Methods

#### start()

Start a new graph execution.

```typescript
async start(options: StartOptions): Promise<UUID>

interface StartOptions {
  initialContext?: {
    global?: unknown;
    injected?: unknown;
    data?: Record<string, unknown>;
  };
  startNode?: string;  // Override graph's default start
}
```

**Example:**

```typescript
const manager = new Manager(graph);

const runId = await manager.start({
  initialContext: {
    global: { apiUrl: 'https://api.example.com' },
    injected: { userId: 'user-123', requestId: 'req-456' },
    data: { input: 'test data' }
  },
  startNode: 'customStart'  // Optional override
});

console.log('Run started:', runId);
```

#### resume()

Resume a paused or failed execution.

```typescript
async resume(runId: UUID, options?: ResumeOptions): Promise<void>

interface ResumeOptions {
  updateContext?: Partial<Ctx>;
  fromNode?: string;
}
```

**Example:**

```typescript
// Resume from where it left off
await manager.resume(runId);

// Resume with updated context
await manager.resume(runId, {
  updateContext: {
    data: { retryCount: 0 }
  }
});

// Resume from specific node
await manager.resume(runId, {
  fromNode: 'retryNode'
});
```

#### abort()

Abort a running execution.

```typescript
async abort(runId: UUID): Promise<void>
```

**Example:**

```typescript
await manager.abort(runId);
console.log('Run aborted');
```

#### getSnapshot()

Get the current or final snapshot of a run.

```typescript
async getSnapshot(runId: UUID): Promise<RunSnapshot<TCtx> | null>

interface RunSnapshot<TCtx extends Ctx = Ctx> {
  runId: UUID;
  seq: number;              // Snapshot sequence number
  status: RunStatus;        // 'running' | 'completed' | 'failed' | 'aborted'
  step: number;             // Current step number
  nodeId: string | null;    // Current node ID
  ctx: TCtx;                // Full context
  error?: {
    message: string;
    code?: string;
    nodeId?: string;
  };
  ts: number;               // Timestamp
}
```

**Example:**

```typescript
const snapshot = await manager.getSnapshot(runId);

if (snapshot) {
  console.log('Status:', snapshot.status);
  console.log('Current node:', snapshot.nodeId);
  console.log('Step:', snapshot.step);
  console.log('Data:', snapshot.ctx.data);
  
  if (snapshot.error) {
    console.error('Error:', snapshot.error.message);
  }
}
```

#### getHistory()

Get all snapshots for a run (full execution history).

```typescript
async getHistory(runId: UUID): Promise<RunSnapshot<TCtx>[]>
```

**Example:**

```typescript
const history = await manager.getHistory(runId);

console.log(`Total snapshots: ${history.length}`);

history.forEach((snapshot, i) => {
  console.log(`Snapshot ${i}: step=${snapshot.step}, node=${snapshot.nodeId}`);
});
```

#### getRunState()

Get the current internal state of a run.

```typescript
getRunState(runId: UUID): RunState | undefined

interface RunState {
  status: RunStatus;
  step: number;
  nodeId: string | null;
  error?: Error;
}
```

**Example:**

```typescript
const state = manager.getRunState(runId);

if (state) {
  console.log('Status:', state.status);
  console.log('Current step:', state.step);
}
```

#### getActiveRuns()

Get all currently active run IDs.

```typescript
getActiveRuns(): UUID[]
```

**Example:**

```typescript
const activeRuns = manager.getActiveRuns();
console.log(`Active runs: ${activeRuns.length}`);

for (const runId of activeRuns) {
  const state = manager.getRunState(runId);
  console.log(`${runId}: ${state?.status} at step ${state?.step}`);
}
```

---

## 🔄 Execution Lifecycle

### 1. **Initialization**

```typescript
const manager = new Manager(graph, {
  maxSteps: 1000,
  snapshotEvery: 10
});
```

### 2. **Start Run**

```typescript
const runId = await manager.start({
  initialContext: { data: { input: 'test' } }
});
```

**Internal flow:**
1. Generate unique run ID
2. Initialize context with defaults
3. Merge initialContext
4. Create initial snapshot
5. Emit `RunStart` event
6. Begin traversal

### 3. **Step Execution Loop**

For each step:

1. **Select Next Node**
   - Traverser evaluates outgoing edges
   - Guards are checked
   - Highest priority passing edge is selected

2. **Execute Node**
   - Run `onEnter` actions (if any)
   - Run `execute` actions
   - Handle plugin node handlers (if type matches)
   - Apply retries on failure

3. **Commit Patches**
   - Apply patches from journal to context
   - Increment version
   - Clear journal

4. **Update Metrics**
   - Increment traversal count
   - Track node visits
   - Record errors

5. **Check Limits**
   - Verify max steps not exceeded
   - Check for infinite loops
   - Validate convergence

6. **Snapshot (if needed)**
   - Every N steps (configurable)
   - On error
   - On completion

7. **Emit Events**
   - `StepStart`
   - `StepEnd`
   - Node-specific events

### 4. **Completion**

**Success:**
```typescript
// Reached endpoint node
status = 'completed'
emit RunComplete event
save final snapshot
```

**Failure:**
```typescript
// Unhandled error
status = 'failed'
emit RunError event
save error snapshot
```

**Abort:**
```typescript
// User aborted
status = 'aborted'
emit RunAborted event
save abort snapshot
```

---

## 🧩 Traverser (Internal)

The Traverser is the pure execution engine. You typically don't interact with it directly, but understanding it helps debug issues.

### Key Responsibilities

1. **Edge Selection**
   - Evaluate guards on outgoing edges
   - Apply priority ordering
   - Select next node

2. **Action Execution**
   - Run actions with timeout
   - Handle retries
   - Catch and propagate errors

3. **Patch Commitment**
   - Apply patches to context
   - Maintain immutability
   - Track versions

### Edge Selection Algorithm

```typescript
// Pseudo-code
function selectNextEdge(currentNode, ctx, edges) {
  // Get outgoing edges from current node
  const outgoing = edges.filter(e => e.source === currentNode);
  
  // Sort by priority (lower = higher priority)
  outgoing.sort((a, b) => (a.priority || 999) - (b.priority || 999));
  
  // Find first edge where all guards pass
  for (const edge of outgoing) {
    const guardsPass = await evaluateGuards(edge.guards, ctx);
    
    if (guardsPass) {
      return edge;
    }
  }
  
  // No edge found
  return null;
}
```

### Action Execution with Retries

```typescript
// Pseudo-code
async function executeAction(action, ctx, retries) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await action.run(ctx);
    } catch (error) {
      if (attempt === retries) {
        throw error;  // Final attempt failed
      }
      
      await delay(retryDelayMs);
    }
  }
}
```

---

## 💾 Snapshot Stores

### Built-in Stores

#### InMemorySnapshotStore

Default store - keeps snapshots in memory.

```typescript
import { InMemorySnapshotStore } from '@quarry-systems/managed-cyclic-graph';

const store = new InMemorySnapshotStore<Ctx>();

const manager = new Manager(graph, { store });
```

**Pros:**
- ✅ Fast
- ✅ No external dependencies

**Cons:**
- ❌ Lost on process restart
- ❌ Not suitable for production

#### NullSnapshotStore

No-op store - doesn't persist anything.

```typescript
import { NullSnapshotStore } from '@quarry-systems/managed-cyclic-graph';

const store = new NullSnapshotStore<Ctx>();

const manager = new Manager(graph, { store });
```

**Use case:** Testing or when persistence isn't needed

### Custom Store Implementation

```typescript
import { SnapshotStore, RunSnapshot } from '@quarry-systems/managed-cyclic-graph';

class RedisSnapshotStore<TCtx extends Ctx> implements SnapshotStore<TCtx> {
  constructor(private redis: RedisClient) {}
  
  async save(snapshot: RunSnapshot<TCtx>): Promise<void> {
    const key = `snapshot:${snapshot.runId}:${snapshot.seq}`;
    await this.redis.set(key, JSON.stringify(snapshot));
  }
  
  async get(runId: string): Promise<RunSnapshot<TCtx> | null> {
    // Get latest snapshot for run
    const keys = await this.redis.keys(`snapshot:${runId}:*`);
    if (keys.length === 0) return null;
    
    const latestKey = keys.sort().reverse()[0];
    const data = await this.redis.get(latestKey);
    
    return data ? JSON.parse(data) : null;
  }
  
  async getHistory(runId: string): Promise<RunSnapshot<TCtx>[]> {
    const keys = await this.redis.keys(`snapshot:${runId}:*`);
    const snapshots = await Promise.all(
      keys.map(async key => {
        const data = await this.redis.get(key);
        return data ? JSON.parse(data) : null;
      })
    );
    
    return snapshots.filter(s => s !== null).sort((a, b) => a.seq - b.seq);
  }
  
  async delete(runId: string): Promise<void> {
    const keys = await this.redis.keys(`snapshot:${runId}:*`);
    if (keys.length > 0) {
      await this.redis.del(...keys);
    }
  }
}

// Usage
const store = new RedisSnapshotStore(redisClient);
const manager = new Manager(graph, { store });
```

---

## 📊 Monitoring & Observability

### Event Listeners

```typescript
// Listen to graph events
graph.__graphBus?.on('RunStart', (event, ctx) => {
  console.log('Run started:', event.runId);
});

graph.__graphBus?.on('StepStart', (event, ctx) => {
  console.log('Step started:', event.step, 'at node', event.nodeId);
});

graph.__graphBus?.on('StepEnd', (event, ctx) => {
  console.log('Step completed:', event.step);
});

graph.__graphBus?.on('RunComplete', (event, ctx) => {
  console.log('Run completed:', event.runId);
  console.log('Final data:', ctx.data);
});

graph.__graphBus?.on('RunError', (event, ctx) => {
  console.error('Run failed:', event.error);
});
```

### Metrics Collection

```typescript
const snapshot = await manager.getSnapshot(runId);

if (snapshot) {
  const metrics = snapshot.ctx.metrics;
  
  console.log('Execution metrics:');
  console.log('- Total traversals:', metrics?.traversals);
  console.log('- Total errors:', metrics?.errors);
  console.log('- Node visits:', metrics?.byNode);
  
  // Find most visited node
  const visits = Object.entries(metrics?.byNode || {});
  const mostVisited = visits.sort((a, b) => b[1] - a[1])[0];
  console.log('- Most visited:', mostVisited?.[0], `(${mostVisited?.[1]} times)`);
}
```

### Performance Tracking

```typescript
const startTime = Date.now();

const runId = await manager.start({
  initialContext: { data: { input: 'test' } }
});

const snapshot = await manager.getSnapshot(runId);
const endTime = Date.now();

console.log('Execution time:', endTime - startTime, 'ms');
console.log('Steps executed:', snapshot?.step);
console.log('Avg time per step:', (endTime - startTime) / (snapshot?.step || 1), 'ms');
```

---

## 🔧 Advanced Configuration

### Custom Environment

```typescript
import { Env } from '@quarry-systems/managed-cyclic-graph';

const deterministicEnv: Env = {
  now: () => new Date('2024-01-01T00:00:00Z'),
  uid: () => `test-${Date.now()}`
};

const manager = new Manager(graph, {
  env: deterministicEnv
});
```

**Use cases:**
- Deterministic testing
- Replay scenarios
- Time-travel debugging

### Execution Limits

```typescript
const manager = new Manager(graph, {
  maxSteps: 500,           // Stop after 500 steps
  maxPath: 50,             // Max path length
  nodeTimeoutMs: 10000,    // 10s timeout per node
  actionRetries: 3,        // Retry actions 3 times
  actionRetryDelayMs: 500  // 500ms between retries
});
```

### Snapshot Frequency

```typescript
const manager = new Manager(graph, {
  snapshotEvery: 1  // Snapshot after every step (expensive!)
});

// Or less frequent
const manager = new Manager(graph, {
  snapshotEvery: 50  // Snapshot every 50 steps
});
```

---

## 🚨 Error Handling

### Catching Execution Errors

```typescript
try {
  const runId = await manager.start({
    initialContext: { data: { input: 'test' } }
  });
  
  const snapshot = await manager.getSnapshot(runId);
  
  if (snapshot?.status === 'failed') {
    console.error('Execution failed:', snapshot.error?.message);
    console.error('Failed at node:', snapshot.error?.nodeId);
  }
} catch (error) {
  console.error('Manager error:', error);
}
```

### Node-Level Error Handling

```typescript
.node('riskyNode', {
  execute: [{
    id: 'risky-action',
    run: async (ctx) => {
      try {
        const result = await riskyOperation();
        return propose(ctx, {
          op: 'set',
          path: 'data.result',
          value: result,
          ts: Date.now(),
          by: 'risky-action'
        });
      } catch (error) {
        return propose(ctx, {
          op: 'set',
          path: 'data.error',
          value: { message: error.message, code: error.code },
          ts: Date.now(),
          by: 'risky-action'
        });
      }
    },
    onError: async (err, ctx) => {
      console.error('Action failed:', err);
      // Return updated context or re-throw
      return ctx;
    }
  }],
  policy: {
    retries: 3,
    retryDelayMs: 1000,
    timeoutMs: 5000
  }
})
```

### Timeout Handling

```typescript
const manager = new Manager(graph, {
  nodeTimeoutMs: 5000  // 5 second timeout
});

// Node-specific timeout
.node('slowNode', {
  policy: {
    timeoutMs: 30000  // 30 second timeout for this node
  }
})
```

---

## 🧪 Testing Execution

### Unit Test Manager

```typescript
import { describe, it, expect } from 'vitest';
import { ManagedCyclicGraph, Manager } from '@quarry-systems/managed-cyclic-graph';

describe('Manager execution', () => {
  it('should execute simple graph', async () => {
    const graph = new ManagedCyclicGraph('test')
      .node('start', {
        execute: [{
          id: 'init',
          run: async (ctx) => propose(ctx, {
            op: 'set',
            path: 'data.initialized',
            value: true,
            ts: Date.now(),
            by: 'init'
          })
        }]
      })
      .node('end', { isEndpoint: true })
      .edge('start', 'end')
      .start('start')
      .build();
    
    const manager = new Manager(graph);
    const runId = await manager.start({
      initialContext: { data: {} }
    });
    
    const snapshot = await manager.getSnapshot(runId);
    
    expect(snapshot?.status).toBe('completed');
    expect(snapshot?.ctx.data.initialized).toBe(true);
  });
});
```

### Integration Test with Mocks

```typescript
const mockServices = {
  api: {
    call: vi.fn().mockResolvedValue({ result: 'success' })
  }
};

const servicesPlugin = {
  name: 'test-services',
  services: mockServices
};

const graph = new ManagedCyclicGraph('test')
  .use(servicesPlugin as any)
  .node('callAPI', {
    execute: [{
      id: 'call',
      run: async (ctx) => {
        const services = (ctx as any).services;
        const result = await services.api.call();
        return propose(ctx, {
          op: 'set',
          path: 'data.result',
          value: result,
          ts: Date.now(),
          by: 'call'
        });
      }
    }]
  })
  .node('end', { isEndpoint: true })
  .edge('callAPI', 'end')
  .start('callAPI')
  .build();

const manager = new Manager(graph);
const runId = await manager.start({ initialContext: { data: {} } });

expect(mockServices.api.call).toHaveBeenCalled();
```

---

## 📚 Related Documentation

- **Main Guide**: `./ai_agent.md`
- **Context Management**: `./ai_agent_context.md`
- **Plugin System**: `./ai_agent_plugins.md`
- **Patterns**: `./ai_agent_patterns.md` (coming)

---

**Last Updated:** 2025-12-22  
**For:** AI Agents implementing MCG execution
