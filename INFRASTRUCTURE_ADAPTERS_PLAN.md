# MCG Infrastructure Adapters Implementation Plan

## Overview

This document outlines the implementation plan for MCG's infrastructure adapters. These are **runtime adapters** (not node packs) that provide core infrastructure capabilities: distributed execution, state persistence, and secrets management.

### Key Principles

1. **Infra adapters are runtime-injected, not nodes** - Invisible to graph authors
2. **Contracts stay minimal** - Only adapter interfaces, no engine orchestration types
3. **ctx remains serializable** - Infra accessed via `ExecutionServices`, not ctx
4. **Queue payloads are pointers** - `{ runId, nodeId }`, worker loads ctx from store

```typescript
// Engine setup (in core, not contracts)
const engine = createEngine({
  queue: bullmqAdapter({ connection }),
  store: postgresStore({ connectionString }),
  secrets: envSecretsAdapter(),
});

// Node handlers receive services, not infra in ctx
const myAction: Action = {
  id: 'enqueue-work',
  run: async (ctx, services) => {
    await services.queue.enqueue('heavy-work', {
      id: crypto.randomUUID(),
      name: 'process',
      payload: { runId: services.runId, nodeId: 'my-node' },
    });
    return ctx;
  },
};
```

---

## Priority Order

| Priority | Adapter | Location | Why |
|----------|---------|----------|-----|
| 1 | Queue | `pluggins/mcg-queue-bullmq` | Distributed execution, retries, workers |
| 2 | Run Store (SQLite) | `pluggins/mcg-store-sqlite` | Local dev, testing, single-node |
| 2b | Run Store (Postgres) | `pluggins/mcg-store-postgres` | Production, multi-node |
| 3 | Secrets | `pluggins/mcg-secrets` | Production hygiene, no keys in code |
| 4 | S3 Storage | `pluggins/mcg-storage-s3` | Artifacts, trace storage |
| 5 | Notifications | `pluggins/mcg-notify` | Slack, email alerts |

---

## Architecture Boundaries

### What goes in `mcg-contracts` (free, stable)
- `QueueAdapter` interface
- `RunStoreAdapter` interface  
- `SecretsAdapter` interface
- Job/Run/Event type definitions

### What goes in `mcg-core` (paid, evolves)
- `EngineOptions` / `InfrastructureAdapters`
- `ExecutionServices` injection
- `engine.enqueueRun()` / `engine.startWorker()`
- Replay/resume logic (uses store, not implemented by store)

### What goes in pluggins/ (free implementations)
- `pluggins/mcg-queue-bullmq` - BullMQ implementation
- `pluggins/mcg-store-sqlite` - Drizzle/SQLite implementation (dev/test)
- `pluggins/mcg-store-postgres` - Drizzle/Postgres implementation (production)
- `pluggins/mcg-secrets` - env + literal implementation
- `pluggins/mcg-secrets-ssm` - AWS SSM implementation

---

## 1. Queue Adapter

### Purpose
Enable distributed graph execution across multiple workers with built-in retry, backoff, and job tracking.

### Contract Interface (`@quarry-systems/mcg-contracts`)

```typescript
// packages/mcg-contracts/src/queue.ts

/**
 * Job status in the queue
 */
export type JobStatus = 
  | 'waiting'
  | 'active'
  | 'completed'
  | 'failed'
  | 'delayed';

/**
 * Job definition for queue
 */
export interface QueueJob<TPayload = unknown> {
  id: string;
  name: string;
  payload: TPayload;
  priority?: number;
  delay?: number;
  attempts?: number;
  backoff?: {
    type: 'fixed' | 'exponential';
    delay: number;
  };
  timeout?: number;
  removeOnComplete?: boolean | number;
  removeOnFail?: boolean | number;
}

/**
 * Job result from queue
 */
export interface QueueJobResult<TPayload = unknown, TResult = unknown> {
  id: string;
  name: string;
  payload: TPayload;
  status: JobStatus;
  result?: TResult;
  error?: {
    message: string;
    stack?: string;
  };
  attemptsMade: number;
  processedOn?: number;
  finishedOn?: number;
}

/**
 * Worker processor function
 */
export type JobProcessor<TPayload = unknown, TResult = unknown> = (
  job: QueueJobResult<TPayload, unknown>
) => Promise<TResult>;

/**
 * Worker options
 */
export interface WorkerOptions {
  concurrency?: number;
  limiter?: { max: number; duration: number };
}

/**
 * Queue adapter interface (contract)
 * 
 * Single interface with optional capabilities.
 * Not all queue implementations support all features.
 */
export interface QueueAdapter {
  name: string;
  
  // === Required capabilities ===
  
  /**
   * Add a job to the queue
   */
  enqueue<TPayload>(
    queueName: string,
    job: QueueJob<TPayload>
  ): Promise<string>; // returns job ID
  
  /**
   * Get job status and result
   */
  getJob<TPayload, TResult>(
    queueName: string,
    jobId: string
  ): Promise<QueueJobResult<TPayload, TResult> | null>;
  
  /**
   * Cancel a job
   */
  cancelJob(queueName: string, jobId: string): Promise<boolean>;
  
  // === Optional capabilities ===
  
  /**
   * Wait for job completion (with timeout)
   * Not all queue implementations support this.
   */
  waitForJob?<TPayload, TResult>(
    queueName: string,
    jobId: string,
    timeoutMs?: number
  ): Promise<QueueJobResult<TPayload, TResult>>;
  
  /**
   * Start processing jobs from a queue (worker mode)
   * Not all queue implementations support in-process workers.
   */
  process?<TPayload, TResult>(
    queueName: string,
    processor: JobProcessor<TPayload, TResult>,
    options?: WorkerOptions
  ): void;
  
  /**
   * Pause a queue (optional)
   */
  pauseQueue?(queueName: string): Promise<void>;
  
  /**
   * Resume a queue (optional)
   */
  resumeQueue?(queueName: string): Promise<void>;
  
  /**
   * Close connections and stop workers
   */
  close?(): Promise<void>;
}
```

### BullMQ Implementation (`pluggins/mcg-queue-bullmq`)

```typescript
// pluggins/mcg-queue-bullmq/src/index.ts

import { Queue, Worker, Job } from 'bullmq';
import type { QueueAdapter, QueueJob, QueueJobResult, JobProcessor, WorkerOptions } from '@quarry-systems/mcg-contracts';

export interface BullMQConfig {
  connection: {
    host: string;
    port: number;
    password?: string;
  };
  defaultJobOptions?: {
    attempts?: number;
    backoff?: { type: 'fixed' | 'exponential'; delay: number };
    removeOnComplete?: boolean | number;
    removeOnFail?: boolean | number;
  };
}

export function createBullMQAdapter(config: BullMQConfig): QueueAdapter {
  const queues = new Map<string, Queue>();
  const workers = new Map<string, Worker>();
  
  function getOrCreateQueue(name: string): Queue {
    if (!queues.has(name)) {
      queues.set(name, new Queue(name, { connection: config.connection }));
    }
    return queues.get(name)!;
  }
  
  return {
    name: 'bullmq',
    
    async enqueue(queueName, job) {
      const queue = getOrCreateQueue(queueName);
      const bullJob = await queue.add(job.name, job.payload, {
        jobId: job.id,
        priority: job.priority,
        delay: job.delay,
        attempts: job.attempts ?? config.defaultJobOptions?.attempts,
        backoff: job.backoff ?? config.defaultJobOptions?.backoff,
        timeout: job.timeout,
        removeOnComplete: job.removeOnComplete ?? config.defaultJobOptions?.removeOnComplete,
        removeOnFail: job.removeOnFail ?? config.defaultJobOptions?.removeOnFail,
      });
      return bullJob.id!;
    },
    
    async getJob(queueName, jobId) {
      const queue = getOrCreateQueue(queueName);
      const job = await queue.getJob(jobId);
      if (!job) return null;
      return await mapBullJobToResult(job); // Note: async now
    },
    
    async waitForJob(queueName, jobId, timeoutMs = 30000) {
      const queue = getOrCreateQueue(queueName);
      const job = await queue.getJob(jobId);
      if (!job) throw new Error(`Job ${jobId} not found`);
      
      const result = await job.waitUntilFinished(queue.events, timeoutMs);
      return { ...(await mapBullJobToResult(job)), result };
    },
    
    async cancelJob(queueName, jobId) {
      const queue = getOrCreateQueue(queueName);
      const job = await queue.getJob(jobId);
      if (!job) return false;
      await job.remove();
      return true;
    },
    
    async pauseQueue(queueName) {
      const queue = getOrCreateQueue(queueName);
      await queue.pause();
    },
    
    async resumeQueue(queueName) {
      const queue = getOrCreateQueue(queueName);
      await queue.resume();
    },
    
    process(queueName, processor, options) {
      const worker = new Worker(
        queueName,
        async (job: Job) => {
          const jobResult = await mapBullJobToResult(job);
          return processor(jobResult);
        },
        {
          connection: config.connection,
          concurrency: options?.concurrency,
          limiter: options?.limiter,
        }
      );
      workers.set(queueName, worker);
    },
    
    async close() {
      await Promise.all([
        ...Array.from(queues.values()).map(q => q.close()),
        ...Array.from(workers.values()).map(w => w.close()),
      ]);
    },
  };
}

// FIXED: job.getState() is async in BullMQ
async function mapBullJobToResult<T, R>(job: Job<T, R>): Promise<QueueJobResult<T, R>> {
  const state = await job.getState(); // Async!
  return {
    id: job.id!,
    name: job.name,
    payload: job.data,
    status: mapBullState(state),
    result: job.returnvalue,
    error: job.failedReason ? { message: job.failedReason, stack: job.stacktrace?.join('\n') } : undefined,
    attemptsMade: job.attemptsMade,
    processedOn: job.processedOn,
    finishedOn: job.finishedOn,
  };
}

function mapBullState(state: string): JobStatus {
  const mapping: Record<string, JobStatus> = {
    waiting: 'waiting',
    active: 'active',
    completed: 'completed',
    failed: 'failed',
    delayed: 'delayed',
  };
  return mapping[state] ?? 'waiting';
}
```

### Graph Integration (in core, not contracts)

Queue payloads for graph runs are **pointers**, not full ctx:

```typescript
// packages/mcg-core/src/engine.ts (NOT in contracts)

/**
 * Graph run job payload - minimal, worker loads ctx from store
 */
interface GraphRunPayload {
  runId: string;
  graphId: string;
  nodeId?: string;      // Resume point
  attempt?: number;
}

// 1. Main process enqueues graph run
const runId = await engine.enqueueRun('my-graph', initialCtx, {
  priority: 1,
  timeout: 60000,
});
// Internally: store.createRun() then queue.enqueue({ runId, graphId })

// 2. Worker picks up and executes
engine.startWorker('graph-runs', { concurrency: 5 });
// Internally: queue.process() -> store.getLatestSnapshot(runId) -> execute

// 3. Nodes access infra via ExecutionServices, NOT ctx
const myAction: Action = {
  id: 'spawn-work',
  run: async (ctx, services) => {
    // services.queue, services.store, services.secrets available
    // ctx remains pure business state (serializable)
    await services.queue.enqueue('heavy-work', {
      id: crypto.randomUUID(),
      name: 'process-document',
      payload: { runId: services.runId, docId: ctx.data.docId },
});

// Wait or continue (async pattern)
const result = await ctx.queue.waitForJob('heavy-work', jobId);
```

---

## 2. Run Store (Persistence)

### Purpose
Enable deterministic replay, audit trails, and resuming runs after crashes.

### Contract Interface (`@quarry-systems/mcg-contracts`)

```typescript
// packages/mcg-contracts/src/store.ts

import type { Ctx } from './index';
// NOTE: No GraphDef import - store is independent of graph structure

/**
 * Run status
 */
export type RunStatus = 
  | 'pending'
  | 'running'
  | 'paused'
  | 'completed'
  | 'failed'
  | 'cancelled';

/**
 * Run metadata
 */
export interface RunMetadata {
  id: string;
  graphId: string;
  graphVersion?: string;
  status: RunStatus;
  currentNode?: string;
  eventSeq: number;           // Current event sequence (for atomic append)
  startedAt: number;
  updatedAt: number;
  completedAt?: number;
  error?: {
    message: string;
    code?: string;
    nodeId?: string;
  };
  tags?: Record<string, string>;
}

/**
 * Snapshot of run state at a point in time
 */
export interface RunSnapshot<TCtx extends Ctx = Ctx> {
  runId: string;
  version: number;
  nodeId: string;
  ctx: TCtx;
  timestamp: number;
}

/**
 * Run event (for replay)
 */
export interface RunEvent {
  runId: string;
  sequence: number;
  schemaVersion: number;      // For future event migration
  type: string;
  nodeId?: string;
  payload: unknown;
  timestamp: number;
}

/**
 * Run store adapter interface
 * 
 * NOTE: Replay/resume logic is implemented in core using this interface,
 * NOT as part of the store adapter contract.
 */
export interface RunStoreAdapter {
  name: string;
  
  // === Run lifecycle ===
  
  createRun(
    graphId: string,
    initialCtx: Ctx,
    options?: { tags?: Record<string, string>; graphVersion?: string }
  ): Promise<RunMetadata>;
  
  getRun(runId: string): Promise<RunMetadata | null>;
  
  updateRunStatus(
    runId: string,
    status: RunStatus,
    update?: { 
      currentNode?: string;
      error?: { message: string; code?: string; nodeId?: string };
    }
  ): Promise<void>;
  
  // === Events (append-only log) ===
  
  /**
   * Append event atomically.
   * Returns the assigned sequence number.
   * 
   * Implementation MUST be atomic under concurrency:
   * - Use DB-side increment (UPDATE ... RETURNING)
   * - Or unique constraint with retry
   */
  appendEvent(
    runId: string, 
    event: Omit<RunEvent, 'runId' | 'sequence'>,
  ): Promise<number>;
  
  getEvents(runId: string, fromSequence?: number): Promise<RunEvent[]>;
  
  // === Snapshots (checkpoints) ===
  
  /**
   * Save snapshot after node completion (safe point).
   */
  saveSnapshot(snapshot: Omit<RunSnapshot, 'timestamp'>): Promise<void>;
  
  getLatestSnapshot(runId: string): Promise<RunSnapshot | null>;
  
  getSnapshot(runId: string, version: number): Promise<RunSnapshot | null>;
  
  // === Queries ===
  
  listRuns(options?: {
    graphId?: string;
    status?: RunStatus | RunStatus[];
    tags?: Record<string, string>;
    limit?: number;
    offset?: number;
  }): Promise<RunMetadata[]>;
  
  // === Cleanup ===
  
  deleteRun(runId: string): Promise<void>;
  
  pruneOldRuns(olderThanMs: number): Promise<number>;
}

// NOTE: ReplayAdapter removed from contracts.
// Replay/resume is engine behavior using store, implemented in core.
```

### Postgres Implementation (`pluggins/mcg-store-postgres`)

```typescript
// pluggins/mcg-store-postgres/src/schema.ts (Drizzle)

import { pgTable, text, jsonb, timestamp, integer, index, unique } from 'drizzle-orm/pg-core';

export const runs = pgTable('mcg_runs', {
  id: text('id').primaryKey(),
  graphId: text('graph_id').notNull(),
  graphVersion: text('graph_version'),
  status: text('status').notNull(),
  currentNode: text('current_node'),
  eventSeq: integer('event_seq').notNull().default(0),  // For atomic event append
  initialCtx: jsonb('initial_ctx').notNull(),
  error: jsonb('error'),
  tags: jsonb('tags'),
  startedAt: timestamp('started_at').notNull(),
  updatedAt: timestamp('updated_at').notNull(),
  completedAt: timestamp('completed_at'),
}, (table) => ({
  graphIdIdx: index('mcg_runs_graph_id_idx').on(table.graphId),
  statusIdx: index('mcg_runs_status_idx').on(table.status),
}));

export const runEvents = pgTable('mcg_run_events', {
  id: text('id').primaryKey(),
  runId: text('run_id').notNull().references(() => runs.id, { onDelete: 'cascade' }),
  sequence: integer('sequence').notNull(),
  schemaVersion: integer('schema_version').notNull().default(1),
  type: text('type').notNull(),
  nodeId: text('node_id'),
  payload: jsonb('payload'),
  timestamp: timestamp('timestamp').notNull(),
}, (table) => ({
  runIdSeqIdx: index('mcg_run_events_run_seq_idx').on(table.runId, table.sequence),
  runIdSeqUnique: unique('mcg_run_events_run_seq_unique').on(table.runId, table.sequence),
}));

export const runSnapshots = pgTable('mcg_run_snapshots', {
  id: text('id').primaryKey(),
  runId: text('run_id').notNull().references(() => runs.id, { onDelete: 'cascade' }),
  version: integer('version').notNull(),
  nodeId: text('node_id').notNull(),
  ctx: jsonb('ctx').notNull(),
  timestamp: timestamp('timestamp').notNull(),
}, (table) => ({
  runIdVersionIdx: index('mcg_run_snapshots_run_version_idx').on(table.runId, table.version),
}));
```

```typescript
// pluggins/mcg-store-postgres/src/index.ts

import { drizzle } from 'drizzle-orm/node-postgres';
import { eq, and, inArray, lt, gte, desc, sql } from 'drizzle-orm';
import type { RunStoreAdapter, RunMetadata, RunEvent, RunSnapshot, RunStatus, Ctx } from '@quarry-systems/mcg-contracts';
import { runs, runEvents, runSnapshots } from './schema';

export interface PostgresStoreConfig {
  connectionString: string;
  // or
  db?: ReturnType<typeof drizzle>;
}

export function createPostgresStore(config: PostgresStoreConfig): RunStoreAdapter {
  const db = config.db ?? drizzle(config.connectionString);
  
  return {
    name: 'postgres',
    
    async createRun(graphId, initialCtx, options) {
      const id = crypto.randomUUID();
      const now = new Date();
      
      const [run] = await db.insert(runs).values({
        id,
        graphId,
        graphVersion: options?.graphVersion,
        status: 'pending',
        eventSeq: 0,
        initialCtx,
        tags: options?.tags,
        startedAt: now,
        updatedAt: now,
      }).returning();
      
      return mapRunToMetadata(run);
    },
    
    async getRun(runId) {
      const [run] = await db.select().from(runs).where(eq(runs.id, runId));
      return run ? mapRunToMetadata(run) : null;
    },
    
    async updateRunStatus(runId, status, update) {
      await db.update(runs)
        .set({ 
          status, 
          currentNode: update?.currentNode,
          error: update?.error,
          updatedAt: new Date(),
          completedAt: ['completed', 'failed', 'cancelled'].includes(status) ? new Date() : undefined,
        })
        .where(eq(runs.id, runId));
    },
    
    // ATOMIC event append using DB-side increment
    async appendEvent(runId, event) {
      // Atomically increment eventSeq and get the new value
      const [updated] = await db.update(runs)
        .set({ 
          eventSeq: sql`${runs.eventSeq} + 1`,
          updatedAt: new Date(),
        })
        .where(eq(runs.id, runId))
        .returning({ eventSeq: runs.eventSeq });
      
      if (!updated) throw new Error(`Run ${runId} not found`);
      
      const sequence = updated.eventSeq;
      
      await db.insert(runEvents).values({
        id: crypto.randomUUID(),
        runId,
        sequence,
        schemaVersion: event.schemaVersion,
        type: event.type,
        nodeId: event.nodeId,
        payload: event.payload,
        timestamp: new Date(event.timestamp),
      });
      
      return sequence;
    },
    
    async getEvents(runId, fromSequence = 0) {
      const events = await db.select()
        .from(runEvents)
        .where(and(
          eq(runEvents.runId, runId),
          gte(runEvents.sequence, fromSequence)
        ))
        .orderBy(runEvents.sequence);
      
      return events.map(mapEventToRunEvent);
    },
    
    async saveSnapshot(snapshot) {
      await db.insert(runSnapshots).values({
        id: crypto.randomUUID(),
        runId: snapshot.runId,
        version: snapshot.version,
        nodeId: snapshot.nodeId,
        ctx: snapshot.ctx,
        timestamp: new Date(),
      });
    },
    
    async getLatestSnapshot(runId) {
      const [snapshot] = await db.select()
        .from(runSnapshots)
        .where(eq(runSnapshots.runId, runId))
        .orderBy(desc(runSnapshots.version))
        .limit(1);
      
      return snapshot ? mapSnapshotToRunSnapshot(snapshot) : null;
    },
    
    async getSnapshot(runId, version) {
      const [snapshot] = await db.select()
        .from(runSnapshots)
        .where(and(
          eq(runSnapshots.runId, runId),
          eq(runSnapshots.version, version)
        ));
      
      return snapshot ? mapSnapshotToRunSnapshot(snapshot) : null;
    },
    
    async listRuns(options) {
      let query = db.select().from(runs);
      
      const conditions = [];
      if (options?.graphId) conditions.push(eq(runs.graphId, options.graphId));
      if (options?.status) {
        const statuses = Array.isArray(options.status) ? options.status : [options.status];
        conditions.push(inArray(runs.status, statuses));
      }
      
      if (conditions.length > 0) {
        query = query.where(and(...conditions));
      }
      
      if (options?.limit) query = query.limit(options.limit);
      if (options?.offset) query = query.offset(options.offset);
      
      const results = await query.orderBy(desc(runs.startedAt));
      return results.map(mapRunToMetadata);
    },
    
    async deleteRun(runId) {
      await db.delete(runs).where(eq(runs.id, runId));
    },
    
    async pruneOldRuns(olderThanMs) {
      const cutoff = new Date(Date.now() - olderThanMs);
      const result = await db.delete(runs)
        .where(and(
          inArray(runs.status, ['completed', 'failed', 'cancelled']),
          lt(runs.completedAt, cutoff)
        ));
      return result.rowCount ?? 0;
    },
  };
}
```

---

## 3. Secrets Adapter

### Purpose
Resolve secrets from various sources without hardcoding in code or context.

### Contract Interface (`@quarry-systems/mcg-contracts`)

```typescript
// packages/mcg-contracts/src/secrets.ts

/**
 * Secret reference format:
 * - env:VARIABLE_NAME
 * - ssm:/path/to/secret
 * - vault:secret/path#key
 * - literal:value (for testing only)
 */
export type SecretRef = string;

/**
 * Secrets adapter interface
 */
export interface SecretsAdapter {
  name: string;
  
  /**
   * Resolve a secret reference to its value
   */
  resolve(ref: SecretRef): Promise<string | undefined>;
  
  /**
   * Resolve multiple secrets at once (for efficiency)
   */
  resolveMany(refs: SecretRef[]): Promise<Map<SecretRef, string | undefined>>;
  
  /**
   * Check if adapter can handle a reference type
   */
  canResolve(ref: SecretRef): boolean;
}

/**
 * Composite secrets adapter (chains multiple adapters)
 */
export interface CompositeSecretsAdapter extends SecretsAdapter {
  /**
   * Add an adapter to the chain
   */
  use(adapter: SecretsAdapter): this;
}
```

### Implementation (`pluggins/mcg-secrets`)

```typescript
// pluggins/mcg-secrets/src/index.ts

import type { SecretsAdapter, CompositeSecretsAdapter, SecretRef } from '@quarry-systems/mcg-contracts';

/**
 * Environment variable secrets adapter
 */
export function envSecretsAdapter(): SecretsAdapter {
  return {
    name: 'env',
    
    canResolve(ref) {
      return ref.startsWith('env:');
    },
    
    async resolve(ref) {
      if (!this.canResolve(ref)) return undefined;
      const varName = ref.slice(4); // Remove 'env:'
      return process.env[varName];
    },
    
    async resolveMany(refs) {
      const results = new Map<SecretRef, string | undefined>();
      for (const ref of refs) {
        results.set(ref, await this.resolve(ref));
      }
      return results;
    },
  };
}

/**
 * AWS SSM Parameter Store secrets adapter
 */
export function ssmSecretsAdapter(config?: { region?: string }): SecretsAdapter {
  // Lazy load AWS SDK
  let ssmClient: any = null;
  
  async function getClient() {
    if (!ssmClient) {
      const { SSMClient, GetParameterCommand, GetParametersCommand } = await import('@aws-sdk/client-ssm');
      ssmClient = new SSMClient({ region: config?.region });
    }
    return ssmClient;
  }
  
  return {
    name: 'ssm',
    
    canResolve(ref) {
      return ref.startsWith('ssm:');
    },
    
    async resolve(ref) {
      if (!this.canResolve(ref)) return undefined;
      const path = ref.slice(4); // Remove 'ssm:'
      
      const client = await getClient();
      const { GetParameterCommand } = await import('@aws-sdk/client-ssm');
      
      try {
        const response = await client.send(new GetParameterCommand({
          Name: path,
          WithDecryption: true,
        }));
        return response.Parameter?.Value;
      } catch (err: any) {
        if (err.name === 'ParameterNotFound') return undefined;
        throw err;
      }
    },
    
    async resolveMany(refs) {
      const ssmRefs = refs.filter(r => this.canResolve(r));
      const results = new Map<SecretRef, string | undefined>();
      
      if (ssmRefs.length === 0) return results;
      
      const client = await getClient();
      const { GetParametersCommand } = await import('@aws-sdk/client-ssm');
      
      const paths = ssmRefs.map(r => r.slice(4));
      const response = await client.send(new GetParametersCommand({
        Names: paths,
        WithDecryption: true,
      }));
      
      for (const param of response.Parameters ?? []) {
        const ref = `ssm:${param.Name}`;
        results.set(ref, param.Value);
      }
      
      // Mark not found as undefined
      for (const ref of ssmRefs) {
        if (!results.has(ref)) results.set(ref, undefined);
      }
      
      return results;
    },
  };
}

/**
 * Literal secrets adapter (for testing)
 */
export function literalSecretsAdapter(): SecretsAdapter {
  return {
    name: 'literal',
    
    canResolve(ref) {
      return ref.startsWith('literal:');
    },
    
    async resolve(ref) {
      if (!this.canResolve(ref)) return undefined;
      return ref.slice(8); // Remove 'literal:'
    },
    
    async resolveMany(refs) {
      const results = new Map<SecretRef, string | undefined>();
      for (const ref of refs) {
        results.set(ref, await this.resolve(ref));
      }
      return results;
    },
  };
}

/**
 * Create a composite adapter that chains multiple adapters
 */
export function createSecretsAdapter(): CompositeSecretsAdapter {
  const adapters: SecretsAdapter[] = [];
  
  return {
    name: 'composite',
    
    use(adapter) {
      adapters.push(adapter);
      return this;
    },
    
    canResolve(ref) {
      return adapters.some(a => a.canResolve(ref));
    },
    
    async resolve(ref) {
      for (const adapter of adapters) {
        if (adapter.canResolve(ref)) {
          return adapter.resolve(ref);
        }
      }
      return undefined;
    },
    
    async resolveMany(refs) {
      const results = new Map<SecretRef, string | undefined>();
      const remaining = [...refs];
      
      for (const adapter of adapters) {
        const canHandle = remaining.filter(r => adapter.canResolve(r));
        if (canHandle.length > 0) {
          const adapterResults = await adapter.resolveMany(canHandle);
          for (const [ref, value] of adapterResults) {
            results.set(ref, value);
            const idx = remaining.indexOf(ref);
            if (idx >= 0) remaining.splice(idx, 1);
          }
        }
      }
      
      return results;
    },
  };
}

// Default export: env + ssm
export function defaultSecretsAdapter(): CompositeSecretsAdapter {
  return createSecretsAdapter()
    .use(envSecretsAdapter())
    .use(ssmSecretsAdapter())
    .use(literalSecretsAdapter());
}
```

---

## 4. Engine Integration (in core, NOT contracts)

> **IMPORTANT:** `EngineOptions`, `InfrastructureAdapters`, and `ExecutionServices` 
> belong in **core** (`@quarry-systems/managed-cyclic-graph`), NOT in contracts.
> Contracts only define the adapter interfaces.

### Core Types (`@quarry-systems/managed-cyclic-graph`)

```typescript
// src/engine/types.ts (in core, NOT contracts)

import type { QueueAdapter } from '@quarry-systems/mcg-contracts';
import type { RunStoreAdapter } from '@quarry-systems/mcg-contracts';
import type { SecretsAdapter } from '@quarry-systems/mcg-contracts';
import type { Ctx, GraphDef, GraphRuntimeOptions } from '@quarry-systems/mcg-contracts';

/**
 * Infrastructure adapters for the engine
 */
export interface InfrastructureAdapters {
  /** Queue adapter for distributed execution */
  queue?: QueueAdapter;
  
  /** Run store for persistence and replay */
  store?: RunStoreAdapter;
  
  /** Secrets adapter for resolving secret references */
  secrets?: SecretsAdapter;
}

/**
 * Engine options (extends graph runtime options)
 */
export interface EngineOptions<TCtx extends Ctx = Ctx> extends GraphRuntimeOptions<TCtx> {
  /** Infrastructure adapters */
  infra?: InfrastructureAdapters;
  
  /** Snapshot after every N node completions (0 = disable) */
  snapshotEvery?: number;
  
  /** Enable event logging to store */
  logEvents?: boolean;
}

/**
 * Execution services injected into node handlers.
 * 
 * IMPORTANT: This is NOT part of ctx (ctx stays serializable).
 * Handlers receive (ctx, services) instead of just (ctx).
 */
export interface ExecutionServices {
  /** Current run ID */
  runId: string;
  
  /** Current graph ID */
  graphId: string;
  
  /** Queue adapter (if configured) */
  queue?: QueueAdapter;
  
  /** Store adapter (if configured) */
  store?: RunStoreAdapter;
  
  /** Secrets adapter (if configured) */
  secrets?: SecretsAdapter;
  
  /** Resolve a secret reference */
  resolveSecret(ref: string): Promise<string | undefined>;
  
  /** Resolve a secret, throw if not found */
  requireSecret(ref: string): Promise<string>;
}
```

### Updated Action Interface

```typescript
// In core - Action signature changes to receive services

import type { Ctx, MaybePromise } from '@quarry-systems/mcg-contracts';
import type { ExecutionServices } from './types';

/**
 * Action with execution services
 */
export interface Action<TCtx extends Ctx = Ctx> {
  id: string;
  description?: string;
  priority?: number;
  timeoutMs?: number;
  
  // NEW: receives services as second argument
  run(ctx: TCtx, services: ExecutionServices): MaybePromise<TCtx>;
  
  onError?(err: unknown, ctx: TCtx, services: ExecutionServices): MaybePromise<TCtx>;
}
```

### Engine Usage

```typescript
import { createEngine } from '@quarry-systems/managed-cyclic-graph';
import { createBullMQAdapter } from '@quarry-systems/mcg-queue-bullmq';
import { createPostgresStore } from '@quarry-systems/mcg-store-postgres';
import { defaultSecretsAdapter } from '@quarry-systems/mcg-secrets';

// Create engine with infrastructure
const engine = createEngine({
  infra: {
    queue: createBullMQAdapter({
      connection: { host: 'localhost', port: 6379 },
    }),
    store: createPostgresStore({
      connectionString: process.env.DATABASE_URL!,
    }),
    secrets: defaultSecretsAdapter(),
  },
  snapshotEvery: 10, // Snapshot after every 10 node completions
  logEvents: true,
});

// Run a graph (persisted)
const runId = await engine.enqueueRun('my-graph', initialCtx, {
  priority: 1,
  timeout: 60000,
});

// Resume a failed run
const ctx = await engine.resume(runId);

// Start as a worker (distributed)
engine.startWorker('graph-runs', { concurrency: 5 });
```

### Node Using Services

```typescript
const fetchDataAction: Action = {
  id: 'fetch-data',
  run: async (ctx, services) => {
    // Resolve API key from secrets (not hardcoded in ctx)
    const apiKey = await services.requireSecret('env:API_KEY');
    
    // Enqueue heavy work to queue
    const jobId = await services.queue?.enqueue('heavy-work', {
      id: crypto.randomUUID(),
      name: 'process',
      payload: { runId: services.runId, docId: ctx.data.docId },
    });
    
    // ctx remains pure business state
    return propose(ctx, {
      op: 'set',
      path: 'data.pendingJobId',
      value: jobId,
      ts: Date.now(),
      by: 'fetch-data',
    });
  },
};
```

---

## 5. Implementation Timeline

### Phase 1: Contracts (Week 1)
- [ ] Add `queue.ts` to mcg-contracts (adapter interface only)
- [ ] Add `store.ts` to mcg-contracts (adapter interface only)
- [ ] Add `secrets.ts` to mcg-contracts (adapter interface only)
- [ ] Export from index
- [ ] **DO NOT** add EngineOptions/InfrastructureAdapters to contracts

### Phase 2: Secrets Adapter (Week 1)
- [ ] Create `pluggins/mcg-secrets`
- [ ] Implement env adapter
- [ ] Implement SSM adapter (with TTL cache)
- [ ] Implement composite adapter
- [ ] Add `resolveRequired()` helper
- [ ] Tests

### Phase 3: Run Store (Week 2)
- [ ] Create `pluggins/mcg-store-postgres`
- [ ] Drizzle schema + migrations (with `event_seq` column)
- [ ] Implement RunStoreAdapter with **atomic** `appendEvent`
- [ ] Tests with testcontainers

### Phase 4: Queue Adapter (Week 2-3)
- [ ] Create `pluggins/mcg-queue-bullmq`
- [ ] Implement QueueAdapter (single interface, optional capabilities)
- [ ] Fix async `job.getState()` mapping
- [ ] Tests with Redis testcontainer

### Phase 5: Engine Integration (Week 3)
- [ ] Add `EngineOptions` / `InfrastructureAdapters` to **core** (not contracts)
- [ ] Add `ExecutionServices` interface
- [ ] Update Action signature: `run(ctx, services)`
- [ ] Implement `engine.enqueueRun()` / `engine.startWorker()`
- [ ] Implement `engine.resume()` using store
- [ ] Integrate store (auto-snapshot after node completion)
- [ ] Integrate queue (payload = `{ runId, nodeId }`, not full ctx)
- [ ] Integrate secrets (via services.resolveSecret)
- [ ] Integration tests

### Phase 6: Documentation (Week 4)
- [ ] Update README with infrastructure setup
- [ ] Add examples for each adapter
- [ ] Add deployment guide

---

## 6. Resolved Questions

1. **Snapshot granularity**: After node completion (safe points), not mid-node.

2. **Event schema versioning**: `schemaVersion` field in RunEvent, migrate at read time.

3. **Queue job payload**: `{ runId, nodeId }` pointer, worker loads ctx from store.

4. **Multi-tenant isolation**: Tags for filtering + `tenantId` in tags and queue payload.

5. **Replay semantics**: Best effort (exact replay requires deterministic random seeds, deferred).

6. **EngineOptions location**: In **core**, not contracts. Contracts only have adapter interfaces.

7. **ctx vs services**: Infra accessed via `ExecutionServices`, ctx stays serializable.

---

## 7. Future Adapters (Tier 2+)

After core infrastructure:

- **S3 Storage** (`@quarry-systems/mcg-storage-s3`) - Artifacts, large traces
- **Notifications** (`@quarry-systems/mcg-notify`) - Slack, email, webhooks
- **Postgres Query** (`@quarry-systems/mcg-db-postgres`) - SQL nodes (business logic)
- **Vector Store** (`@quarry-systems/mcg-vector-pgvector`) - RAG support
- **Anthropic/Bedrock** (`@quarry-systems/mcg-anthropic`) - LLM diversity
