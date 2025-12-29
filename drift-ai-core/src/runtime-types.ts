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
 * MCG AI Core Runtime Types
 * 
 * Runtime-specific types that contain functions, callbacks, and context references.
 * These are NOT part of contracts - they live in the runtime layer.
 */

import type { 
  Ctx,
  NodeDef,
  LLMResponse,
  ChatMessage,
  ToolDefinition,
  ResponseFormat,
} from '@quarry-systems/drift-contracts';

// ============================================================================
// Runtime Options (what the engine/handler uses)
// ============================================================================

/**
 * Runtime options for LLM execution.
 * 
 * Contains all the runtime helpers, callbacks, and context-dependent features
 * that don't belong in the stable contracts.
 */
export interface LLMRuntimeOptions<TCtx extends Ctx = Ctx> {
  /** Provider identifier (e.g., 'openai', 'anthropic') */
  provider?: string;
  
  // Prompt building conveniences
  /** System prompt (prepended to messages) */
  systemPrompt?: string;
  
  /** User prompt (appended to messages) */
  userPrompt?: string;
  
  /** Path in context to extract user prompt from */
  userPromptPath?: string;
  
  /** Path in context to extract full messages array from */
  messagesPath?: string;
  
  // Streaming callbacks
  /** Enable streaming */
  stream?: boolean;
  
  /** Called for each token during streaming */
  onToken?: (token: string, ctx: TCtx) => void;
  
  /** Called when streaming completes */
  onComplete?: (response: LLMResponse, ctx: TCtx) => void;
  
  // Retry/timeout
  /** Number of retries on failure */
  retries?: number;
  
  /** Delay between retries in ms */
  retryDelayMs?: number;
  
  /** Request timeout in ms */
  timeoutMs?: number;
  
  // Storage
  /** Path in context to store the response */
  responseStorePath?: string;
  
  // Request/response transformation
  /** Transform messages before sending */
  transformRequest?: (messages: ChatMessage[], ctx: TCtx) => ChatMessage[];
  
  /** Transform response content after receiving */
  transformResponse?: (content: string, ctx: TCtx) => unknown;
  
  /** Validate response (return true or error message) */
  validateResponse?: (response: LLMResponse, ctx: TCtx) => boolean | string;
  
  // Cancellation
  /** Abort signal for cancellation */
  signal?: AbortSignal;
}

/**
 * Combined config for LLM nodes.
 * Merges request fields with runtime options and provider config.
 */
export interface LLMNodeConfig<TCtx extends Ctx = Ctx> extends LLMRuntimeOptions<TCtx>, ProviderConfig {
  /** Model identifier */
  model?: string;
  
  /** Chat messages */
  messages?: ChatMessage[];
  
  // Generation parameters
  temperature?: number;
  maxTokens?: number;
  topP?: number;
  frequencyPenalty?: number;
  presencePenalty?: number;
  stop?: string | string[];
  seed?: number;
  
  // Tool calling
  tools?: ToolDefinition[];
  toolChoice?: 'auto' | 'none' | 'required' | { name: string };
  
  // Structured output
  responseFormat?: ResponseFormat;
}

// ============================================================================
// LLM Node Definition (Runtime - depends on NodeDef)
// ============================================================================

/**
 * LLM Node definition for graph builders.
 * 
 * This is a runtime/node-pack type, NOT a contract.
 * It depends on NodeDef which adapters shouldn't need.
 */
export type LLMNode<TCtx extends Ctx = Ctx> = NodeDef<TCtx> & {
  meta?: {
    llm?: LLMNodeConfig<TCtx>;
  } & Record<string, unknown>;
};

// ============================================================================
// Execution Metadata (Runtime)
// ============================================================================

/**
 * Metadata about an LLM execution.
 * Collected by the runtime, not part of the adapter contract.
 */
export interface LLMExecutionMetadata {
  /** Provider that handled the request */
  provider: string;
  
  /** Model used */
  model: string;
  
  /** Token usage */
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  
  /** Execution duration in ms */
  duration: number;
  
  /** Whether execution succeeded */
  success: boolean;
  
  /** Number of attempts (including retries) */
  attempts: number;
  
  /** Provider request ID */
  requestId?: string;
}

// ============================================================================
// Provider Configuration (Runtime)
// ============================================================================

/**
 * Provider-specific configuration.
 * Adapters use this for auth and endpoint config.
 */
export interface ProviderConfig {
  /** API key */
  apiKey?: string;
  
  /** Path in context to get API key */
  apiKeyPath?: string;
  
  /** Base URL override */
  baseUrl?: string;
  
  /** Additional headers */
  headers?: Record<string, string>;
  
  /** Organization ID (for OpenAI) */
  organization?: string;
}
