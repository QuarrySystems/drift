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
 * Event Types
 * 
 * Graph-level and node-level event definitions for monitoring execution.
 */

import { Ctx } from './context';

// ============================================================================
// Graph Events
// ============================================================================

export type GraphEvent =
  | { type: 'StepStart'; runId: string; step: number; nodeId: string }
  | { type: 'StepEnd'; runId: string; step: number; nodeId: string }
  | { type: 'Transition'; runId: string; step: number; from: string; to: string; edgeId: string }
  | { type: 'Stuck'; runId: string; step: number; nodeId: string; guardsFailed?: string[]; rulesFailed?: string[] }
  | { type: 'Completed'; runId: string; step: number }
  | { type: 'Aborted'; runId: string; step: number; reason: string }
  | { type: 'Error'; runId: string; step: number; nodeId: string | null; error: unknown };

export type GraphEventName = GraphEvent['type'];

export type GraphEventHandler<G = unknown, I = unknown> =
  (e: GraphEvent, ctx: Ctx<G, I>) => void | Promise<void>;

// ============================================================================
// Node Events
// ============================================================================

export type NodeEvent<TMeta = unknown> =
  | { type: 'NodeEnter'; runId: string; step: number; nodeId: string; meta: TMeta }
  | { type: 'NodeExecute'; runId: string; step: number; nodeId: string; meta: TMeta }
  | { type: 'NodeExit'; runId: string; step: number; nodeId: string; meta: TMeta }
  | { type: 'NodeError'; runId: string; step: number; nodeId: string; error: unknown; meta: TMeta };

export type NodeEventName = NodeEvent['type'];

export type NodeEventHandler<G = unknown, I = unknown> =
  (e: NodeEvent, ctx: Ctx<G, I>) => void | Promise<void>;

// ============================================================================
// Node Action Config (for builder)
// ============================================================================

/**
 * Configuration for auto-generated node actions
 */
export type NodeActionConfig<I = any> =
  | { setFrom: string }
  | { loop: { injectedKey: string; dataKey: string; addCommand?: string; doneCommand?: string; minCount?: number } }
  | { custom: (ctx: Ctx<any, I>) => Ctx<any, I> };
