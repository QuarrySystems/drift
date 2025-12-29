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

import { Action, Ctx, Guard, NodeDef } from "../core";
import { NodeEventHandler, NodeEventName } from "../core";

// =============================================================================
// Plugin System Types
// =============================================================================

export type NodeHandler<TCtx extends Ctx = Ctx, TNode extends NodeDef<TCtx> = NodeDef<TCtx>> = (args: {
  ctx: TCtx;
  node: TNode;
  runId: string;
  step: number;
}) => Promise<TCtx> | TCtx;

export interface Plugin<TCtx extends Ctx = Ctx, TNode extends NodeDef<TCtx> = NodeDef<TCtx>, TServices extends Record<string, any> = Record<string, any>> {
  /** Plugin name (for debugging and compatibility checks) */
  name?: string;
  
  /** Plugin version (semver) */
  version?: string;
  
  /** Compatible MCG core version range (semver) */
  compatibleWith?: string;
  
  /** Optional map of node "type" to handler implementation. 
   * 
   * Handler resolution order:
   * 1. node.id match (if handler exists for specific node ID)
   * 2. node.type match (if node has type field)
   * 
   * If no handler is found, execution fails with error.
   */
  nodes?: Record<string, NodeHandler<TCtx, TNode>>;
  
  /** Optional services to inject into ctx.services (e.g., secrets, store, retrieval, vectors). */
  services?: Partial<TServices>;
  
  /** Lifecycle hook: called when plugin is registered with this plugin's services.
   * Receives only the services provided by THIS plugin, not the merged registry.
   */
  onInit?(args: { services: Partial<TServices> }): Promise<void> | void;
  
  /** Lifecycle hook: called when graph/manager is disposed.
   * Receives only the services provided by THIS plugin for cleanup.
   */
  onDispose?(args: { services: Partial<TServices> }): Promise<void> | void;
}

// =============================================================================
// Node Configuration Types
// =============================================================================

// Extended NodeActionConfig with custom field
export type NodeActionConfig<I = any> =
  | { setFrom: string }
  | { loop: { injectedKey: string; dataKey: string; addCommand?: string; doneCommand?: string; minCount?: number } }
  | { custom: (ctx: Ctx<any, I>) => Ctx<any, I> };

/** Basic node configuration - minimal setup */
export interface BasicNodeConfig<I = any, G = any> {
  /** Human-friendly alias used in data paths/guards; defaults to node id */
  alias?: string;
  /** Optional label for UI; does not affect execution */
  label?: string;
  /** Node type for plugin handler lookup (e.g., 'httpnode', 'timernode') */
  type?: string;
  /** Arbitrary metadata for UI/integrations and plugin configuration */
  meta?: Record<string, unknown>;
  /** Is this an endpoint? (terminal unless endpoint() with remediation is used) */
  isEndpoint?: boolean;
}

/** Data node configuration - for nodes that manage data */
export interface DataNodeConfig<I = any, G = any> extends BasicNodeConfig<I, G> {
  /** Action configuration */
  action: NodeActionConfig<I>;
  /** Auto-generate completion guard (checks ctx.data[nodeId][fieldName]) */
  autoGuard?: boolean | string; // true -> 'complete'; or a custom field name
  /** Mark as required for the "allRequired" guard */
  required?: boolean;
}

/** Custom node configuration - for nodes with custom logic */
export interface CustomNodeConfig<I = any, G = any> extends BasicNodeConfig<I, G> {
  /** Custom execute actions */
  execute: Action<Ctx<G, I>>[];
  /** Custom onEnter actions */
  onEnter?: Action<Ctx<G, I>>[];
}

/** Full node configuration - all options available */
export interface FullNodeConfig<I = any, G = any> extends BasicNodeConfig<I, G> {
  /** Action configuration */
  action?: NodeActionConfig<I>;
  /** Auto-generate completion guard (checks ctx.data[nodeId][fieldName]) */
  autoGuard?: boolean | string;
  /** Mark as required for the "allRequired" guard */
  required?: boolean;
  /** Custom execute actions */
  execute?: Action<Ctx<G, I>>[];
  /** Custom onEnter actions */
  onEnter?: Action<Ctx<G, I>>[];
  /** Per-node error hook (fires when node's onEnter/execute throw) */
  onError?: NodeEventHandler<G, I>;
  /** Node-scope event listeners (react to node lifecycle) */
  on?: Partial<Record<NodeEventName, NodeEventHandler<G, I>[]>>;
  /** Local execution policy overrides */
  policy?: {
    timeoutMs?: number;       // per action in this node
    retries?: number;         // default 0
    retryDelayMs?: number;    // default 150
  };
}

/** Union type for all node configurations */
export type NodeConfig<I = any, G = any> = 
  | BasicNodeConfig<I, G> 
  | DataNodeConfig<I, G> 
  | CustomNodeConfig<I, G>
  | FullNodeConfig<I, G>;

// =============================================================================
// Edge Configuration Types
// =============================================================================

export interface EdgeConfig {
  from: string;
  to: string;
  guards?: string[]; // guard IDs (keys you registered via guard())
  rules?: string[];  // rule IDs  (keys you registered via rule()/graphRule())
  priority?: number;
}

export interface BranchConfig {
  when: string | Guard<Ctx<any, any>>;  // guard id or inline guard
  then: string;                          // target node
  priority?: number;
}

// =============================================================================
// Endpoint Configuration Types
// =============================================================================

export interface RemediationConfig {
  /** Nodes to attempt remediation on (in order) */
  targets: string[];
  /** Max remediation rounds before hard stop (default 5) */
  maxRounds?: number;
  /** Optional custom budget guard id */
  budgetGuard?: string;
}

export interface RetryFlowConfig {
  /** Node that triggers retry */
  trigger: string;
  /** Nodes to retry */
  targets: string[];
  /** Maximum retry attempts (default 5) */
  maxAttempts?: number;
  /** Endpoint to go to when exhausted */
  onExhausted?: string;
}

export interface EndpointConfig<I = any> {
  /** Guards that must pass to reach this endpoint (if also terminal) */
  guards?: string[];
  /** Remediation configuration (makes this a pseudo-endpoint; not terminal) */
  remediation?: RemediationConfig;
  /** Custom actions */
  execute?: Action<Ctx<any, I>>[];
}

// =============================================================================
// Graph Definition (for serialization/debugging)
// =============================================================================

/**
 * @deprecated Use GraphDef from @quarry-systems/drift-contracts instead.
 * This type will be removed in v2.0.
 * 
 * GraphDefinition was a builder-specific serialization format that is no longer needed.
 * Use GraphDef which is the canonical runtime format.
 */
export interface GraphDefinition<G = unknown, I = unknown> {
  graphId: string;
  nodes: Array<[string, NodeConfig<I, G>]>;
  endpoints: Array<[string, EndpointConfig<I>]>;
  edges: EdgeConfig[];
  guards: string[];
  rules: string[];
  actions: string[];
  startNode?: string;
  requiredNodes: string[];
}
