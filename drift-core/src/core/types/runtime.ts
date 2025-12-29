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
 * Runtime Types
 * 
 * Runtime-specific types that contain functions/hooks.
 * These are NOT part of contracts - they live in the core runtime.
 */

import { Ctx, EdgeDef } from '@quarry-systems/drift-contracts';

// ============================================================================
// Graph Runtime Options
// ============================================================================

/**
 * Runtime options for graph execution.
 * 
 * These contain function-based hooks that cannot be serialized.
 * Use these when you need custom runtime behavior beyond what
 * the declarative GraphDef provides.
 */
export interface GraphRuntimeOptions<TCtx extends Ctx = Ctx> {
  /** 
   * Custom edge selection strategy.
   * Override the declarative selectEdgeStrategy with a function.
   * Default: first passing edge by priority.
   */
  selectEdge?: (candidates: EdgeDef<TCtx>[], ctx: TCtx) => EdgeDef<TCtx> | null;

  /**
   * Called before each traversal step.
   */
  beforeStep?: (nodeId: string, ctx: TCtx) => void | Promise<void>;

  /**
   * Called after each traversal step.
   */
  afterStep?: (nodeId: string, ctx: TCtx) => void | Promise<void>;

  /**
   * Custom error handler for unhandled errors.
   */
  onUnhandledError?: (error: unknown, nodeId: string | null, ctx: TCtx) => void | Promise<void>;
}
