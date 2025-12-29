/**
 * MCG SQLite Run Store Adapter
 * 
 * SQLite-based run store using Drizzle ORM.
 * Ideal for local development, testing, and single-node deployments.
 * 
 * @packageDocumentation
 */

import Database from 'better-sqlite3';
import { drizzle, BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { eq, and, inArray, lt, gte, desc, sql } from 'drizzle-orm';
import type {
  RunStoreAdapter,
  RunMetadata,
  RunEvent,
  RunSnapshot,
  RunStatus,
  Ctx,
} from '@quarry-systems/drift-contracts';
import { runs, runEvents, runSnapshots, RunRow, RunEventRow, RunSnapshotRow } from './schema';

// ============================================================================
// Configuration
// ============================================================================

/**
 * SQLite store configuration
 */
export interface SQLiteStoreConfig {
  /** Path to SQLite database file (use ':memory:' for in-memory) */
  filename: string;
  
  /** Enable WAL mode for better concurrency (default: true) */
  walMode?: boolean;
}

// ============================================================================
// Mappers
// ============================================================================

function mapRunToMetadata(row: RunRow): RunMetadata {
  return {
    id: row.id,
    graphId: row.graphId,
    graphVersion: row.graphVersion ?? undefined,
    status: row.status as RunStatus,
    currentNode: row.currentNode ?? undefined,
    eventSeq: row.eventSeq,
    startedAt: row.startedAt,
    updatedAt: row.updatedAt,
    completedAt: row.completedAt ?? undefined,
    error: row.error ? JSON.parse(row.error) : undefined,
    tags: row.tags ? JSON.parse(row.tags) : undefined,
  };
}

function mapEventToRunEvent(row: RunEventRow): RunEvent {
  return {
    runId: row.runId,
    sequence: row.sequence,
    schemaVersion: row.schemaVersion,
    type: row.type,
    nodeId: row.nodeId ?? undefined,
    payload: row.payload ? JSON.parse(row.payload) : undefined,
    timestamp: row.timestamp,
  };
}

function mapSnapshotToRunSnapshot(row: RunSnapshotRow): RunSnapshot {
  return {
    runId: row.runId,
    version: row.version,
    nodeId: row.nodeId,
    ctx: JSON.parse(row.ctx),
    timestamp: row.timestamp,
    status: 'running' as RunStatus, // TODO: Join with runs table to get actual status
  };
}

// ============================================================================
// Schema Creation
// ============================================================================

const CREATE_TABLES_SQL = `
  CREATE TABLE IF NOT EXISTS mcg_runs (
    id TEXT PRIMARY KEY,
    graph_id TEXT NOT NULL,
    graph_version TEXT,
    status TEXT NOT NULL,
    current_node TEXT,
    event_seq INTEGER NOT NULL DEFAULT 0,
    initial_ctx TEXT NOT NULL,
    error TEXT,
    tags TEXT,
    started_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    completed_at INTEGER
  );
  
  CREATE INDEX IF NOT EXISTS mcg_runs_graph_id_idx ON mcg_runs(graph_id);
  CREATE INDEX IF NOT EXISTS mcg_runs_status_idx ON mcg_runs(status);
  
  CREATE TABLE IF NOT EXISTS mcg_run_events (
    id TEXT PRIMARY KEY,
    run_id TEXT NOT NULL REFERENCES mcg_runs(id) ON DELETE CASCADE,
    sequence INTEGER NOT NULL,
    schema_version INTEGER NOT NULL DEFAULT 1,
    type TEXT NOT NULL,
    node_id TEXT,
    payload TEXT,
    timestamp INTEGER NOT NULL
  );
  
  CREATE INDEX IF NOT EXISTS mcg_run_events_run_seq_idx ON mcg_run_events(run_id, sequence);
  CREATE UNIQUE INDEX IF NOT EXISTS mcg_run_events_run_seq_unique ON mcg_run_events(run_id, sequence);
  
  CREATE TABLE IF NOT EXISTS mcg_run_snapshots (
    id TEXT PRIMARY KEY,
    run_id TEXT NOT NULL REFERENCES mcg_runs(id) ON DELETE CASCADE,
    version INTEGER NOT NULL,
    node_id TEXT NOT NULL,
    ctx TEXT NOT NULL,
    timestamp INTEGER NOT NULL
  );
  
  CREATE INDEX IF NOT EXISTS mcg_run_snapshots_run_version_idx ON mcg_run_snapshots(run_id, version);
`;

// ============================================================================
// SQLite Store Implementation
// ============================================================================

/**
 * Create a SQLite run store adapter.
 * 
 * @example
 * ```typescript
 * // In-memory for testing
 * const store = createSQLiteStore({ filename: ':memory:' });
 * 
 * // File-based for persistence
 * const store = createSQLiteStore({ filename: './data/mcg.db' });
 * ```
 */
export function createSQLiteStore(config: SQLiteStoreConfig): RunStoreAdapter & { close(): void } {
  const sqlite = new Database(config.filename);
  
  // Enable WAL mode for better concurrency (default: true)
  if (config.walMode !== false) {
    sqlite.pragma('journal_mode = WAL');
  }
  
  // Enable foreign keys
  sqlite.pragma('foreign_keys = ON');
  
  // Create tables
  sqlite.exec(CREATE_TABLES_SQL);
  
  const db: BetterSQLite3Database = drizzle(sqlite);
  
  return {
    name: 'sqlite',
    
    async createRun(graphId, initialCtx, options) {
      const id = crypto.randomUUID();
      const now = Date.now();
      
      const [row] = await db.insert(runs).values({
        id,
        graphId,
        graphVersion: options?.graphVersion,
        status: 'pending',
        eventSeq: 0,
        initialCtx: JSON.stringify(initialCtx),
        tags: options?.tags ? JSON.stringify(options.tags) : null,
        startedAt: now,
        updatedAt: now,
      }).returning();
      
      return mapRunToMetadata(row);
    },
    
    async getRun(runId) {
      const [row] = await db.select().from(runs).where(eq(runs.id, runId));
      return row ? mapRunToMetadata(row) : null;
    },
    
    async updateRunStatus(runId, status, update) {
      const now = Date.now();
      const isTerminal = ['completed', 'failed', 'cancelled'].includes(status);
      
      await db.update(runs)
        .set({
          status,
          currentNode: update?.currentNode,
          error: update?.error ? JSON.stringify(update.error) : undefined,
          updatedAt: now,
          completedAt: isTerminal ? now : undefined,
        })
        .where(eq(runs.id, runId));
    },
    
    async appendEvent(runId, event) {
      // Atomic increment using SQL
      const [updated] = await db.update(runs)
        .set({
          eventSeq: sql`${runs.eventSeq} + 1`,
          updatedAt: Date.now(),
        })
        .where(eq(runs.id, runId))
        .returning({ eventSeq: runs.eventSeq });
      
      if (!updated) {
        throw new Error(`Run ${runId} not found`);
      }
      
      const sequence = updated.eventSeq;
      
      await db.insert(runEvents).values({
        id: crypto.randomUUID(),
        runId,
        sequence,
        schemaVersion: event.schemaVersion,
        type: event.type,
        nodeId: event.nodeId,
        payload: event.payload !== undefined ? JSON.stringify(event.payload) : null,
        timestamp: event.timestamp,
      });
      
      return sequence;
    },
    
    async getEvents(runId, fromSequence = 0) {
      const rows = await db.select()
        .from(runEvents)
        .where(and(
          eq(runEvents.runId, runId),
          gte(runEvents.sequence, fromSequence)
        ))
        .orderBy(runEvents.sequence);
      
      return rows.map(mapEventToRunEvent);
    },
    
    async saveSnapshot(snapshot) {
      await db.insert(runSnapshots).values({
        id: crypto.randomUUID(),
        runId: snapshot.runId,
        version: snapshot.version,
        nodeId: snapshot.nodeId,
        ctx: JSON.stringify(snapshot.ctx),
        timestamp: Date.now(),
      });
    },
    
    async getLatestSnapshot(runId) {
      const [row] = await db.select()
        .from(runSnapshots)
        .where(eq(runSnapshots.runId, runId))
        .orderBy(desc(runSnapshots.version))
        .limit(1);
      
      return row ? mapSnapshotToRunSnapshot(row) : null;
    },
    
    async getSnapshot(runId, version) {
      const [row] = await db.select()
        .from(runSnapshots)
        .where(and(
          eq(runSnapshots.runId, runId),
          eq(runSnapshots.version, version)
        ));
      
      return row ? mapSnapshotToRunSnapshot(row) : null;
    },
    
    async listRuns(options) {
      let query = db.select().from(runs);
      
      const conditions = [];
      if (options?.graphId) {
        conditions.push(eq(runs.graphId, options.graphId));
      }
      if (options?.status) {
        const statuses = Array.isArray(options.status) ? options.status : [options.status];
        conditions.push(inArray(runs.status, statuses));
      }
      
      if (conditions.length > 0) {
        query = query.where(and(...conditions)) as typeof query;
      }
      
      query = query.orderBy(desc(runs.startedAt)) as typeof query;
      
      if (options?.limit) {
        query = query.limit(options.limit) as typeof query;
      }
      if (options?.offset) {
        query = query.offset(options.offset) as typeof query;
      }
      
      const rows = await query;
      return rows.map(mapRunToMetadata);
    },
    
    async deleteRun(runId) {
      await db.delete(runs).where(eq(runs.id, runId));
    },
    
    async pruneOldRuns(olderThanMs) {
      const cutoff = Date.now() - olderThanMs;
      const result = await db.delete(runs)
        .where(and(
          inArray(runs.status, ['completed', 'failed', 'cancelled']),
          sql`${runs.completedAt} IS NOT NULL AND ${runs.completedAt} < ${cutoff}`
        ))
        .returning({ id: runs.id });
      
      return result.length;
    },
    
    close() {
      sqlite.close();
    },
  };
}

// ============================================================================
// Re-exports
// ============================================================================

export { runs, runEvents, runSnapshots } from './schema';
export type { RunRow, RunEventRow, RunSnapshotRow } from './schema';
export type {
  RunStoreAdapter,
  RunMetadata,
  RunEvent,
  RunSnapshot,
  RunStatus,
} from '@quarry-systems/drift-contracts';
