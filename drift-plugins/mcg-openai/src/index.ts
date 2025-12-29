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
 * MCG OpenAI Plugin
 * 
 * OpenAI provider implementation for MCG AI.
 * Supports GPT-4o, GPT-4o-mini, GPT-4-turbo, GPT-3.5-turbo, and embeddings.
 * 
 * @packageDocumentation
 */

import { Plugin } from "@quarry-systems/drift-core";
import type {
  AnyCtx,
  LLMAdapter,
  LLMAdapterContext,
  LLMAdapterResult,
  LLMRequest,
  ChatMessage,
  ToolDefinition,
  ToolCall,
  EmbeddingAdapter,
  EmbeddingRequest,
  EmbeddingResult,
  LLMStreamEvent,
} from "@quarry-systems/drift-contracts";
import {
  registerAdapter,
  mcgAICorePlugin,
  llmnode,
} from "@quarry-systems/drift-ai-core";
import type {
  LLMNodeConfig,
  LLMNode,
  ProviderConfig,
} from "@quarry-systems/drift-ai-core";

// ============================================================================
// OpenAI API Types
// ============================================================================

interface OpenAIMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  name?: string;
  tool_call_id?: string;
  tool_calls?: OpenAIToolCall[];
}

interface OpenAIToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string;
  };
}

interface OpenAIRequest {
  model: string;
  messages: OpenAIMessage[];
  temperature?: number;
  max_tokens?: number;
  top_p?: number;
  frequency_penalty?: number;
  presence_penalty?: number;
  stop?: string | string[];
  seed?: number;
  response_format?: { type: 'text' | 'json_object' } | { type: 'json_schema'; json_schema: object };
  tools?: OpenAITool[];
  tool_choice?: 'auto' | 'none' | 'required' | { type: 'function'; function: { name: string } };
  stream?: boolean;
}

interface OpenAITool {
  type: 'function';
  function: {
    name: string;
    description?: string;
    parameters?: object;
    strict?: boolean;
  };
}

interface OpenAIResponse {
  id: string;
  object: string;
  created: number;
  model: string;
  choices: OpenAIChoice[];
  usage: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

interface OpenAIChoice {
  index: number;
  message: OpenAIMessage;
  finish_reason: 'stop' | 'length' | 'tool_calls' | 'content_filter' | null;
}

interface OpenAIEmbeddingResponse {
  object: string;
  data: Array<{
    object: string;
    index: number;
    embedding: number[];
  }>;
  model: string;
  usage: {
    prompt_tokens: number;
    total_tokens: number;
  };
}

// ============================================================================
// OpenAI Adapter Configuration
// ============================================================================

/**
 * OpenAI-specific configuration.
 * Set this before using the adapter.
 */
export interface OpenAIConfig extends ProviderConfig {
  /** OpenAI organization ID */
  organization?: string;
}

let openaiConfig: OpenAIConfig = {};

/**
 * Configure the OpenAI adapter.
 */
export function configureOpenAI(config: OpenAIConfig): void {
  openaiConfig = { ...openaiConfig, ...config };
}

// ============================================================================
// OpenAI Adapter Implementation
// ============================================================================

class OpenAIAdapter implements LLMAdapter {
  name = 'openai';

  async chat(context: LLMAdapterContext): Promise<LLMAdapterResult> {
    const { request, signal } = context;

    // Get API key from adapter config or environment
    const apiKey = openaiConfig.apiKey || process.env.OPENAI_API_KEY;
    if (!apiKey) {
      throw new Error(
        'OpenAI API key not found. Call configureOpenAI({ apiKey }) or set OPENAI_API_KEY environment variable.'
      );
    }

    // Build request URL
    const baseUrl = openaiConfig.baseUrl || 'https://api.openai.com/v1';
    const url = `${baseUrl}/chat/completions`;

    // Map provider-agnostic messages to OpenAI format
    const openaiMessages: OpenAIMessage[] = request.messages.map((msg: ChatMessage) => {
      const openaiMsg: OpenAIMessage = {
        role: msg.role,
        content: msg.content ?? null,
        name: msg.name,
        tool_call_id: msg.toolCallId,
      };
      
      // Map tool calls from provider-agnostic to OpenAI format
      if (msg.toolCalls) {
        openaiMsg.tool_calls = msg.toolCalls.map((tc: ToolCall) => ({
          id: tc.id,
          type: 'function' as const,
          function: {
            name: tc.name,
            arguments: tc.rawArguments ?? JSON.stringify(tc.arguments),
          },
        }));
      }
      
      return openaiMsg;
    });

    const requestBody: OpenAIRequest = {
      model: request.model,
      messages: openaiMessages,
      temperature: request.temperature,
      max_tokens: request.maxTokens,
      top_p: request.topP,
      frequency_penalty: request.frequencyPenalty,
      presence_penalty: request.presencePenalty,
      stop: request.stop,
      seed: request.seed,
      stream: false,
    };

    // Map provider-agnostic response format to OpenAI format
    if (request.responseFormat) {
      if (request.responseFormat.type === 'json') {
        requestBody.response_format = { type: 'json_object' };
      } else if (request.responseFormat.type === 'text') {
        requestBody.response_format = { type: 'text' };
      } else if (request.responseFormat.type === 'json_schema') {
        requestBody.response_format = {
          type: 'json_schema',
          json_schema: {
            name: request.responseFormat.name,
            schema: request.responseFormat.schema,
            strict: request.responseFormat.strict,
          },
        };
      }
    }

    // Map provider-agnostic tools to OpenAI format
    if (request.tools && request.tools.length > 0) {
      requestBody.tools = request.tools.map((tool: ToolDefinition) => ({
        type: 'function' as const,
        function: {
          name: tool.name,
          description: tool.description,
          parameters: tool.inputSchema,
          strict: tool.strict,
        },
      }));
      
      // Map toolChoice
      if (request.toolChoice) {
        if (typeof request.toolChoice === 'string') {
          requestBody.tool_choice = request.toolChoice;
        } else if ('name' in request.toolChoice) {
          requestBody.tool_choice = {
            type: 'function',
            function: { name: request.toolChoice.name },
          };
        }
      }
    }

    // Remove undefined values
    const cleanedBody = JSON.parse(JSON.stringify(requestBody));

    // Build headers
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
      ...openaiConfig.headers,
    };
    if (openaiConfig.organization) {
      headers['OpenAI-Organization'] = openaiConfig.organization;
    }

    // Make request
    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(cleanedBody),
      signal,
    });

    if (!response.ok) {
      const errorBody = await response.text();
      let errorMessage = `OpenAI API error: ${response.status} ${response.statusText}`;
      try {
        const errorJson = JSON.parse(errorBody);
        if (errorJson.error?.message) {
          errorMessage = `OpenAI API error: ${errorJson.error.message}`;
        }
      } catch {
        // Use default error message
      }
      throw new Error(errorMessage);
    }

    const data = await response.json() as OpenAIResponse;
    const choice = data.choices[0];

    // Map OpenAI tool calls to provider-agnostic format
    let toolCalls: ToolCall[] | undefined;
    if (choice.message.tool_calls) {
      toolCalls = choice.message.tool_calls.map(tc => {
        let parsedArgs: unknown;
        try {
          parsedArgs = JSON.parse(tc.function.arguments);
        } catch {
          parsedArgs = tc.function.arguments;
        }
        return {
          id: tc.id,
          name: tc.function.name,
          arguments: parsedArgs,
          rawArguments: tc.function.arguments,
        };
      });
    }

    return {
      response: {
        content: choice.message.content,
        role: choice.message.role,
        finishReason: choice.finish_reason,
        toolCalls,
      },
      usage: {
        promptTokens: data.usage.prompt_tokens,
        completionTokens: data.usage.completion_tokens,
        totalTokens: data.usage.total_tokens,
      },
      requestId: data.id,
      raw: data,
    };
  }

  async *chatStream(context: LLMAdapterContext): AsyncIterable<LLMStreamEvent> {
    // TODO: Implement streaming
    const result = await this.chat(context);
    if (result.response.content) {
      yield { type: 'text_delta', text: result.response.content };
    }
    yield { 
      type: 'done', 
      response: result.response, 
      usage: result.usage, 
      requestId: result.requestId 
    };
  }
}

// Create singleton adapter instance
const openaiAdapter = new OpenAIAdapter();

// ============================================================================
// OpenAI Embedding Adapter Implementation
// ============================================================================

class OpenAIEmbeddingAdapter implements EmbeddingAdapter {
  name = 'openai';

  async embed(request: EmbeddingRequest): Promise<EmbeddingResult> {
    // Get API key from adapter config or environment
    const apiKey = openaiConfig.apiKey || process.env.OPENAI_API_KEY;
    if (!apiKey) {
      throw new Error(
        'OpenAI API key not found. Call configureOpenAI({ apiKey }) or set OPENAI_API_KEY environment variable.'
      );
    }

    // Build request URL
    const baseUrl = openaiConfig.baseUrl || 'https://api.openai.com/v1';
    const url = `${baseUrl}/embeddings`;

    // Normalize input to array
    const input = Array.isArray(request.input) ? request.input : [request.input];

    const requestBody: Record<string, unknown> = {
      model: request.model || 'text-embedding-3-small',
      input,
    };

    if (request.dimensions) {
      requestBody.dimensions = request.dimensions;
    }

    // Build headers
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
      ...openaiConfig.headers,
    };
    if (openaiConfig.organization) {
      headers['OpenAI-Organization'] = openaiConfig.organization;
    }

    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`OpenAI API error: ${response.status} ${errorText}`);
    }

    const data = await response.json() as OpenAIEmbeddingResponse;

    // Sort by index to ensure correct order
    const sortedData = [...data.data].sort((a, b) => a.index - b.index);

    return {
      embeddings: sortedData.map(d => d.embedding),
      model: data.model,
      usage: {
        promptTokens: data.usage.prompt_tokens,
        totalTokens: data.usage.total_tokens,
      },
    };
  }
}

// Create singleton embedding adapter instance
const openaiEmbeddingAdapter = new OpenAIEmbeddingAdapter();

// ============================================================================
// Registration Function
// ============================================================================

/**
 * Register the OpenAI adapter with mcg-ai-core.
 * Call this before using the mcgOpenAIPlugin or creating LLM nodes.
 * 
 * @example
 * ```typescript
 * import { registerOpenAIAdapter } from '@quarry-systems/mcg-openai';
 * registerOpenAIAdapter();
 * ```
 */
export function registerOpenAIAdapter(): void {
  registerAdapter(openaiAdapter);
}

// Auto-register on import
registerOpenAIAdapter();

// ============================================================================
// OpenAI-Specific Helper Functions
// ============================================================================

/**
 * Create a GPT-4o chat completion configuration.
 */
export function gpt4o(options: Partial<LLMNodeConfig> = {}): LLMNodeConfig {
  return {
    provider: 'openai',
    model: 'gpt-4o',
    ...options,
  };
}

/**
 * Create a GPT-4o-mini chat completion configuration.
 */
export function gpt4oMini(options: Partial<LLMNodeConfig> = {}): LLMNodeConfig {
  return {
    provider: 'openai',
    model: 'gpt-4o-mini',
    ...options,
  };
}

/**
 * Create a GPT-4-turbo chat completion configuration.
 */
export function gpt4Turbo(options: Partial<LLMNodeConfig> = {}): LLMNodeConfig {
  return {
    provider: 'openai',
    model: 'gpt-4-turbo',
    ...options,
  };
}

/**
 * Create a GPT-3.5-turbo chat completion configuration.
 */
export function gpt35Turbo(options: Partial<LLMNodeConfig> = {}): LLMNodeConfig {
  return {
    provider: 'openai',
    model: 'gpt-3.5-turbo',
    ...options,
  };
}

/**
 * Create an OpenAI chat completion with custom model.
 */
export function openaiChat(model: string, options: Partial<LLMNodeConfig> = {}): LLMNodeConfig {
  return {
    provider: 'openai',
    model,
    ...options,
  };
}

/** Embedding config without required input field (added at call time) */
type EmbeddingConfig = Omit<EmbeddingRequest, 'input'> & { input?: string | string[] };

/**
 * Create an embedding configuration for text-embedding-3-small.
 */
export function embeddingSmall(options: Partial<EmbeddingConfig> = {}): EmbeddingConfig {
  return {
    model: 'text-embedding-3-small',
    ...options,
  };
}

/**
 * Create an embedding configuration for text-embedding-3-large.
 */
export function embeddingLarge(options: Partial<EmbeddingConfig> = {}): EmbeddingConfig {
  return {
    model: 'text-embedding-3-large',
    ...options,
  };
}

// ============================================================================
// Re-exports from contracts (for convenience)
// ============================================================================

export type {
  AnyCtx,
  LLMAdapter,
  LLMAdapterContext,
  LLMAdapterResult,
  LLMRequest,
  LLMResponse,
  ChatMessage,
  ToolDefinition,
  ToolCall,
  EmbeddingAdapter,
  EmbeddingRequest,
  EmbeddingResult,
} from "@quarry-systems/drift-contracts";

/**
 * Get the OpenAI embedding adapter instance.
 * 
 * @example
 * ```typescript
 * import { getOpenAIEmbeddingAdapter, embeddingSmall } from '@quarry-systems/mcg-openai';
 * 
 * const embedder = getOpenAIEmbeddingAdapter();
 * const result = await embedder.embed({
 *   ...embeddingSmall(),
 *   input: ['Hello world', 'How are you?']
 * });
 * console.log(result.embeddings); // [[0.1, 0.2, ...], [0.3, 0.4, ...]]
 * ```
 */
export function getOpenAIEmbeddingAdapter(): EmbeddingAdapter {
  return openaiEmbeddingAdapter;
}

// ============================================================================
// Re-exports from mcg-ai-core
// ============================================================================

export {
  // Runtime types
  LLMNodeConfig,
  LLMNode,
  
  // Helpers from core
  chatCompletion,
  prompt,
  promptFromPath,
  withSystemPrompt,
  withMessages,
  withTemperature,
  withMaxTokens,
  withRetry,
  withTimeout,
  withStorePath,
  creative,
  balanced,
  precise,
  deterministic,
  withJsonResponse,
  withJsonSchema,
  withTools,
  tool,
  withApiKey,
  withApiKeyPath,
  withBaseUrl,
  withStreaming,
  withTransform,
  withValidation,
  createLLMAction,
  
  // Core plugin
  mcgAICorePlugin,
  llmnode,
} from "@quarry-systems/drift-ai-core";

// ============================================================================
// Plugin Export
// ============================================================================

/**
 * MCG OpenAI Plugin
 * 
 * Register this plugin to enable OpenAI LLM nodes.
 * The OpenAI adapter is automatically registered on import.
 * 
 * @example
 * ```typescript
 * import { mcgOpenAIPlugin, gpt4o } from '@quarry-systems/mcg-openai';
 * 
 * const graph = new ManagedCyclicGraph()
 *   .use(mcgOpenAIPlugin)
 *   .node('chat', {
 *     type: 'llmnode',
 *     meta: {
 *       llm: gpt4o({
 *         systemPrompt: 'You are a helpful assistant.',
 *         userPromptPath: 'data.userInput'
 *       })
 *     }
 *   })
 *   .build();
 * ```
 */
export const mcgOpenAIPlugin: Plugin<AnyCtx, LLMNode> = {
  nodes: {
    llmnode,
  },
};

export default mcgOpenAIPlugin;
