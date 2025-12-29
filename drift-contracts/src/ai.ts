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
 * AI/LLM Contract Types
 * 
 * Stable, provider-agnostic types for LLM interactions.
 * 
 * This file contains ONLY contract types:
 * - Message types (ChatMessage, ToolCall, ToolDefinition)
 * - Request/Response types (LLMRequest, LLMResponse)
 * - Adapter interface (LLMAdapter)
 * 
 * Runtime helpers, transforms, callbacks, and node definitions
 * belong in mcg-ai-core, NOT here.
 */

// ============================================================================
// JSON Schema (Provider-Agnostic)
// ============================================================================

/**
 * Pragmatic JSON Schema subset with escape hatch.
 * 
 * Named MCGJsonSchema to set expectations - this is not full JSON Schema
 * compliance, but covers common use cases with an index signature for
 * additional properties when needed.
 */
export interface MCGJsonSchema {
  type: string;
  properties?: Record<string, MCGJsonSchema>;
  required?: string[];
  items?: MCGJsonSchema;
  enum?: string[];
  description?: string;
  additionalProperties?: boolean | MCGJsonSchema;
  [key: string]: unknown;
}

/** @deprecated Use MCGJsonSchema instead */
export type JsonSchema = MCGJsonSchema;

// ============================================================================
// Tool Definitions (Provider-Agnostic)
// ============================================================================

/**
 * Provider-agnostic tool definition.
 * 
 * Adapters map this to provider-specific formats:
 * - OpenAI: { type: 'function', function: { name, description, parameters, strict } }
 * - Anthropic: { name, description, input_schema }
 */
export interface ToolDefinition {
  /** Tool name (function name) */
  name: string;
  
  /** Human-readable description */
  description?: string;
  
  /** JSON Schema for input parameters */
  inputSchema?: MCGJsonSchema;
  
  /** If true, reject unknown fields at runtime */
  strict?: boolean;
}

/**
 * Provider-agnostic tool call result.
 * 
 * Adapters parse provider-specific formats into this shape.
 */
export interface ToolCall {
  /** Unique ID for this tool call */
  id: string;
  
  /** Tool/function name */
  name: string;
  
  /** Parsed arguments (adapters parse JSON) */
  arguments: unknown;
  
  /** Raw arguments string for debugging */
  rawArguments?: string;
}

// ============================================================================
// Message Types (Provider-Agnostic)
// ============================================================================

export type MessageRole = 'system' | 'user' | 'assistant' | 'tool';

/**
 * Provider-agnostic chat message.
 */
export interface ChatMessage {
  /** Message role */
  role: MessageRole;
  
  /** Text content (optional for tool messages) */
  content?: string;
  
  /** Optional name for multi-participant chats */
  name?: string;
  
  /** Tool call ID this message responds to (for tool role) */
  toolCallId?: string;
  
  /** Tool calls requested by assistant */
  toolCalls?: ToolCall[];
  
  /** Structured tool result (for tool role messages) */
  toolResult?: unknown;
}

// ============================================================================
// Response Format (Provider-Agnostic)
// ============================================================================

/**
 * Provider-agnostic response format.
 * Adapters map to provider-specific formats.
 */
export type ResponseFormat = 
  | { type: 'text' }
  | { type: 'json' }
  | { type: 'json_schema'; name: string; schema: MCGJsonSchema; strict?: boolean };

// ============================================================================
// LLM Request (Contract - what goes to the model)
// ============================================================================

/**
 * Provider-agnostic LLM request.
 * 
 * Contains ONLY the data needed to make a request to any LLM.
 * No runtime helpers, no callbacks, no provider secrets.
 */
export interface LLMRequest {
  /** Model identifier */
  model: string;
  
  /** Chat messages */
  messages: ChatMessage[];
  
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
// LLM Response (Contract - what comes back from the model)
// ============================================================================

/**
 * Provider-agnostic finish reason.
 */
export type FinishReason = 'stop' | 'length' | 'tool_calls' | 'content_filter' | 'error' | string;

/**
 * Provider-agnostic LLM response.
 */
export interface LLMResponse {
  /** The generated content */
  content: string | null;
  
  /** Role of the response (usually 'assistant') */
  role: MessageRole;
  
  /** Reason the generation stopped */
  finishReason: FinishReason | null;
  
  /** Tool calls if any */
  toolCalls?: ToolCall[];
  
  /** Parsed JSON if responseFormat was json */
  parsed?: unknown;
}

/**
 * Token usage statistics.
 */
export interface LLMUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

/**
 * LLM error information.
 */
export interface LLMError {
  /** Error message */
  message: string;
  
  /** Error code (provider-specific or MCG code) */
  code?: string;
  
  /** HTTP status if applicable */
  status?: number;
  
  /** Whether this error is retryable */
  retryable?: boolean;
}

// ============================================================================
// Streaming Types (Provider-Agnostic)
// ============================================================================

/**
 * Stream event union for type-safe streaming.
 */
export type LLMStreamEvent =
  | { type: 'text_delta'; text: string }
  | { type: 'tool_call'; call: ToolCall }
  | { type: 'done'; response?: LLMResponse; usage?: LLMUsage; requestId?: string }
  | { type: 'error'; error: LLMError };

// ============================================================================
// Adapter Interface (Contract)
// ============================================================================

/**
 * Context passed to adapters.
 * Contains the built request - adapters don't need runtime context.
 */
export interface LLMAdapterContext {
  /** The built request to send */
  request: LLMRequest;
  
  /** Abort signal for cancellation */
  signal?: AbortSignal;
}

/**
 * Result from adapter chat call.
 */
export interface LLMAdapterResult {
  /** The response */
  response: LLMResponse;
  
  /** Usage statistics (optional - some providers don't return this) */
  usage?: LLMUsage;
  
  /** Provider request ID for debugging */
  requestId?: string;
  
  /** Raw provider response for debugging */
  raw?: unknown;
}

/**
 * Adapter interface that provider plugins must implement.
 * 
 * Adapters are responsible for:
 * - Mapping LLMRequest to provider-specific format
 * - Making the API call (with their own auth/baseUrl config)
 * - Mapping provider response back to LLMResponse
 * 
 * Adapters should NOT depend on NodeDef or graph types.
 */
export interface LLMAdapter {
  /** Provider name (e.g., 'openai', 'anthropic') */
  name: string;
  
  /** Execute a chat completion request */
  chat(context: LLMAdapterContext): Promise<LLMAdapterResult>;
  
  /** Execute a streaming chat completion (optional) */
  chatStream?(context: LLMAdapterContext): AsyncIterable<LLMStreamEvent>;
}

// ============================================================================
// Embedding Types (Contract)
// ============================================================================

/**
 * Provider-agnostic embedding request.
 */
export interface EmbeddingRequest {
  /** Model identifier */
  model: string;
  
  /** Input text(s) to embed */
  input: string | string[];
  
  /** Output dimensions (if model supports it) */
  dimensions?: number;
}

/**
 * Provider-agnostic embedding result.
 */
export interface EmbeddingResult {
  /** Embedding vectors */
  embeddings: number[][];
  
  /** Model used */
  model: string;
  
  /** Usage statistics */
  usage?: {
    promptTokens: number;
    totalTokens: number;
  };
}

/**
 * Embedding adapter interface.
 */
export interface EmbeddingAdapter {
  /** Provider name */
  name: string;
  
  /** Generate embeddings */
  embed(request: EmbeddingRequest): Promise<EmbeddingResult>;
}

// ============================================================================
// Deprecated Aliases (for backward compatibility)
// ============================================================================

/** @deprecated Use LLMRequest instead */
export type LLMConfig = LLMRequest;

/** @deprecated Use EmbeddingRequest instead */
export type EmbeddingConfig = EmbeddingRequest;
