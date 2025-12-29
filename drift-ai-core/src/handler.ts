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
 * MCG AI Core Handler
 * 
 * The main llmnode handler that delegates to registered adapters.
 */

import { NodeHandler, propose } from "@quarry-systems/drift-core";
import type { LLMRequest, LLMResponse, ChatMessage } from '@quarry-systems/drift-contracts';
import {
  AnyCtx,
  getAdapter,
  listAdapters,
} from './types';
import type { LLMNode, LLMNodeConfig, LLMExecutionMetadata } from './runtime-types';
import {
  buildMessages,
  executeWithRetry,
  executeWithTimeout,
  extractJson,
} from './utils';

// ============================================================================
// LLM Node Handler
// ============================================================================

export const llmnode: NodeHandler<AnyCtx, LLMNode> = async ({
  ctx,
  node,
  runId,
  step,
}: {
  ctx: AnyCtx;
  node: LLMNode;
  runId: string;
  step: number;
}) => {
  const config = node.meta?.llm;
  if (!config) {
    throw new Error(`llmnode '${node.id}' is missing meta.llm configuration`);
  }

  if (!config.model) {
    throw new Error(`llmnode '${node.id}' is missing required 'model' in meta.llm configuration`);
  }

  const ts = Date.now();
  let next = ctx;

  // Determine provider
  const providerName = config.provider || 'openai';
  const adapter = getAdapter(providerName);
  
  if (!adapter) {
    throw new Error(
      `No adapter registered for provider '${providerName}'. ` +
      `Available adapters: ${listAdapters().join(', ') || 'none'}. ` +
      `Make sure to import and register the provider plugin.`
    );
  }

  // Build messages from config (handles systemPrompt, userPrompt, userPromptPath, etc.)
  const messages = buildMessages(config, ctx);
  
  if (messages.length === 0) {
    throw new Error(
      `llmnode '${node.id}' has no messages. ` +
      `Provide messages, systemPrompt, userPrompt, or userPromptPath.`
    );
  }

  // Apply request transformation if configured
  const finalMessages = config.transformRequest 
    ? config.transformRequest(messages, ctx)
    : messages;

  // Record request intent
  next = propose(next, {
    op: 'set',
    path: `data.llm.${node.id}.request`,
    value: {
      provider: providerName,
      model: config.model,
      messages: finalMessages,
      runId,
      step,
      ts,
    },
    ts,
    by: node.id,
  });

  // Build the LLMRequest for the adapter (contract type)
  const request: LLMRequest = {
    model: config.model,
    messages: finalMessages,
    temperature: config.temperature,
    maxTokens: config.maxTokens,
    topP: config.topP,
    frequencyPenalty: config.frequencyPenalty,
    presencePenalty: config.presencePenalty,
    stop: config.stop,
    seed: config.seed,
    tools: config.tools,
    toolChoice: config.toolChoice,
    responseFormat: config.responseFormat,
  };

  // Execute with retry logic
  const timeoutMs = config.timeoutMs ?? 60000;
  const retries = config.retries ?? 2;
  const retryDelayMs = config.retryDelayMs ?? 1000;

  let response: LLMResponse;
  let usage = { promptTokens: 0, completionTokens: 0, totalTokens: 0 };
  let requestId: string | undefined;
  let attempts = 0;

  try {
    const { result, attempts: totalAttempts } = await executeWithRetry(
      async () => {
        // Call adapter with new contract interface
        const adapterPromise = adapter.chat({
          request,
          signal: config.signal,
        });

        return executeWithTimeout(
          adapterPromise,
          timeoutMs,
          `LLM request timed out after ${timeoutMs}ms`
        );
      },
      {
        retries,
        retryDelayMs,
        shouldRetry: (error: unknown) => {
          // Retry on rate limits, server errors, timeouts
          if (error instanceof Error) {
            const msg = error.message.toLowerCase();
            return (
              msg.includes('rate limit') ||
              msg.includes('timeout') ||
              msg.includes('503') ||
              msg.includes('502') ||
              msg.includes('500') ||
              msg.includes('429')
            );
          }
          return false;
        },
      }
    );

    response = result.response;
    usage = result.usage ?? { promptTokens: 0, completionTokens: 0, totalTokens: 0 };
    requestId = result.requestId;
    attempts = totalAttempts;

    // Parse JSON if response format is json
    if (config.responseFormat && config.responseFormat.type !== 'text' && response.content) {
      response.parsed = extractJson(response.content);
    }

    // Apply response transformation if configured
    if (config.transformResponse && response.content) {
      const transformed = config.transformResponse(response.content, next);
      response.parsed = transformed;
    }

    // Validate response if configured
    if (config.validateResponse) {
      const validationResult = config.validateResponse(response, next);
      if (validationResult !== true) {
        const errorMsg = typeof validationResult === 'string'
          ? validationResult
          : 'Response validation failed';
        throw new Error(errorMsg);
      }
    }

    // Store response
    const responsePath = config.responseStorePath ?? `data.llm.${node.id}.response`;
    next = propose(next, {
      op: 'set',
      path: responsePath,
      value: response,
      ts: Date.now(),
      by: node.id,
    });

    // Store metadata
    const metadata: LLMExecutionMetadata = {
      provider: providerName,
      model: config.model,
      usage,
      duration: Date.now() - ts,
      success: true,
      attempts,
      requestId,
    };

    next = propose(next, {
      op: 'set',
      path: `data.llm.${node.id}.meta`,
      value: metadata,
      ts: Date.now(),
      by: node.id,
    });

    // Call onComplete callback
    if (config.onComplete) {
      config.onComplete(response, next);
    }

    return next;

  } catch (err) {
    const error = {
      message: (err as Error).message,
      code: 'LLM_REQUEST_FAILED',
      retryable: false,
    };

    // Store error
    next = propose(next, {
      op: 'set',
      path: `data.llm.${node.id}.error`,
      value: error,
      ts: Date.now(),
      by: node.id,
    });

    // Store failure metadata
    next = propose(next, {
      op: 'set',
      path: `data.llm.${node.id}.meta`,
      value: {
        provider: providerName,
        model: config.model,
        usage,
        duration: Date.now() - ts,
        success: false,
        attempts: attempts || 1,
      },
      ts: Date.now(),
      by: node.id,
    });

    throw new Error(
      `LLM request failed after ${attempts || 1} attempts: ${error.message}`
    );
  }
};
