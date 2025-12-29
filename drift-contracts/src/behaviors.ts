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
 * Behavior Types (Guards, Rules, Actions)
 * 
 * Core interfaces for conditional logic, transformations, and side effects.
 */

import { Ctx, MaybePromise, EvalResult } from './context';

// ============================================================================
// Guard (Conditional Logic)
// ============================================================================

/**
 * Guard - Pure predicate function for conditional edge traversal
 * 
 * @template TCtx - Context type
 */
export interface Guard<TCtx = Ctx> {
  id: string;
  description?: string;
  priority?: number;
  timeoutMs?: number;
  evaluate(ctx: TCtx): MaybePromise<EvalResult>;
}

// ============================================================================
// Rule (Conditional Transformation)
// ============================================================================

/**
 * Rule - Conditional context transformation
 * 
 * @template TCtx - Context type
 */
export interface Rule<TCtx = Ctx> {
  id: string;
  description?: string;
  priority?: number;
  timeoutMs?: number;
  when(ctx: TCtx): MaybePromise<EvalResult>;
  then?(ctx: TCtx): MaybePromise<TCtx>;
  onFailure?(err: unknown, ctx: TCtx): void;
}

// ============================================================================
// Action (Side Effects)
// ============================================================================

/**
 * Action - Function that may mutate context or perform side effects
 * 
 * @template TCtx - Context type
 */
export interface Action<TCtx = Ctx> {
  id: string;
  description?: string;
  priority?: number;
  timeoutMs?: number;
  run(ctx: TCtx): MaybePromise<TCtx>;
  onError?(err: unknown, ctx: TCtx): MaybePromise<TCtx>;
}
