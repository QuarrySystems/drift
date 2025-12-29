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
 * MCG Contracts
 * 
 * Core types and interfaces for Managed Cyclic Graph (MCG) library.
 * This package provides shared type definitions used across all MCG packages.
 */

// Context and State
export {
  MaybePromise,
  EvalResult,
  Patch,
  Event,
  ResumeToken,
  ErrorKind,
  ErrorState,
  RemediationItem,
  RemediationState,
  Ctx,
  AnyCtx,
} from './context';

// Error Types and Debugging
export {
  ExecutionError,
  TraceEntry,
  ExecutionTrace,
  TimelineEvent,
  ExecutionTimeline,
  DebugOptions,
} from './errors';

// Behaviors
export {
  Guard,
  Rule,
  Action,
} from './behaviors';

// Events
export {
  GraphEvent,
  GraphEventName,
  GraphEventHandler,
  NodeEvent,
  NodeEventName,
  NodeEventHandler,
  NodeActionConfig,
} from './events';

// Graph Structure
export {
  NodeContract,
  NodeDef,
  EdgeDef,
  GraphRuleScope,
  GraphRule,
  GraphLimits,
  GraphDef,
  Graph, // deprecated alias
} from './graph';

// AI/LLM Types (Contracts only - no runtime helpers)
export {
  // Schema
  MCGJsonSchema,
  JsonSchema, // deprecated alias
  
  // Tools
  ToolDefinition,
  ToolCall,
  
  // Messages
  MessageRole,
  ChatMessage,
  ResponseFormat,
  
  // Request/Response
  LLMRequest,
  LLMConfig, // deprecated alias for LLMRequest
  FinishReason,
  LLMResponse,
  LLMUsage,
  LLMError,
  
  // Streaming
  LLMStreamEvent,
  
  // Adapter
  LLMAdapterContext,
  LLMAdapterResult,
  LLMAdapter,
  
  // Embeddings
  EmbeddingRequest,
  EmbeddingConfig, // deprecated alias
  EmbeddingResult,
  EmbeddingAdapter,
} from './ai';

// Plugin system
export { Plugin, NodeHandler, PluginMetadata, PluginValidationResult } from './plugin';

// Infrastructure Adapters (Contracts only - implementations in pluggins/)
export {
  // Queue
  JobStatus,
  QueueJob,
  QueueJobResult,
  JobProcessor,
  WorkerOptions,
  QueueAdapter,
} from './queue';

export {
  // Store
  ArtifactStore,
  DataProtectionPolicy,
  RunStatus,
  RunMetadata,
  RunSnapshot,
  RunEvent,
  RunStoreAdapter,
} from './store';

export {
  // Secrets
  SecretRef,
  SecretsAdapter,
  CompositeSecretsAdapter,
} from './secrets';

export {
  // Retrieval
  SourceType,
  Document,
  DocumentInput,
  Chunk,
  ChunkInput,
  ChunkMatch,
  SearchOptions,
  RetrievalAdapter,
  ChunkingConfig,
  DEFAULT_CHUNKING_CONFIG,
} from './retrieval';

export {
  // Vector
  VectorItem,
  VectorQueryOptions,
  VectorMatch,
  VectorAdapter,
  VectorAdapterWithCollections,
} from './vector';

// Middleware
export {
  Middleware,
  NodeStartEvent,
  NodeEndEvent,
  ServiceCallStartEvent,
  ServiceCallEndEvent,
  ErrorEvent,
  SnapshotEvent,
} from './middleware';

// Licensing
export {
  LicenseTier,
  LicenseStatus,
  LicenseFile,
  LicenseVerificationResult,
  LicenseUsageEvent,
  LicenseUsageCallback,
  LicenseOptions,
} from './license';

// Service Contracts
export {
  ServiceCapabilities,
  ServiceContract,
  ServiceRegistryEntry,
  VersionCompatibility,
  ServiceValidationResult,
} from './service-contract';

// Service Injection
export {
  ServiceScope,
  ServiceFactory,
  ServiceRunContext,
  ServiceDefinition,
  ServiceRegistry,
  ServiceMergeStrategy,
  ServiceInjectionOptions,
  ServiceMergeResult,
} from './service-injection';
