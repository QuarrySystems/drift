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
 * Manager Module - Graph Execution Orchestration
 * 
 * This module provides a complete system for executing graphs with:
 * - Lifecycle management (start, resume, abort)
 * - Snapshot persistence
 * - Event emission
 * - Retry and timeout policies
 * - Idempotency support
 * 
 * ## Architecture
 * 
 * - **Manager**: High-level orchestrator for run lifecycle
 * - **Traverser**: Pure execution engine for individual steps
 * - **SnapshotStore**: Persistence layer for run state
 * - **Types**: Comprehensive type definitions
 * - **Utils**: Shared utility functions
 * 
 * ## Usage
 * 
 * ```typescript
 * import { Manager, InMemorySnapshotStore } from './manager';
 * 
 * const manager = new Manager(graph, {
 *   maxSteps: 1000,
 *   snapshotEvery: 10,
 *   store: new InMemorySnapshotStore()
 * });
 * 
 * // Start a new run
 * const runId = await manager.start({
 *   initialContext: { data: { userId: '123' } }
 * });
 * 
 * // Resume from snapshot
 * await manager.resume({ runId });
 * 
 * // Abort a run
 * await manager.abort(runId);
 * ```
 */

// Core classes
export { Manager } from './manager';
export { Traverser } from './traverser';

// Snapshot stores
export {
  InMemorySnapshotStore,
  BaseSnapshotStore,
  NullSnapshotStore,
  CompositeSnapshotStore
} from './snapshot-store';

// Types
export type {
  // Core types
  UUID,
  RunStatus,
  Env,
  
  // Snapshot types
  RunSnapshot,
  RunSnapshotMeta,
  SnapshotStore,
  
  // State types
  RunState,
  
  // Options
  ManagerOptions,
  StartOptions,
  ResumeOptions,
  StepOptions,
  
  // Results
  StepResult,
  StuckInfo,
  GuardResult,
  RuleResult,
  
  // Metadata
  ActionExecutionMeta,
  
  // Event buses
  GraphEventBus,
  NodeEventBus,
  GraphWithEvents
} from './types';

// Utilities
export {
  defaultEnv,
  toPlain,
  stableSortByPriority,
  pushUniqBounded,
  sleep,
  timeout,
  withTimeout,
  getNestedValue,
  setNestedValue,
  generateIdempotencyKey
} from './utils';
