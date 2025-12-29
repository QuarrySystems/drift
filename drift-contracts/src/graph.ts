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
 * Graph Structure Types
 * 
 * Core types for defining graph nodes, edges, and overall graph structure.
 */

import { z } from 'zod';
import { Ctx } from './context';
import { Guard, Rule, Action } from './behaviors';
import { NodeEventHandler, NodeEventName, NodeActionConfig } from './events';

// ============================================================================
// Node Contract (Schema Validation)
// ============================================================================

export interface NodeContract<In = unknown, Out = unknown> {
  in: z.ZodSchema<In>;
  out: z.ZodSchema<Out>;
}

// ============================================================================
// Node Definition
// ============================================================================

export interface NodeDef<TCtx extends Ctx = Ctx> {
  id: string;
  alias?: string;
  label?: string;
  meta?: Record<string, unknown>;
  action?: NodeActionConfig<any>;
  autoGuard?: boolean | string;
  required?: boolean;
  isEndpoint?: boolean;
  execute?: Action<TCtx>[];
  onEnter?: Action<TCtx>[];

  // Eventing
  onError?: NodeEventHandler<any, any>;
  on?: Partial<Record<NodeEventName, NodeEventHandler<any, any>[]>>;

  // Policy
  policy?: {
    timeoutMs?: number;
    retries?: number;
    retryDelayMs?: number;
  };
}

// ============================================================================
// Edge Definition
// ============================================================================

export interface EdgeDef<TCtx extends Ctx = Ctx> {
  id: string;
  source: string;
  target: string;
  guards?: Guard<TCtx>[];
  rules?: Rule<TCtx>[];
  onTransit?: Action<TCtx>[];
  priority?: number;
}

// ============================================================================
// Graph-Level Rules
// ============================================================================

export type GraphRuleScope =
  | 'preTraversal'
  | 'preEdge'
  | 'postEdge'
  | 'postTraversal';

export interface GraphRule<TCtx = Ctx> extends Rule<TCtx> {
  scope: GraphRuleScope;
}

// ============================================================================
// Graph Limits
// ============================================================================

export interface GraphLimits {
  /** Hard traversal budget for this graph run */
  maxTraversals?: number;

  /** Anti-spin: max number of times a node can be visited */
  maxVisitsPerNode?: number;

  /** Anti-cycle window: minimum ms before node revisit */
  cycleWindowMs?: number;
}

// ============================================================================
// Graph Definition (Declarative - no runtime hooks)
// ============================================================================

/**
 * Declarative graph definition.
 * 
 * This is purely declarative data - no runtime functions.
 * Suitable for JSON/YAML serialization, DB storage, versioning.
 * 
 * For runtime hooks like custom edge selection, see GraphRuntimeOptions
 * in the core runtime package.
 */
export interface GraphDef<TCtx extends Ctx = Ctx> {
  id: string;
  nodes: Record<string, NodeDef<TCtx>>;
  edges: EdgeDef<TCtx>[];
  rules?: GraphRule<TCtx>[];
  onAnyStep?: Action<TCtx>[];
  onAnyError?: Action<TCtx>[];
  limits?: GraphLimits;

  /** Declarative edge selection strategy (runtime can override with function) */
  selectEdgeStrategy?: 'firstPassingByPriority' | 'highestPriority' | 'randomWeighted';
}

/** @deprecated Use GraphDef instead */
export type Graph<TCtx extends Ctx = Ctx> = GraphDef<TCtx>;
