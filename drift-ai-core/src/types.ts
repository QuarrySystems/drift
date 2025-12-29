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
 * MCG AI Core Types
 * 
 * Re-exports contract types from @quarry-systems/drift-contracts
 * and provides runtime types for LLM execution.
 */

// ============================================================================
// Re-export Contract Types
// ============================================================================

export type {
  // Context (from contracts)
  Ctx,
  AnyCtx,
  
  // Schema
  MCGJsonSchema,
  JsonSchema, // deprecated
  
  // Tools
  ToolDefinition,
  ToolCall,
  
  // Messages
  MessageRole,
  ChatMessage,
  ResponseFormat,
  
  // Request/Response
  LLMRequest,
  LLMConfig, // deprecated alias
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
  EmbeddingConfig, // deprecated
  EmbeddingResult,
  EmbeddingAdapter,
} from '@quarry-systems/drift-contracts';

// ============================================================================
// Re-export Runtime Types
// ============================================================================

export type {
  LLMRuntimeOptions,
  LLMNodeConfig,
  LLMNode,
  LLMExecutionMetadata,
  ProviderConfig,
} from './runtime-types';

// ============================================================================
// Adapter Registry
// ============================================================================

import type { LLMAdapter } from '@quarry-systems/drift-contracts';

const adapterRegistry = new Map<string, LLMAdapter>();

export function registerAdapter(adapter: LLMAdapter): void {
  adapterRegistry.set(adapter.name, adapter);
}

export function getAdapter(name: string): LLMAdapter | undefined {
  return adapterRegistry.get(name);
}

export function listAdapters(): string[] {
  return Array.from(adapterRegistry.keys());
}
