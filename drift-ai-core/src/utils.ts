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
 * MCG AI Core Utilities
 * 
 * Shared utility functions for all MCG AI provider plugins.
 */

import type { AnyCtx, ChatMessage } from './types';
import type { LLMNodeConfig } from './runtime-types';

// ============================================================================
// Template Resolution
// ============================================================================

/**
 * Resolve template variables in a string using context data.
 * Supports ${path.to.value} syntax.
 * 
 * @example
 * resolveTemplate("Hello ${data.name}", ctx) // "Hello John"
 */
export function resolveTemplate(template: string, ctx: AnyCtx): string {
  return template.replace(/\$\{([^}]+)\}/g, (_, path) => {
    const value = getNestedValue(ctx, path.trim());
    return value != null ? String(value) : '';
  });
}

/**
 * Get nested value from object using dot notation.
 * 
 * @example
 * getNestedValue(ctx, "data.user.name") // "John"
 */
export function getNestedValue(obj: any, path: string): unknown {
  const segments = path.split('.');
  let current = obj;
  for (const seg of segments) {
    if (current == null) return undefined;
    current = current[seg];
  }
  return current;
}

/**
 * Set nested value in object using dot notation.
 * Creates intermediate objects as needed.
 * 
 * @example
 * setNestedValue(ctx, "data.llm.response", value)
 */
export function setNestedValue(obj: any, path: string, value: unknown): void {
  const segments = path.split('.');
  let current = obj;
  
  for (let i = 0; i < segments.length - 1; i++) {
    const seg = segments[i];
    if (current[seg] == null) {
      current[seg] = {};
    }
    current = current[seg];
  }
  
  current[segments[segments.length - 1]] = value;
}

// ============================================================================
// Message Building
// ============================================================================

/**
 * Build the messages array from LLMConfig.
 * Handles systemPrompt, userPrompt, userPromptPath, messagesPath, and messages.
 */
export function buildMessages(config: LLMNodeConfig, ctx: AnyCtx): ChatMessage[] {
  const messages: ChatMessage[] = [];
  
  // Start with messages from path if specified
  if (config.messagesPath) {
    const pathMessages = getNestedValue(ctx, config.messagesPath);
    if (Array.isArray(pathMessages)) {
      messages.push(...pathMessages);
    }
  }
  
  // Add explicit messages
  if (config.messages) {
    messages.push(...config.messages);
  }
  
  // Prepend system prompt if specified and not already present
  if (config.systemPrompt) {
    const hasSystem = messages.some(m => m.role === 'system');
    if (!hasSystem) {
      messages.unshift({
        role: 'system',
        content: resolveTemplate(config.systemPrompt, ctx)
      });
    }
  }
  
  // Append user prompt if specified
  if (config.userPrompt) {
    messages.push({
      role: 'user',
      content: resolveTemplate(config.userPrompt, ctx)
    });
  }
  
  // Append user prompt from path if specified
  if (config.userPromptPath) {
    const userContent = getNestedValue(ctx, config.userPromptPath);
    if (userContent != null) {
      messages.push({
        role: 'user',
        content: String(userContent)
      });
    }
  }
  
  // Resolve any template variables in message content
  return messages.map(msg => ({
    ...msg,
    content: msg.content ? resolveTemplate(msg.content, ctx) : undefined
  }));
}

// ============================================================================
// Retry Logic
// ============================================================================

/**
 * Sleep for specified milliseconds.
 */
export function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Execute a function with retry logic.
 */
export async function executeWithRetry<T>(
  fn: () => Promise<T>,
  options: {
    retries?: number;
    retryDelayMs?: number;
    shouldRetry?: (error: unknown) => boolean;
    onRetry?: (error: unknown, attempt: number) => void;
  } = {}
): Promise<{ result: T; attempts: number }> {
  const { 
    retries = 0, 
    retryDelayMs = 1000,
    shouldRetry = () => true,
    onRetry
  } = options;
  
  let lastError: unknown;
  let attempt = 0;
  
  while (attempt <= retries) {
    try {
      const result = await fn();
      return { result, attempts: attempt + 1 };
    } catch (error) {
      lastError = error;
      
      if (attempt < retries && shouldRetry(error)) {
        onRetry?.(error, attempt + 1);
        await sleep(retryDelayMs * Math.pow(2, attempt)); // Exponential backoff
        attempt++;
      } else {
        break;
      }
    }
  }
  
  throw lastError;
}

// ============================================================================
// Timeout
// ============================================================================

/**
 * Execute a promise with a timeout.
 */
export async function executeWithTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  message = 'Operation timed out'
): Promise<T> {
  let timeoutId: NodeJS.Timeout;
  
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error(message)), timeoutMs);
  });
  
  try {
    const result = await Promise.race([promise, timeoutPromise]);
    clearTimeout(timeoutId!);
    return result;
  } catch (error) {
    clearTimeout(timeoutId!);
    throw error;
  }
}

// ============================================================================
// API Key Resolution
// ============================================================================

/**
 * Resolve API key from config, context path, or environment.
 */
export function resolveApiKey(
  config: { apiKey?: string; apiKeyPath?: string },
  ctx: AnyCtx,
  envVar?: string
): string | undefined {
  // Direct API key
  if (config.apiKey) {
    return resolveTemplate(config.apiKey, ctx);
  }
  
  // API key from context path
  if (config.apiKeyPath) {
    const key = getNestedValue(ctx, config.apiKeyPath);
    if (typeof key === 'string') {
      return key;
    }
  }
  
  // Environment variable
  if (envVar && typeof process !== 'undefined' && process.env) {
    return process.env[envVar];
  }
  
  return undefined;
}

// ============================================================================
// JSON Parsing
// ============================================================================

/**
 * Safely parse JSON, returning undefined on failure.
 */
export function safeJsonParse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/**
 * Extract JSON from a string that may contain markdown code blocks.
 */
export function extractJson(text: string): unknown {
  // Try direct parse first
  const direct = safeJsonParse(text);
  if (direct !== undefined) return direct;
  
  // Try to extract from markdown code block
  const codeBlockMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (codeBlockMatch) {
    const extracted = safeJsonParse(codeBlockMatch[1].trim());
    if (extracted !== undefined) return extracted;
  }
  
  // Try to find JSON object or array
  const jsonMatch = text.match(/(\{[\s\S]*\}|\[[\s\S]*\])/);
  if (jsonMatch) {
    return safeJsonParse(jsonMatch[1]);
  }
  
  return undefined;
}
