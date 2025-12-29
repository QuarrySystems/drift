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
 * MCG AI Core Helpers
 * 
 * Convenience functions for building LLM configurations.
 */

import type { 
  LLMRequest, 
  ChatMessage, 
  ToolDefinition, 
  ResponseFormat, 
  MCGJsonSchema 
} from './types';
import type { LLMNodeConfig } from './runtime-types';

// ============================================================================
// Chat Completion Helpers
// ============================================================================

/**
 * Create a chat completion configuration.
 * 
 * @example
 * chatCompletion({
 *   model: 'gpt-4o',
 *   systemPrompt: 'You are a helpful assistant.',
 *   userPrompt: 'Hello!'
 * })
 */
export function chatCompletion(config: LLMNodeConfig): LLMNodeConfig {
  return {
    ...config,
  };
}

/**
 * Create a simple prompt configuration.
 * 
 * @example
 * prompt('gpt-4o', 'What is 2+2?')
 */
export function prompt(model: string, userPrompt: string, systemPrompt?: string): LLMNodeConfig {
  return {
    model,
    userPrompt,
    systemPrompt,
  };
}

/**
 * Create a configuration that reads the user prompt from context.
 * 
 * @example
 * promptFromPath('gpt-4o', 'data.userInput', 'You are a helpful assistant.')
 */
export function promptFromPath(model: string, userPromptPath: string, systemPrompt?: string): LLMNodeConfig {
  return {
    model,
    userPromptPath,
    systemPrompt,
  };
}

// ============================================================================
// Configuration Modifiers
// ============================================================================

/**
 * Add a system prompt to the configuration.
 */
export function withSystemPrompt(config: LLMNodeConfig, systemPrompt: string): LLMNodeConfig {
  return {
    ...config,
    systemPrompt,
  };
}

/**
 * Add messages to the configuration.
 */
export function withMessages(config: LLMNodeConfig, messages: ChatMessage[]): LLMNodeConfig {
  return {
    ...config,
    messages: [...(config.messages || []), ...messages],
  };
}

/**
 * Set the temperature (creativity) of the response.
 */
export function withTemperature(config: LLMNodeConfig, temperature: number): LLMNodeConfig {
  return {
    ...config,
    temperature,
  };
}

/**
 * Set max tokens for the response.
 */
export function withMaxTokens(config: LLMNodeConfig, maxTokens: number): LLMNodeConfig {
  return {
    ...config,
    maxTokens,
  };
}

/**
 * Configure retry behavior.
 */
export function withRetry(config: LLMNodeConfig, retries: number = 3, retryDelayMs: number = 1000): LLMNodeConfig {
  return {
    ...config,
    retries,
    retryDelayMs,
  };
}

/**
 * Configure timeout.
 */
export function withTimeout(config: LLMNodeConfig, timeoutMs: number): LLMNodeConfig {
  return {
    ...config,
    timeoutMs,
  };
}

/**
 * Set a custom response storage path.
 */
export function withStorePath(config: LLMNodeConfig, responseStorePath: string): LLMNodeConfig {
  return {
    ...config,
    responseStorePath,
  };
}

// ============================================================================
// Temperature Presets
// ============================================================================

/**
 * Set temperature for creative responses (1.0).
 */
export function creative(config: LLMNodeConfig): LLMNodeConfig {
  return withTemperature(config, 1.0);
}

/**
 * Set temperature for balanced responses (0.7).
 */
export function balanced(config: LLMNodeConfig): LLMNodeConfig {
  return withTemperature(config, 0.7);
}

/**
 * Set temperature for precise/deterministic responses (0.2).
 */
export function precise(config: LLMNodeConfig): LLMNodeConfig {
  return withTemperature(config, 0.2);
}

/**
 * Set temperature for fully deterministic responses (0.0).
 */
export function deterministic(config: LLMNodeConfig): LLMNodeConfig {
  return withTemperature(config, 0.0);
}

// ============================================================================
// Structured Output Helpers
// ============================================================================

/**
 * Configure JSON object response format.
 */
export function withJsonResponse(config: LLMNodeConfig): LLMNodeConfig {
  return {
    ...config,
    responseFormat: { type: 'json' },
  };
}

/**
 * Configure JSON schema response format for structured output.
 * 
 * @example
 * withJsonSchema(config, 'UserInfo', {
 *   type: 'object',
 *   properties: {
 *     name: { type: 'string' },
 *     age: { type: 'number' }
 *   },
 *   required: ['name', 'age']
 * })
 */
export function withJsonSchema(
  config: LLMNodeConfig, 
  name: string, 
  schema: MCGJsonSchema,
  strict: boolean = true
): LLMNodeConfig {
  return {
    ...config,
    responseFormat: {
      type: 'json_schema',
      name,
      schema,
      strict,
    },
  };
}

// ============================================================================
// Tool/Function Calling Helpers
// ============================================================================

/**
 * Add tools (function definitions) to the configuration.
 */
export function withTools(
  config: LLMNodeConfig, 
  tools: ToolDefinition[],
  toolChoice?: LLMNodeConfig['toolChoice']
): LLMNodeConfig {
  return {
    ...config,
    tools,
    toolChoice: toolChoice ?? 'auto',
  };
}

/**
 * Create a tool definition (provider-agnostic).
 * 
 * @example
 * tool('get_weather', 'Get the current weather', {
 *   type: 'object',
 *   properties: {
 *     location: { type: 'string', description: 'City name' }
 *   },
 *   required: ['location']
 * })
 */
export function tool(
  name: string, 
  description: string, 
  inputSchema: MCGJsonSchema,
  strict: boolean = true
): ToolDefinition {
  return {
    name,
    description,
    inputSchema,
    strict,
  };
}

// ============================================================================
// API Configuration Helpers
// ============================================================================

/**
 * Set the API key directly.
 */
export function withApiKey(config: LLMNodeConfig, apiKey: string): LLMNodeConfig {
  return {
    ...config,
    apiKey,
  };
}

/**
 * Set the API key from a context path.
 * 
 * @example
 * withApiKeyPath(config, 'global.openaiKey')
 */
export function withApiKeyPath(config: LLMNodeConfig, apiKeyPath: string): LLMNodeConfig {
  return {
    ...config,
    apiKeyPath,
  };
}

/**
 * Set a custom base URL (for Azure OpenAI, proxies, etc.).
 */
export function withBaseUrl(config: LLMNodeConfig, baseUrl: string): LLMNodeConfig {
  return {
    ...config,
    baseUrl,
  };
}

// ============================================================================
// Streaming Helpers
// ============================================================================

/**
 * Enable streaming with optional token callback.
 */
export function withStreaming(
  config: LLMNodeConfig, 
  onToken?: (token: string) => void
): LLMNodeConfig {
  return {
    ...config,
    stream: true,
    onToken,
  };
}

// ============================================================================
// Transformation Helpers
// ============================================================================

/**
 * Add a response transformation function.
 */
export function withTransform(
  config: LLMNodeConfig,
  transformResponse: (content: string, ctx: any) => unknown
): LLMNodeConfig {
  return {
    ...config,
    transformResponse,
  };
}

/**
 * Add a response validation function.
 */
export function withValidation(
  config: LLMNodeConfig,
  validateResponse: (response: any, ctx: any) => boolean | string
): LLMNodeConfig {
  return {
    ...config,
    validateResponse,
  };
}
