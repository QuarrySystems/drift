# Manager Module

A modular, production-ready system for executing managed cyclic graphs with persistence, event emission, and lifecycle management.

## Architecture

The manager module is split into focused, single-responsibility components:

```
manager/
├── types.ts           # Type definitions and interfaces
├── utils.ts           # Pure utility functions
├── snapshot-store.ts  # Persistence implementations
├── traverser.ts       # Pure execution engine
├── manager.ts         # Orchestration and lifecycle
├── index.ts           # Public exports
└── README.md          # This file
```

### Design Principles

1. **Single Responsibility**: Each file has one clear purpose
2. **Separation of Concerns**: Execution (Traverser) is separate from orchestration (Manager)
3. **DRY**: Common patterns extracted into utilities
4. **Dependency Injection**: Environment and storage are injectable
5. **Type Safety**: Comprehensive TypeScript types
6. **Testability**: Pure functions and injectable dependencies

## Components

### Manager (`manager.ts`)

High-level orchestrator for graph execution.

**Responsibilities:**
- Run lifecycle (start, resume, abort)
- Snapshot persistence
- Event emission
- Step coordination
- Error handling

**Example:**
```typescript
const manager = new Manager(graph, {
  maxSteps: 1000,
  snapshotEvery: 10,
  nodeTimeoutMs: 30000
});

const runId = await manager.start({
  initialContext: { data: { userId: '123' } }
});
```

### Traverser (`traverser.ts`)

Pure execution engine for individual graph steps.

**Responsibilities:**
- Action execution with retries
- Guard evaluation
- Rule application
- Edge selection
- Node event emission

**Example:**
```typescript
const traverser = new Traverser(graph);

const result = await traverser.step('nodeId', ctx, {
  idempotencyKey: 'run:1:step:5',
  maxPath: 100,
  actionRetries: 2,
  actionRetryDelayMs: 100
});
```

### SnapshotStore (`snapshot-store.ts`)

Persistence layer for run snapshots.

**Implementations:**
- `InMemorySnapshotStore` - For development/testing
- `NullSnapshotStore` - No persistence
- `CompositeSnapshotStore` - Write to multiple stores
- `BaseSnapshotStore` - Base class for custom implementations

**Example:**
```typescript
class RedisSnapshotStore extends BaseSnapshotStore<Ctx> {
  async saveCurrent(snap: RunSnapshot<Ctx>) {
    await redis.set(`run:${snap.runId}`, JSON.stringify(snap));
  }
  
  async load(runId: UUID) {
    const data = await redis.get(`run:${runId}`);
    return data ? JSON.parse(data) : null;
  }
  
  async history(runId: UUID, limit = 50) {
    // Implementation
  }
}
```

### Types (`types.ts`)

Comprehensive type definitions.

**Key Types:**
- `RunSnapshot<TCtx>` - Point-in-time run state
- `SnapshotStore<TCtx>` - Storage interface
- `ManagerOptions` - Configuration options
- `StepResult<TCtx>` - Step execution result
- `Env` - Environment interface for testing

### Utils (`utils.ts`)

Pure utility functions.

**Functions:**
- `stableSortByPriority()` - Sort by priority maintaining order
- `pushUniqBounded()` - Add to array with max length
- `withTimeout()` - Race promise against timeout
- `toPlain()` - Deep clone via JSON
- `getNestedValue()` / `setNestedValue()` - Path-based access

## Usage Examples

### Basic Usage

```typescript
import { Manager, InMemorySnapshotStore } from './manager';

const manager = new Manager(graph, {
  maxSteps: 1000,
  maxPath: 100,
  actionRetries: 2,
  actionRetryDelayMs: 100,
  snapshotEvery: 10,
  nodeTimeoutMs: 30000,
  store: new InMemorySnapshotStore()
});

// Start a new run
const runId = await manager.start({
  startNode: 'welcome',
  initialContext: {
    data: { userId: '123', sessionId: 'abc' }
  }
});

// Check status
const state = manager.getRunState(runId);
console.log(state?.status); // 'running' | 'completed' | 'failed' | 'aborted'

// Get snapshot
const snapshot = await manager.getSnapshot(runId);
console.log(snapshot?.nodeId, snapshot?.step);
```

### Resume from Snapshot

```typescript
// Resume a paused run
await manager.resume({
  runId: 'existing-run-id',
  contextOverrides: {
    data: { retryCount: 0 }
  }
});
```

### Abort Execution

```typescript
// Gracefully abort a running execution
await manager.abort(runId);

const snapshot = await manager.getSnapshot(runId);
console.log(snapshot?.status); // 'aborted'
console.log(snapshot?.reason); // 'Aborted by user'
```

### Custom Snapshot Store

```typescript
import { BaseSnapshotStore, RunSnapshot, UUID } from './manager';

class DatabaseSnapshotStore extends BaseSnapshotStore<Ctx> {
  constructor(private db: Database) {
    super();
  }

  async saveCurrent(snap: RunSnapshot<Ctx>) {
    this.validateSnapshot(snap);
    await this.db.upsert('snapshots', {
      runId: snap.runId,
      data: snap
    });
  }

  async load(runId: UUID) {
    const row = await this.db.findOne('snapshots', { runId });
    return row?.data ?? null;
  }

  async history(runId: UUID, limit = 50) {
    const rows = await this.db.find('snapshot_history', { runId })
      .orderBy('seq', 'desc')
      .limit(limit);
    return rows.map(r => r.data);
  }

  async appendHistory(snap: RunSnapshot<Ctx>) {
    await this.db.insert('snapshot_history', {
      runId: snap.runId,
      seq: snap.seq,
      data: snap
    });
  }
}

const manager = new Manager(graph, {
  store: new DatabaseSnapshotStore(db)
});
```

### Event Handling

```typescript
// Attach event buses to graph
graph.__graphBus = {
  emit(type, event, ctx) {
    console.log(`[Graph] ${type}:`, event);
  }
};

graph.__nodeBus = {
  emit(type, event, ctx) {
    console.log(`[Node] ${type}:`, event);
  }
};

// Events emitted:
// - RunStart, RunResume, RunAbort, RunComplete, RunFailed
// - StepStart, StepEnd, Stuck
// - NodeEnter, NodeExecute, NodeExit, NodeTimeout
```

### Testing with Custom Environment

```typescript
import { Manager, Env } from './manager';

// Deterministic environment for testing
const testEnv: Env = {
  now: () => 1234567890000, // Fixed timestamp
  uid: () => 'test-run-id'   // Fixed ID
};

const manager = new Manager(graph, { env: testEnv });

const runId = await manager.start();
console.log(runId); // 'test-run-id'
```

### Monitoring Active Runs

```typescript
// Get all active runs
const activeRuns = manager.getActiveRuns();

for (const runId of activeRuns) {
  const state = manager.getRunState(runId);
  const snapshot = await manager.getSnapshot(runId);
  
  console.log({
    runId,
    status: state?.status,
    currentNode: state?.currentNode,
    step: state?.step,
    lastUpdate: snapshot?.ts
  });
}
```

### Snapshot History Analysis

```typescript
// Get execution history
const history = await manager.getHistory(runId, 100);

// Analyze execution path
const path = history.map(snap => snap.nodeId);
console.log('Execution path:', path);

// Calculate average step duration
const durations = history
  .slice(1)
  .map((snap, i) => snap.ts - history[i].ts);
const avgDuration = durations.reduce((a, b) => a + b, 0) / durations.length;
console.log('Average step duration:', avgDuration, 'ms');
```

## Configuration Options

### ManagerOptions

```typescript
interface ManagerOptions {
  maxSteps?: number;           // Max steps before stopping (default: 1000)
  maxPath?: number;            // Max path history length (default: 100)
  actionRetries?: number;      // Action retry count (default: 2)
  actionRetryDelayMs?: number; // Retry delay (default: 100)
  snapshotEvery?: number;      // Snapshot frequency (default: 10)
  nodeTimeoutMs?: number;      // Per-node timeout (default: 30000)
  env?: Env;                   // Environment (default: defaultEnv)
  store?: SnapshotStore<any>;  // Storage (default: InMemorySnapshotStore)
}
```

## Best Practices

1. **Use persistent storage in production**: `InMemorySnapshotStore` is for development only
2. **Set appropriate timeouts**: Prevent hanging on long-running actions
3. **Monitor active runs**: Track execution health and performance
4. **Implement custom stores**: Integrate with your persistence layer
5. **Use event buses**: Monitor execution in real-time
6. **Test with custom env**: Ensure deterministic test execution
7. **Handle errors gracefully**: Implement proper error recovery
8. **Set reasonable limits**: Prevent infinite loops with `maxSteps`

## Migration from Original

The refactored manager maintains full compatibility with the original `manager.ai.ts`:

**Before:**
```typescript
import { Manager } from './working-version/manager.ai';
```

**After:**
```typescript
import { Manager } from './manager';
```

All functionality is preserved with improved:
- Modularity
- Type safety
- Testability
- Maintainability
- Documentation

## Performance Considerations

- **Snapshot frequency**: Higher `snapshotEvery` = better performance, less recovery granularity
- **Action retries**: More retries = more resilient, slower on failures
- **Path tracking**: Lower `maxPath` = less memory, less history
- **Timeouts**: Balance between allowing work to complete and detecting hangs

## Error Handling

The manager handles errors at multiple levels:

1. **Action errors**: Caught and retried per action configuration
2. **Step errors**: Caught and saved to snapshot with stack trace
3. **Timeout errors**: Emitted as `NodeTimeout` events
4. **Stuck detection**: Emitted as `Stuck` events with failed guards/rules

All errors result in appropriate status updates and event emission.
