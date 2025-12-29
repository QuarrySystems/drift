/**
 * Drizzle schema for MCG Run Store
 * 
 * This schema is designed to work with both SQLite and Postgres.
 * The SQLite version uses better-sqlite3, Postgres uses node-postgres.
 * 
 * @packageDocumentation
 */

import { sqliteTable, text, integer, index, uniqueIndex } from 'drizzle-orm/sqlite-core';

export const runs = sqliteTable('mcg_runs', {
  id: text('id').primaryKey(),
  graphId: text('graph_id').notNull(),
  graphVersion: text('graph_version'),
  status: text('status').notNull(),
  currentNode: text('current_node'),
  eventSeq: integer('event_seq').notNull().default(0),
  initialCtx: text('initial_ctx').notNull(), // JSON string
  error: text('error'), // JSON string
  tags: text('tags'), // JSON string
  startedAt: integer('started_at').notNull(), // Unix timestamp ms
  updatedAt: integer('updated_at').notNull(), // Unix timestamp ms
  completedAt: integer('completed_at'), // Unix timestamp ms
}, (table) => ({
  graphIdIdx: index('mcg_runs_graph_id_idx').on(table.graphId),
  statusIdx: index('mcg_runs_status_idx').on(table.status),
}));

export const runEvents = sqliteTable('mcg_run_events', {
  id: text('id').primaryKey(),
  runId: text('run_id').notNull().references(() => runs.id, { onDelete: 'cascade' }),
  sequence: integer('sequence').notNull(),
  schemaVersion: integer('schema_version').notNull().default(1),
  type: text('type').notNull(),
  nodeId: text('node_id'),
  payload: text('payload'), // JSON string
  timestamp: integer('timestamp').notNull(), // Unix timestamp ms
}, (table) => ({
  runIdSeqIdx: index('mcg_run_events_run_seq_idx').on(table.runId, table.sequence),
  runIdSeqUnique: uniqueIndex('mcg_run_events_run_seq_unique').on(table.runId, table.sequence),
}));

export const runSnapshots = sqliteTable('mcg_run_snapshots', {
  id: text('id').primaryKey(),
  runId: text('run_id').notNull().references(() => runs.id, { onDelete: 'cascade' }),
  version: integer('version').notNull(),
  nodeId: text('node_id').notNull(),
  ctx: text('ctx').notNull(), // JSON string
  timestamp: integer('timestamp').notNull(), // Unix timestamp ms
}, (table) => ({
  runIdVersionIdx: index('mcg_run_snapshots_run_version_idx').on(table.runId, table.version),
}));

export type RunRow = typeof runs.$inferSelect;
export type RunEventRow = typeof runEvents.$inferSelect;
export type RunSnapshotRow = typeof runSnapshots.$inferSelect;
