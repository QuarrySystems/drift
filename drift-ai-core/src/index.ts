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
 * MCG AI Core
 * 
 * Core types, utilities, and handler for MCG AI plugins.
 * This package provides the foundation that provider-specific plugins build upon.
 * 
 * @packageDocumentation
 */

import { Plugin } from "@quarry-systems/drift-core";
import type { AnyCtx } from './types';
import type { LLMNode, LLMNodeConfig } from './runtime-types';
import { llmnode } from './handler';

// Re-export all types
export * from './types';

// Re-export all utilities
export * from './utils';

// Re-export all helpers
export * from './helpers';

// Re-export the handler
export { llmnode } from './handler';

// ============================================================================
// Action Creator
// ============================================================================

/**
 * Create an execute action that performs an LLM request.
 * 
 * Use this when you want to add LLM calls directly to a node's execute array
 * without relying on the plugin system to invoke handlers based on node type.
 * 
 * @param nodeId - The node ID (used for storing response in context)
 * @param config - LLM configuration
 * 
 * @example
 * ```typescript
 * import { createLLMAction, chatCompletion } from '@quarry-systems/drift-ai-core';
 * 
 * .node('analyze', {
 *   execute: [
 *     createLLMAction('analyze', chatCompletion({
 *       model: 'gpt-4o',
 *       systemPrompt: 'Analyze the following data.',
 *       userPromptPath: 'data.input'
 *     }))
 *   ]
 * })
 * ```
 */
export function createLLMAction(nodeId: string, config: LLMNodeConfig) {
  return {
    id: `llm-${nodeId}`,
    description: `LLM: ${config.model || 'unknown'} ${config.provider || 'openai'}`,
    run: async (ctx: AnyCtx): Promise<AnyCtx> => {
      const tempNode: LLMNode = {
        id: nodeId,
        meta: { llm: config },
      };

      return await llmnode({
        ctx,
        node: tempNode,
        runId: 'inline-action',
        step: 0,
      });
    },
  };
}

// ============================================================================
// Plugin Export
// ============================================================================

/**
 * MCG AI Core Plugin
 * 
 * Register this plugin to enable LLM nodes.
 * Note: You must also register a provider adapter (e.g., mcg-openai) for this to work.
 * 
 * @example
 * ```typescript
 * import { mcgAICorePlugin } from '@quarry-systems/drift-ai-core';
 * import { registerOpenAIAdapter } from '@quarry-systems/mcg-openai';
 * 
 * // Register the OpenAI adapter
 * registerOpenAIAdapter();
 * 
 * const graph = new ManagedCyclicGraph()
 *   .use(mcgAICorePlugin)
 *   .node('chat', {
 *     type: 'llmnode',
 *     meta: {
 *       llm: { model: 'gpt-4o', userPrompt: 'Hello!' }
 *     }
 *   })
 *   .build();
 * ```
 */
export const mcgAICorePlugin: Plugin<AnyCtx, LLMNode> = {
  nodes: {
    llmnode,
  },
};

export default mcgAICorePlugin;
