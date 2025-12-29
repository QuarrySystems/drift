/**
 * Copyright (c) 2025-2026 Quarry Systems (Brett Nye)
 * 
 * This file is part of MCG (Managed Cyclic Graph).
 * 
 * MCG is dual-licensed under:
 * 1. GNU Affero General Public License v3.0 (AGPL-3.0)
 *    See LICENSE-AGPL or https://www.gnu.org/licenses/agpl-3.0.html
 * 2. Commercial License
 *    See LICENSE-COMMERCIAL.md or contact licensing@quarry-systems.com
 * 
 * You may use this file under the terms of either license.
 * 
 * For commercial licensing inquiries:
 * Email: licensing@quarry-systems.com
 * Web: https://quarry-systems.com/license
 */

/**
 * Run Store Adapter Contract
 * 
 * Defines the interface for run store adapters that enable
 * persistence, replay, and resumption of graph runs.
 * 
 * @packageDocumentation
 */

import type { Ctx } from './context';
import type { ExecutionError } from './errors';

// ============================================================================
// Artifact Store Types
// ============================================================================

/**
 * Artifact store for non-JSON payloads (Buffers, Streams, large files).
 * 
 * Artifacts are stored externally and referenced in ctx.artifacts by ID.
 * This prevents large binary data from being serialized into context snapshots.
 * 
 * @example
 * ```typescript
 * // Store a file
 * const fileBuffer = await fs.readFile('./document.pdf');
 * const artifactId = await artifactStore.save(fileBuffer);
 * 
 * // Reference in context
 * ctx.artifacts.processedDocument = artifactId;
 * 
 * // Load later
 * const file = await artifactStore.load(artifactId);
 * ```
 */
export interface ArtifactStore {
  /**
   * Save an artifact and return its unique identifier.
   * 
   * @param artifact - Artifact data (Buffer, Readable, or any serializable object)
   * @returns Unique artifact identifier
   */
  save(artifact: Buffer | NodeJS.ReadableStream | unknown): Promise<string>;
  
  /**
   * Load an artifact by its identifier.
   * 
   * @param ref - Artifact identifier
   * @returns Artifact data or null if not found
   */
  load(ref: string): Promise<Buffer | unknown | null>;
  
  /**
   * Delete an artifact by its identifier.
   * 
   * @param ref - Artifact identifier
   */
  delete(ref: string): Promise<void>;
  
  /**
   * Check if an artifact exists.
   * 
   * @param ref - Artifact identifier
   * @returns True if artifact exists
   */
  exists?(ref: string): Promise<boolean>;
}

// ============================================================================
// Data Protection Types
// ============================================================================

/**
 * Data protection policy for encryption and redaction at persistence boundaries.
 * 
 * This policy is applied when snapshots are saved/loaded, NOT between nodes.
 * Encryption happens at storage boundaries only, avoiding in-memory overhead.
 * 
 * @example
 * ```typescript
 * const dataProtection: DataProtectionPolicy = {
 *   sensitivePaths: ['data.patient.*', 'data.ssn'],
 *   
 *   async beforeSnapshotSave(ctx) {
 *     // Encrypt sensitive fields before persistence
 *     return encryptFields(ctx, this.sensitivePaths);
 *   },
 *   
 *   async afterSnapshotLoad(ctx) {
 *     // Decrypt after loading from storage
 *     return decryptFields(ctx, this.sensitivePaths);
 *   },
 *   
 *   redactForExport(data) {
 *     // Redact for logs/traces
 *     return redactPaths(data, this.sensitivePaths);
 *   },
 *   
 *   encryptArtifacts: true
 * };
 * ```
 */
export interface DataProtectionPolicy<TCtx extends Ctx = Ctx> {
  /**
   * JSONPath selectors for sensitive data paths.
   * 
   * @example ['data.patient.*', 'data.ssn', 'data.creditCard']
   */
  sensitivePaths?: string[];
  
  /**
   * Hook called before saving snapshot to storage.
   * Use for field-level encryption at persistence boundary.
   * 
   * @param ctx - Context to protect
   * @returns Protected context (encrypted fields)
   */
  beforeSnapshotSave?(ctx: TCtx): Promise<TCtx> | TCtx;
  
  /**
   * Hook called after loading snapshot from storage.
   * Use for decrypting fields after load.
   * 
   * @param ctx - Protected context from storage
   * @returns Decrypted context
   */
  afterSnapshotLoad?(ctx: TCtx): Promise<TCtx> | TCtx;
  
  /**
   * Redact sensitive data for logs, traces, and exports.
   * 
   * @param data - Data to redact
   * @returns Redacted data (sensitive values replaced with '[REDACTED]')
   */
  redactForExport?(data: unknown): unknown;
  
  /**
   * Whether to encrypt artifacts at rest.
   * Artifacts are always stored externally (not in ctx).
   * 
   * @default true in production
   */
  encryptArtifacts?: boolean;
}

// ============================================================================
// Run Types
// ============================================================================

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
  /** Unique run identifier */
  id: string;
  
  /** Graph identifier */
  graphId: string;
  
  /** Graph version (for compatibility checking) */
  graphVersion?: string;
  
  /** Current run status */
  status: RunStatus;
  
  /** Current node being executed */
  currentNode?: string;
  
  /** Current event sequence number (for atomic append) */
  eventSeq: number;
  
  /** Run start timestamp (ms since epoch) */
  startedAt: number;
  
  /** Last update timestamp (ms since epoch) */
  updatedAt: number;
  
  /** Completion timestamp (ms since epoch) */
  completedAt?: number;
  
  /** Error details (if failed) */
  error?: {
    message: string;
    code?: string;
    nodeId?: string;
  };
  
  /** Custom tags for filtering/grouping */
  tags?: Record<string, string>;
}

// ============================================================================
// Snapshot Types
// ============================================================================

/**
 * Snapshot of run state at a point in time.
 * 
 * Snapshots are taken after node completion (safe points)
 * to enable resumption after crashes.
 */
export interface RunSnapshot<TCtx extends Ctx = Ctx> {
  /** Run identifier */
  runId: string;
  
  /** Snapshot version (increments with each snapshot) */
  version: number;
  
  /** Run status at time of snapshot */
  status: RunStatus;
  
  /** Node ID where snapshot was taken */
  nodeId: string;
  
  /** Full context state */
  ctx: TCtx;
  
  /** Snapshot timestamp (ms since epoch) */
  timestamp: number;
  
  /** Execution error (if status is 'failed') */
  error?: ExecutionError;
}

// ============================================================================
// Event Types
// ============================================================================

/**
 * Run event (for replay/audit).
 * 
 * Events are append-only and immutable once written.
 */
export interface RunEvent {
  /** Run identifier */
  runId: string;
  
  /** Event sequence number (unique per run) */
  sequence: number;
  
  /** Schema version for future migration */
  schemaVersion: number;
  
  /** Event type */
  type: string;
  
  /** Node ID (if event is node-specific) */
  nodeId?: string;
  
  /** Event payload */
  payload: unknown;
  
  /** Event timestamp (ms since epoch) */
  timestamp: number;
}

// ============================================================================
// Run Store Adapter Interface
// ============================================================================

/**
 * Run store adapter interface.
 * 
 * Provides persistence for graph runs including metadata,
 * events (for replay), and snapshots (for resumption).
 * 
 * NOTE: Replay/resume logic is implemented in core using this interface,
 * NOT as part of the store adapter contract.
 * 
 * @example
 * ```typescript
 * const store = createPostgresStore({ connectionString });
 * 
 * // Create a new run
 * const run = await store.createRun('my-graph', initialCtx, {
 *   tags: { tenant: 'acme' },
 * });
 * 
 * // Append events
 * await store.appendEvent(run.id, {
 *   schemaVersion: 1,
 *   type: 'node:enter',
 *   nodeId: 'start',
 *   payload: {},
 *   timestamp: Date.now(),
 * });
 * 
 * // Save snapshot after node completion
 * await store.saveSnapshot({
 *   runId: run.id,
 *   version: 1,
 *   nodeId: 'start',
 *   ctx: currentCtx,
 * });
 * ```
 */
export interface RunStoreAdapter {
  /** Adapter name (e.g., 'postgres', 'sqlite') */
  name: string;
  
  /**
   * Optional data protection policy for encryption/redaction.
   * 
   * If provided, the store adapter SHOULD:
   * - Call `beforeSnapshotSave()` before persisting snapshots
   * - Call `afterSnapshotLoad()` after loading snapshots
   * - Call `redactForExport()` before logging/tracing
   * - Encrypt artifacts if `encryptArtifacts` is true
   * 
   * This enables HIPAA/SOC2 compliance without between-node overhead.
   */
  dataProtection?: DataProtectionPolicy;
  
  // === Run lifecycle ===
  
  /**
   * Create a new run.
   * 
   * @param graphId - Graph identifier
   * @param initialCtx - Initial context state
   * @param options - Creation options
   * @returns Run metadata
   */
  createRun(
    graphId: string,
    initialCtx: Ctx,
    options?: {
      tags?: Record<string, string>;
      graphVersion?: string;
    }
  ): Promise<RunMetadata>;
  
  /**
   * Get run metadata.
   * 
   * @param runId - Run identifier
   * @returns Run metadata or null if not found
   */
  getRun(runId: string): Promise<RunMetadata | null>;
  
  /**
   * Update run status.
   * 
   * @param runId - Run identifier
   * @param status - New status
   * @param update - Additional updates
   */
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
   * 
   * Implementation MUST be atomic under concurrency:
   * - Use DB-side increment (UPDATE ... RETURNING)
   * - Or unique constraint with retry
   * 
   * @param runId - Run identifier
   * @param event - Event data (sequence assigned by store)
   * @returns Assigned sequence number
   */
  appendEvent(
    runId: string,
    event: Omit<RunEvent, 'runId' | 'sequence'>
  ): Promise<number>;
  
  /**
   * Get events for a run.
   * 
   * @param runId - Run identifier
   * @param fromSequence - Start from this sequence (inclusive)
   * @returns Events in sequence order
   */
  getEvents(runId: string, fromSequence?: number): Promise<RunEvent[]>;
  
  // === Snapshots (checkpoints) ===
  
  /**
   * Save snapshot after node completion (safe point).
   * 
   * @param snapshot - Snapshot data (timestamp assigned by store)
   */
  saveSnapshot(snapshot: Omit<RunSnapshot, 'timestamp'>): Promise<void>;
  
  /**
   * Get the latest snapshot for a run.
   * 
   * @param runId - Run identifier
   * @returns Latest snapshot or null if none
   */
  getLatestSnapshot(runId: string): Promise<RunSnapshot | null>;
  
  /**
   * Get a specific snapshot version.
   * 
   * @param runId - Run identifier
   * @param version - Snapshot version
   * @returns Snapshot or null if not found
   */
  getSnapshot(runId: string, version: number): Promise<RunSnapshot | null>;
  
  // === Queries ===
  
  /**
   * List runs matching filters.
   * 
   * @param options - Filter options
   * @returns Matching runs
   */
  listRuns(options?: {
    graphId?: string;
    status?: RunStatus | RunStatus[];
    tags?: Record<string, string>;
    limit?: number;
    offset?: number;
  }): Promise<RunMetadata[]>;
  
  // === Cleanup ===
  
  /**
   * Delete a run and all associated data.
   * 
   * @param runId - Run identifier
   */
  deleteRun(runId: string): Promise<void>;
  
  /**
   * Prune old completed/failed runs.
   * 
   * @param olderThanMs - Delete runs completed before this age
   * @returns Number of runs deleted
   */
  pruneOldRuns(olderThanMs: number): Promise<number>;
}
