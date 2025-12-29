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
 * Managed Cyclic Graph Library
 * 
 * A comprehensive system for building and executing managed cyclic graphs
 * with support for guards, rules, actions, events, and persistence.
 * 
 * ## Modules
 * 
 * - **core**: Fundamental types and utilities (Ctx, Graph, Guard, Rule, Action)
 * - **builder**: Fluent API for building graphs (ManagedCyclicGraph)
 * - **manager**: Execution orchestration with persistence and lifecycle management
 * 
 * ## Quick Start
 * 
 * ```typescript
 * import { ManagedCyclicGraph, GuardPresets, Manager } from './index';
 * 
 * // Build a graph
 * const graph = new ManagedCyclicGraph('myGraph')
 *   .guard('any', GuardPresets.any())
 *   .node('start', { label: 'Start' })
 *   .node('end', { label: 'End', isEndpoint: true })
 *   .edge('start', 'end', 'any')
 *   .start('start')
 *   .build();
 * 
 * // Execute the graph
 * const manager = new Manager(graph);
 * const runId = await manager.start();
 * ```
 */

// ============================================================================
// Core Types and Utilities
// ============================================================================

export {
  // Core types
  Ctx,
  Graph,
  NodeDef,
  EdgeDef,
  Guard,
  Rule,
  Action,
  GraphRule,
  GraphLimits,
  
  // Type helpers
  MaybePromise,
  EvalResult,
  Patch,
  Event,
  
  // Context helpers
  propose,
  commit,
  
  // Service helpers
  getServices,
  hasServices,
  getService,
  
  // Event types
  GraphEvent,
  NodeEvent,
  GraphEventName,
  NodeEventName,
  GraphEventHandler,
  NodeEventHandler,
  NodeActionConfig,
  
  // Event bus
  EventBus
} from './core';

// ============================================================================
// Graph Builder
// ============================================================================

export {
  // Main builder (primary API)
  ManagedCyclicGraph,
  
  // Guard presets
  GuardPresets,
  
  // Visualization
  GraphVisualizer,
  
  // Utilities
  randomId,
  mustGet,
  deepClone,
  isPromise
} from './builder';

// Plugin system types
export type { Plugin, NodeHandler } from './builder';

// Re-export types from builder
export type {
  NodeConfig,
  BasicNodeConfig,
  DataNodeConfig,
  CustomNodeConfig,
  FullNodeConfig,
  EdgeConfig,
  BranchConfig,
  RemediationConfig,
  RetryFlowConfig,
  EndpointConfig
} from './builder';

// ============================================================================
// Manager (Execution System)
// ============================================================================

export {
  // Core classes
  Manager,
  Traverser,
  
  // Snapshot stores
  InMemorySnapshotStore,
  BaseSnapshotStore,
  NullSnapshotStore,
  CompositeSnapshotStore,
  
  // Utilities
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
} from './manager';

// ============================================================================
// Storage (Artifact Store Implementations)
// ============================================================================

export {
  FilesystemArtifactStore,
  InMemoryArtifactStore
} from './storage';

// ============================================================================
// Middleware (Example Implementations)
// ============================================================================

export {
  createLoggingMiddleware,
  createMetricsMiddleware
} from './middleware';

export type {
  LoggingMiddlewareOptions,
  NodeMetrics,
  ServiceMetrics,
  ExecutionMetrics
} from './middleware';

// ============================================================================
// Serialization
// ============================================================================

export {
  ContextSerializer
} from './serialization';

export type {
  SerializationReport,
  SerializationIssue,
  ContextSerializerOptions
} from './serialization';

// ============================================================================
// Licensing
// ============================================================================

export {
  LicenseVerifier,
  createLicenseJWT
} from './licensing';

// ============================================================================
// Service Contracts
// ============================================================================

export {
  validateService,
  hasCapability,
  checkVersionCompatibility,
  createServiceValidator,
  SecretsService,
  SecretsContract,
  HttpService,
  HttpContract,
  isServiceFactory,
  isServiceDefinition,
  normalizeServiceEntry,
  mergeServices,
  resolveServicesForRun,
  validateRequiredServices,
  getServiceScope,
  isServiceRequired,
  defineService
} from './services';

// ============================================================================
// Plugin System
// ============================================================================
// Plugins
export {
  PluginRegistry
} from './plugins';

// Errors
export {
  ErrorSeverity,
  MCGError,
  NodeExecutionError,
  ServiceError,
  ValidationError,
  TimeoutError,
  CycleDetectionError,
  ConfigurationError,
  ResourceError,
  isMCGError,
  wrapError,
  RetryOptions,
  RetryResult,
  retry,
  retryOnError,
  CircuitState,
  CircuitBreakerOptions,
  CircuitBreaker,
  FallbackOptions,
  withFallback,
  executeWithTimeout,
  retryWithCircuitBreaker
} from './errors';

// Monitoring
export {
  NodeExecutionMetrics,
  ServiceCallMetrics,
  RunMetrics,
  MetricsReport,
  MetricsOptions,
  MetricDataPoint,
  MetricsMiddleware,
  createMetrics,
  TraceEntry,
  ServiceCallTrace,
  ExecutionTrace,
  TraceOptions,
  TraceExportFormat,
  TraceFilter,
  TraceMiddleware,
  createTrace
} from './monitoring';

// Graph Utilities
export {
  SerializedGraph,
  ValidationResult,
  ExportOptions,
  ImportOptions,
  serializeGraph,
  deserializeGraph,
  validateGraph,
  exportGraph,
  importGraph,
  cloneGraph,
  mergeGraphs,
  getGraphStats
} from './graph';

// Re-export types from manager
export type {
  UUID,
  RunStatus,
  RunSnapshot,
  RunSnapshotMeta,
  SnapshotStore,
  Env,
  RunState,
  ManagerOptions,
  StartOptions,
  ResumeOptions,
  StepOptions,
  StepResult,
  StuckInfo,
  GuardResult,
  RuleResult,
  ActionExecutionMeta,
  GraphEventBus,
  NodeEventBus,
  GraphWithEvents
} from './manager';

