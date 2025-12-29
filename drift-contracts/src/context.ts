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
 * Context and State Types
 * 
 * Core context types for graph execution including patches, events,
 * and error handling.
 */

// ============================================================================
// Generic Helpers
// ============================================================================

export type MaybePromise<T> = T | Promise<T>;

export type EvalResult =
  | { ok: true }
  | { ok: false; reason?: string; code?: string };

// ============================================================================
// Patch System (Immutable Updates)
// ============================================================================

export type Patch = {
  op: 'set' | 'del' | 'inc' | 'push-uniq';
  path: string;
  value?: unknown;
  ts: number;
  by: string;
};

// ============================================================================
// Event System
// ============================================================================

export type Event = {
  id?: string;
  type: string;
  payload?: unknown;
  ts: number;
  by: string;
};

// ============================================================================
// Resume Token
// ============================================================================

export type ResumeToken = {
  runId: string;
  resumeAt: string;
  expiresAt: number;
  checksum: string;
};

// ============================================================================
// Error Handling
// ============================================================================

export type ErrorKind = 'UserCorrectable' | 'Transient' | 'BusinessStop';

export type ErrorState = {
  kind: ErrorKind;
  code: string;
  message: string;
  atNode: string;
  ts: number;
};

// ============================================================================
// Remediation
// ============================================================================

export type RemediationItem = {
  id: string;
  label: string;
  targetNode: string;
  blocking: boolean;
};

export type RemediationState = {
  items: RemediationItem[];
  nextTarget?: string;
  rounds: number;
};

// ============================================================================
// Context Type
// ============================================================================

/**
 * Core context type for graph execution
 * 
 * @template G - Global graph state type
 * @template I - Injected parameters type
 * @template S - Services type (infrastructure adapters)
 */
export type Ctx<G = unknown, I = unknown, S = unknown> = Readonly<{
  /** Global graph state: configuration, environment, tenancy, etc. */
  global: G;

  /** Per-run injected parameters: request info, overrides, etc. */
  injected: I;

  /** Infrastructure services: secrets, storage, retrieval, vectors, etc. */
  services: S;

  /** Shared key/value store across nodes (JSON-safe recommended) */
  data: Record<string, unknown>;

  /** References to artifacts stored externally (Buffers, Streams, etc.) */
  artifacts: Record<string, string>;

  /** Node-local namespaced state (ctx.node[nodeId].*) */
  node: Record<string, Record<string, unknown>>;

  /** Timestamp for deterministic runs (ms since epoch) */
  timestamp: number;

  /** Run identifier */
  runId: string;

  /** Version increments on every commit */
  version: number;

  /** Append-only patch journal for immutable updates */
  journal: Patch[];

  /** Append-only event log (domain and technical events) */
  events: Event[];

  /** Idempotency keys for external side-effects */
  idempotency: Record<string, string>;

  /** Execution metrics for debugging / safety */
  metrics?: {
    traversals: number;
    errors: number;
    byNode: Record<string, number>;
  };
}>;

/** Convenience type for any context */
export type AnyCtx = Ctx<any, any>;
