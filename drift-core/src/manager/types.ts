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
 * Type definitions for the Manager and Traverser system
 * 
 * This module contains all interfaces and type definitions used across
 * the manager, traverser, and snapshot store implementations.
 */

import { Ctx, Graph } from "../core";
import type { 
  ExecutionError, 
  DebugOptions, 
  ExecutionTrace, 
  ExecutionTimeline,
  Middleware,
  ArtifactStore
} from "@quarry-systems/drift-contracts";

/** Unique identifier for runs */
export type UUID = string;

/** 
 * Run execution status
 * Note: This is Manager's internal status type.
 * The RunStoreAdapter uses a different RunStatus from contracts.
 */
export type RunStatus = 'running' | 'completed' | 'failed' | 'aborted';

/**
 * Manager's internal snapshot with execution metadata.
 * This is different from contracts RunSnapshot which is for store adapters.
 * 
 * Contains all necessary information to resume or analyze a run.
 */
export interface RunSnapshot<TCtx> {
  /** Unique identifier for this run */
  runId: UUID;
  
  /** ID of the graph being executed */
  graphId: string;
  
  /** Optional version of the graph */
  graphVersion?: number | string;
  
  /** Current node ID (null if completed/stuck) */
  nodeId: string | null;
  
  /** Current context state */
  ctx: TCtx;
  
  /** Context version number */
  version: number;
  
  /** Current step number */
  step: number;
  
  /** Current run status */
  status: RunStatus;
  
  /** Timestamp of this snapshot */
  ts: number;
  
  /** Monotonic sequence number per run */
  seq: number;
  
  /** Optional reason for failure/abort */
  reason?: string;
  
  /** Optional error stack for debugging */
  errorStack?: string;
  
  /** Structured error information (if failed) */
  error?: ExecutionError;
  
  /** Additional metadata */
  meta?: RunSnapshotMeta;
}

/**
 * Metadata attached to run snapshots
 */
export interface RunSnapshotMeta {
  /** Timestamp when the last node started */
  lastNodeStartedAt?: number;
  
  /** Timestamp when the last node ended */
  lastNodeEndedAt?: number;
  
  /** Node ID where execution got stuck */
  stuckAtNode?: string;
  
  /** Reason why execution got stuck */
  stuckReason?: string;
}

/**
 * Storage interface for run snapshots
 * Implementations can use in-memory, database, or file-based storage
 */
export interface SnapshotStore<TCtx> {
  /**
   * Save the current snapshot (overwrites previous current)
   */
  saveCurrent(snap: RunSnapshot<TCtx>): Promise<void> | void;
  
  /**
   * Append snapshot to history log (optional)
   */
  appendHistory?(snap: RunSnapshot<TCtx>): Promise<void> | void;
  
  /**
   * Load the current snapshot for a run
   */
  load(runId: UUID): Promise<RunSnapshot<TCtx> | null> | RunSnapshot<TCtx> | null;
  
  /**
   * Get snapshot history for a run
   */
  history(runId: UUID, limit?: number): Promise<RunSnapshot<TCtx>[]> | RunSnapshot<TCtx>[];
}

/**
 * Environment interface for deterministic execution
 * Allows injection of time and ID generation for testing
 */
export interface Env {
  /** Get current timestamp */
  now(): number;
  
  /** Generate unique identifier */
  uid(): string;
}

/**
 * Internal run state tracked by Manager
 */
export interface RunState {
  /** Whether the run has been aborted */
  aborted: boolean;
  
  /** Current status */
  status: RunStatus;
  
  /** Current node ID */
  currentNode: string | null;
  
  /** Current step number */
  step: number;
}

/**
 * Manager configuration options
 */
export interface ManagerOptions {
  /** Maximum number of steps before stopping (default: 1000) */
  maxSteps?: number;
  
  /** Maximum path length to track (default: 100) */
  maxPath?: number;
  
  /** Number of retries for actions (default: 2) */
  actionRetries?: number;
  
  /** Delay between action retries in ms (default: 100) */
  actionRetryDelayMs?: number;
  
  /** How often to save snapshots (every N steps, default: 10) */
  snapshotEvery?: number;
  
  /** Per-node timeout in ms (default: 30000) */
  nodeTimeoutMs?: number;
  
  /** Environment for time/ID generation */
  env?: Env;
  
  /** Snapshot store implementation */
  store?: SnapshotStore<any>;
  
  /** Middleware for observing execution lifecycle */
  middleware?: Middleware[];
  
  /** Artifact store for non-JSON payloads */
  artifactStore?: ArtifactStore;
  
  /** Debug options for enhanced logging and tracing */
  debug?: DebugOptions;
  
  /** Runtime service injection (overrides plugin services) */
  services?: Record<string, unknown>;
  
  /** Service merge strategy (default: 'runtime-overrides') */
  serviceMergeStrategy?: 'runtime-overrides' | 'plugin-overrides' | 'error-on-conflict';
  
  /** Required service names (fail fast if missing) */
  requiredServices?: string[];
}

/**
 * Options for starting a new run
 */
export interface StartOptions<TCtx> {
  /** Optional run ID (generated if not provided) */
  runId?: UUID;
  
  /** Starting node ID (uses graph start node if not provided) */
  startNode?: string;
  
  /** Initial context (merged with default context) */
  initialContext?: Partial<TCtx>;
}

/**
 * Options for resuming an existing run
 */
export interface ResumeOptions {
  /** Run ID to resume */
  runId: UUID;
  
  /** Optional context overrides */
  contextOverrides?: Partial<any>;
}

/**
 * Result of a step execution
 */
export interface StepResult<TCtx> {
  /** Next node to execute (null if no valid edge) */
  next: string | null;
  
  /** Updated context */
  ctx: TCtx;
  
  /** Information about why execution is stuck (if applicable) */
  stuck?: StuckInfo;
}

/**
 * Information about why execution got stuck
 */
export interface StuckInfo {
  /** Guards that failed */
  guardsFailed?: string[];
  
  /** Rules that failed */
  rulesFailed?: string[];
}

/**
 * Options for step execution
 */
export interface StepOptions {
  /** Idempotency key for this step */
  idempotencyKey: string;
  
  /** Maximum path length to track */
  maxPath: number;
  
  /** Number of action retries */
  actionRetries: number;
  
  /** Delay between action retries */
  actionRetryDelayMs: number;
  
  /** Optional run ID */
  runId?: string;
  
  /** Optional step number */
  step?: number;
  
  /** Optional per-node timeout */
  timeoutMs?: number;
}

/**
 * Metadata for action execution
 */
export interface ActionExecutionMeta {
  /** Idempotency key */
  idempotencyKey: string;
  
  /** Number of retries */
  retries: number;
  
  /** Retry delay in ms */
  retryDelayMs: number;
  
  /** Optional run ID */
  runId?: string;
  
  /** Optional step number */
  step?: number;
  
  /** Optional node ID */
  nodeId?: string;
}

/**
 * Result of guard evaluation
 */
export interface GuardResult {
  /** Whether guards passed */
  ok: boolean;
  
  /** IDs of failed guards */
  failed?: string[];
}

/**
 * Result of rule application
 */
export interface RuleResult<TCtx> {
  /** Whether rules passed */
  ok: boolean;
  
  /** Updated context */
  ctx: TCtx;
  
  /** IDs of failed rules */
  failed?: string[];
}

/**
 * Event bus interface for graph-level events
 */
export interface GraphEventBus {
  emit(type: string, event: any, ctx: any): void;
}

/**
 * Event bus interface for node-level events
 */
export interface NodeEventBus {
  emit(type: string, event: any, ctx: any): void;
}

/**
 * Graph with optional event buses
 */
export interface GraphWithEvents<TCtx extends Ctx = Ctx> extends Graph<TCtx> {
  __graphBus?: GraphEventBus;
  __nodeBus?: NodeEventBus;
}
