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

import { Manager } from "../manager";
import {
  Action, Ctx, Graph, GraphDef, NodeDef, EdgeDef, Guard, Rule, GraphRule, propose, GraphRuntimeOptions, licenseManager
} from "../core";
import {
  GraphEvent, GraphEventHandler, GraphEventName,
  NodeEvent, NodeEventHandler, NodeEventName
} from "../core";
import { EventBus } from "../core";
import {
  NodeConfig,
  NodeActionConfig,
  EdgeConfig,
  BranchConfig,
  RetryFlowConfig,
  RemediationConfig,
  EndpointConfig,
  Plugin,
  NodeHandler
} from "./types";

// =============================================================================
// Managed Cyclic Graph Builder
// =============================================================================

/**
 * **Managed Cyclic Graph (MCG)** - A fluent builder for creating graphs with controlled iteration.
 * 
 * MCG enables capabilities that traditional DAGs and unmanaged cyclic graphs cannot provide:
 * - ✅ **Bounded loops** with max iterations to prevent infinite cycles
 * - ✅ **Convergence detection** to auto-stop when conditions are met
 * - ✅ **Multi-path remediation** with different strategies per failure type
 * - ✅ **State tracking** with full audit trail of execution paths
 * - ✅ **Auto-escalation** when retry budgets are exhausted
 * 
 * @category Graph Builder
 * 
 * @template G - Graph-level data type (shared across all nodes)
 * @template I - Injected data type (external inputs/dependencies)
 * 
 * @example Basic workflow
 * ```typescript
 * const graph = new ManagedCyclicGraph('my-workflow')
 *   .node('start', { label: 'Start' })
 *   .node('process', { label: 'Process Data' })
 *   .node('end', { label: 'Complete', isEndpoint: true })
 *   .edge({ from: 'start', to: 'process' })
 *   .edge({ from: 'process', to: 'end' })
 *   .start('start')
 *   .build();
 * ```
 * 
 * @example Self-healing workflow with cycles
 * ```typescript
 * const graph = new ManagedCyclicGraph<ServiceHealth, Metrics>('auto-healer')
 *   .guard('isHealthy', ctx => ctx.data.serviceHealth === 'healthy')
 *   .guard('canRetry', ctx => ctx.data.fixAttempts < 3)
 *   
 *   .node('detect', { label: 'Detect Issue' })
 *   .node('diagnose', { label: 'Diagnose Problem' })
 *   .node('fix', { label: 'Apply Fix' })
 *   .node('verify', { label: 'Verify Health' })
 *   .node('escalate', { label: 'Escalate to On-Call', isEndpoint: true })
 *   
 *   .edge({ from: 'detect', to: 'diagnose' })
 *   .edge({ from: 'diagnose', to: 'fix' })
 *   .edge({ from: 'fix', to: 'verify' })
 *   .edge({ from: 'verify', to: 'detect', guards: ['!isHealthy', 'canRetry'] })
 *   .edge({ from: 'verify', to: 'escalate', guards: ['!isHealthy', '!canRetry'] })
 *   
 *   .start('detect')
 *   .build();
 * ```
 * 
 * @see {@link Manager} for executing the built graph
 * @see {@link GuardPresets} for common guard patterns
 * @see {@link Ctx} for the execution context structure
 */
export class ManagedCyclicGraph<G = unknown, I = unknown> {
  private graphId: string;

  private nodeConfigs = new Map<string, NodeConfig<I, G>>();
  private endpointConfigs = new Map<string, EndpointConfig<I>>();
  private customEdges: EdgeConfig[] = [];

  private customGuards = new Map<string, Guard<Ctx<G, I>>>();
  private customRules  = new Map<string, Rule<Ctx<G, I>> | GraphRule<Ctx<G, I>>>();
  private customActions = new Map<string, Action<Ctx<G, I>>>();

  private startNode?: string;
  private requiredNodes: string[] = [];
  private completionField = new Map<string, string>(); // nodeId -> completion field

  private _onAnyStep: Action<Ctx<G, I>>[] = [];
  private _onAnyError: Action<Ctx<G, I>>[] = [];
  private _selectEdge?: (candidates: EdgeDef<Ctx<G, I>>[], ctx: Ctx<G, I>) => EdgeDef<Ctx<G, I>> | null;

  // Plugin-registered node handlers (keyed by node id or type key)
  private nodeHandlers = new Map<string, NodeHandler<Ctx<G, I>, NodeDef<Ctx<G, I>>>>();
  
  // Plugin-registered services (e.g., secrets, store, retrieval, vectors)
  private services = new Map<string, any>();
  
  // Registered plugins (for lifecycle management)
  private plugins: Plugin<Ctx<G, I>, NodeDef<Ctx<G, I>>>[] = [];

  /** Event bus for graph-level events (started, completed, error, etc.) */
  public graphBus: EventBus<GraphEvent>;
  
  /** Event bus for node-level events (enter, execute, exit, error, etc.) */
  public nodeBus: EventBus<NodeEvent>;

  // Optional graph-level defaults for node policy
  private defaults?: {
    nodeTimeoutMs?: number;
    nodeRetries?: number;
    nodeRetryDelayMs?: number;
  };

  /**
   * Creates a new Managed Cyclic Graph builder.
   * 
   * @param graphId - Optional unique identifier for this graph. If not provided, a unique ID will be auto-generated.
   * @param defaults - Optional default execution policies for all nodes
   * @param defaults.nodeTimeoutMs - Default timeout per action in milliseconds
   * @param defaults.nodeRetries - Default number of retries on node failure
   * @param defaults.nodeRetryDelayMs - Default delay between retries in milliseconds
   * 
   * @example
   * ```typescript
   * // Auto-generated ID
   * const graph = new ManagedCyclicGraph();
   * 
   * // Custom ID
   * const graph = new ManagedCyclicGraph('my-workflow', {
   *   nodeTimeoutMs: 5000,
   *   nodeRetries: 2,
   *   nodeRetryDelayMs: 200
   * });
   * ```
   */
  constructor(graphId?: string, defaults?: { nodeTimeoutMs?: number; nodeRetries?: number; nodeRetryDelayMs?: number }) {
    this.graphId = graphId || `graph_${this.randid()}`;
    this.graphBus = new EventBus<GraphEvent>();
    this.nodeBus = new EventBus<NodeEvent>();
    this.defaults = defaults;
    
    // Check for commercial license key in environment
    const licenseKey = process.env['MCG_LICENSE_KEY'];
    if (licenseKey) {
      try {
        licenseManager.setCommercialKey(licenseKey);
      } catch (error) {
        const err = error as Error;
        console.warn('Invalid MCG_LICENSE_KEY:', err.message);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Fluent API: Events
  // ---------------------------------------------------------------------------
  
  /**
   * Subscribe to graph-level events (started, completed, error, etc.).
   * 
   * @param type - Event type to listen for
   * @param cb - Callback function to handle the event
   * @param opts - Optional configuration (id, priority, once)
   * @returns Subscription ID for later removal
   * 
   * @example
   * ```typescript
   * graph.on('completed', (event, ctx) => {
   *   console.log('Graph completed:', ctx.data);
   * });
   * ```
   */
  on(type: GraphEventName, cb: GraphEventHandler, opts?: { id?: string; priority?: number; once?: boolean }) {
    return this.graphBus.on(type, cb, opts);
  }

  /**
   * Subscribe to node-specific events (enter, execute, exit, error, etc.).
   * 
   * @param nodeId - ID of the node to monitor
   * @param type - Event type to listen for
   * @param cb - Callback function to handle the event
   * @param opts - Optional configuration (id, priority, once)
   * @returns Subscription ID for later removal
   * 
   * @example
   * ```typescript
   * graph.onNode('fix', 'exit', (event, ctx) => {
   *   console.log('Fix node completed:', event);
   * });
   * ```
   */
  onNode(nodeId: string, type: NodeEventName, cb: NodeEventHandler, opts?: { id?: string; priority?: number; once?: boolean }) {
    const id = `${nodeId}:${opts?.id ?? this.randid()}`;
    return this.nodeBus.on(
      type,
      (e, ctx) => { if (e.nodeId === nodeId) return cb(e, ctx); },
      { ...opts, id }
    );
  }

  /** Unsubscribe from a graph-level event */
  off(type: GraphEventName, id: string) { this.graphBus.off(type, id); }
  
  /** Unsubscribe from a node-level event */
  offNode(type: NodeEventName, id: string) { this.nodeBus.off(type, id); }

  // ---------------------------------------------------------------------------
  // Fluent API: Node / Endpoint / Start
  // ---------------------------------------------------------------------------

  /**
   * Define a node in the graph.
   * 
   * @param id - Optional unique identifier for this node. If not provided, an ID will be auto-generated.
   * @param config - Node configuration (actions, guards, metadata, etc.)
   * @returns this (for method chaining)
   * 
   * @example
   * ```typescript
   * // With explicit ID
   * graph.node('validate', {
   *   label: 'Validate Input',
   *   autoGuard: true,
   *   required: true,
   *   execute: [validateData]
   * });
   * 
   * // With auto-generated ID
   * graph.node({ label: 'Process Data' });
   * ```
   */
  node(id?: string | NodeConfig<I, G>, config?: NodeConfig<I, G>): this {
    // Handle overloaded signature: node(config) or node(id, config)
    let nodeId: string;
    let nodeConfig: NodeConfig<I, G>;
    
    if (typeof id === 'string') {
      nodeId = id;
      nodeConfig = config || {};
    } else {
      nodeId = `node_${this.randid()}`;
      nodeConfig = id || {};
    }
    
    this.nodeConfigs.set(nodeId, nodeConfig);
    if ((nodeConfig as any).required) this.requiredNodes.push(nodeId);
    return this;
  }

  /**
   * Create a chain of nodes with automatic edges between them.
   * 
   * This is a convenience method for creating sequential workflows where each node
   * connects to the next. Node IDs are auto-generated.
   * 
   * @param configs - Array of node configurations
   * @returns this (for method chaining)
   * 
   * @example
   * ```typescript
   * graph.chain([
   *   { label: 'Fetch Data' },
   *   { label: 'Process Data' },
   *   { label: 'Save Results' }
   * ]);
   * // Creates 3 nodes with edges: node_1 -> node_2 -> node_3
   * ```
   */
  chain(configs: NodeConfig<I, G>[]): this {
    if (configs.length === 0) return this;
    
    const nodeIds: string[] = [];
    
    // Create all nodes with auto-generated IDs
    for (const config of configs) {
      const nodeId = `node_${this.randid()}`;
      this.nodeConfigs.set(nodeId, config);
      if ((config as any).required) this.requiredNodes.push(nodeId);
      nodeIds.push(nodeId);
    }
    
    // Create edges between consecutive nodes
    for (let i = 0; i < nodeIds.length - 1; i++) {
      this.customEdges.push({
        from: nodeIds[i],
        to: nodeIds[i + 1]
      });
    }
    
    return this;
  }

  /**
   * Set the starting node for graph execution.
   * 
   * @param nodeId - ID of the node to start from
   * @returns this (for method chaining)
   */
  start(nodeId: string): this {
    this.startNode = nodeId;
    return this;
  }

  /**
   * Define an endpoint node (terminal or with remediation).
   * 
   * @param id - Unique identifier for this endpoint
   * @param config - Endpoint configuration (guards, remediation, etc.)
   * @returns this (for method chaining)
   * 
   * @example
   * ```typescript
   * graph.endpoint('success', { guards: ['allComplete'] });
   * graph.endpoint('retry', {
   *   remediation: {
   *     targets: ['validate', 'process'],
   *     maxRounds: 3
   *   }
   * });
   * ```
   */
  endpoint(id: string, config: EndpointConfig<I> = {}): this {
    this.endpointConfigs.set(id, config);
    return this;
  }

  // ---------------------------------------------------------------------------
  // Fluent API: Custom components & hooks
  // ---------------------------------------------------------------------------

  /**
   * Register a guard function for conditional edge traversal.
   * 
   * @param id - Unique identifier for this guard
   * @param guard - Function that returns true/false based on context
   * @returns this (for method chaining)
   * 
   * @example
   * ```typescript
   * graph.guard('isHealthy', ctx => ctx.data.health === 'ok');
   * graph.guard('canRetry', ctx => ctx.data.attempts < 3);
   * ```
   */
  guard(id: string, guard: Guard<Ctx<G, I>>): this {
    this.customGuards.set(id, guard);
    return this;
  }

  /**
   * Register a rule function for context transformation.
   * 
   * @param id - Unique identifier for this rule
   * @param rule - Function that transforms the context
   * @returns this (for method chaining)
   */
  rule(id: string, rule: Rule<Ctx<G, I>>): this {
    this.customRules.set(id, rule);
    return this;
  }

  /**
   * Register a graph-level rule function.
   * 
   * @param id - Unique identifier for this graph rule
   * @param rule - Function that transforms the context at graph level
   * @returns this (for method chaining)
   */
  graphRule(id: string, rule: GraphRule<Ctx<G, I>>): this {
    this.customRules.set(id, rule);
    return this;
  }

  /**
   * Register a custom action function.
   * 
   * @param id - Unique identifier for this action
   * @param action - Function that performs side effects or transformations
   * @returns this (for method chaining)
   */
  action(id: string, action: Action<Ctx<G, I>>): this {
    this.customActions.set(id, action);
    return this;
  }

  /**
   * Define a directed edge between two nodes.
   * Supports both simplified and full config forms.
   * 
   * @param fromOrConfig - Source node ID or full EdgeConfig object
   * @param to - Target node ID (if using simplified form)
   * @param guardId - Guard ID to apply (if using simplified form)
   * @param priority - Edge priority (if using simplified form)
   * @returns this (for method chaining)
   * 
   * @example
   * ```typescript
   * // Simplified form
   * graph.edge('start', 'end', 'any', 10);
   * 
   * // Full config form
   * graph.edge({
   *   from: 'verify',
   *   to: 'retry',
   *   guards: ['!isHealthy', 'canRetry'],
   *   priority: 10
   * });
   * ```
   */
  edge(fromOrConfig: string | EdgeConfig, to?: string, guardId?: string, priority?: number): this {
    if (typeof fromOrConfig === 'string') {
      // Simplified form: edge(from, to, guardId?, priority?)
      if (!to) throw new Error('Target node required when using simplified edge() form');
      this.customEdges.push({
        from: fromOrConfig,
        to,
        guards: guardId ? [guardId] : undefined,
        priority
      });
    } else {
      // Full config form: edge(config)
      this.customEdges.push(fromOrConfig);
    }
    return this;
  }

  /**
   * Define a conditional branch from a node.
   * 
   * @param fromNode - Source node ID
   * @param config - Branch configuration
   * @returns this (for method chaining)
   * 
   * @example
   * ```typescript
   * graph.branch('occupation', {
   *   when: 'isStudent',
   *   then: 'school',
   *   priority: 10
   * });
   * ```
   */
  branch(fromNode: string, config: BranchConfig): this {
    let guardId: string;

    if (typeof config.when === 'string') {
      // Guard ID provided
      guardId = config.when;
    } else {
      // Inline guard provided - register it
      guardId = `g:branch:${fromNode}->${config.then}`;
      this.customGuards.set(guardId, config.when);
    }

    this.customEdges.push({
      from: fromNode,
      to: config.then,
      guards: [guardId],
      priority: config.priority
    });

    return this;
  }

  /**
   * Convenience method to create a sequential path of edges.
   * 
   * @param ids - Array of node IDs to connect in sequence
   * @param guardId - Guard to apply to all edges (default: 'any')
   * @param priority - Priority for all edges (default: 0)
   * @returns this (for method chaining)
   * 
   * @example
   * ```typescript
   * // Creates: start -> validate -> process -> complete
   * graph.sequence(['start', 'validate', 'process', 'complete']);
   * ```
   */
  sequence(ids: string[], guardId: string = 'any', priority = 0): this {
    for (let i = 0; i < ids.length - 1; i++) {
      this.edge(ids[i], ids[i + 1], guardId, priority);
    }
    return this;
  }

  /**
   * Define a retry flow for remediation.
   * 
   * @param config - Retry flow configuration
   * @returns this (for method chaining)
   * 
   * @example
   * ```typescript
   * graph.retryFlow({
   *   trigger: 'validation',
   *   targets: ['step1', 'step2'],
   *   maxAttempts: 3,
   *   onExhausted: 'error'
   * });
   * ```
   */
  retryFlow(config: RetryFlowConfig): this {
    const maxAttempts = config.maxAttempts ?? 5;
    const budgetGuardId = `g:retry:${config.trigger}:budget`;
    const exhaustedGuardId = `g:retry:${config.trigger}:exhausted`;

    // Create budget guard
    this.guard(budgetGuardId, {
      id: budgetGuardId,
      evaluate: (ctx) => {
        const attempts = ((ctx.data as any)?.[`__retry_${config.trigger}`] ?? 0) as number;
        return { ok: attempts < maxAttempts };
      }
    });

    // Create exhausted guard (inverse)
    this.guard(exhaustedGuardId, {
      id: exhaustedGuardId,
      evaluate: (ctx) => {
        const attempts = ((ctx.data as any)?.[`__retry_${config.trigger}`] ?? 0) as number;
        return { ok: attempts >= maxAttempts };
      }
    });

    // Create increment rule
    const incrementRuleId = `r:retry:${config.trigger}:increment`;
    this.rule(incrementRuleId, {
      id: incrementRuleId,
      when: () => ({ ok: true }),
      then: (ctx) => {
        const attempts = ((ctx.data as any)?.[`__retry_${config.trigger}`] ?? 0) as number;
        return propose(ctx, {
          op: 'set',
          path: `data.__retry_${config.trigger}`,
          value: attempts + 1,
          ts: Date.now(),
          by: 'retry'
        }) as Ctx<G, I>;
      }
    });

    // Create edges to retry targets
    config.targets.forEach((target, idx) => {
      this.customEdges.push({
        from: config.trigger,
        to: target,
        guards: [budgetGuardId],
        rules: [incrementRuleId],
        priority: idx
      });
    });

    // Create edge to exhausted endpoint if specified
    if (config.onExhausted) {
      this.customEdges.push({
        from: config.trigger,
        to: config.onExhausted,
        guards: [exhaustedGuardId],
        priority: 999
      });
    }

    return this;
  }

  /**
   * Register an action to run after every node execution.
   * 
   * @param a - Action function to execute
   * @returns this (for method chaining)
   * 
   * @example
   * ```typescript
   * graph.onAnyStep(ctx => {
   *   console.log('Executed node:', ctx.current);
   *   return ctx;
   * });
   * ```
   */
  onAnyStep(a: Action<Ctx<G, I>>): this {
    this._onAnyStep.push(a);
    return this;
  }

  /**
   * Register an action to run when any node throws an error.
   * 
   * @param a - Action function to handle errors
   * @returns this (for method chaining)
   * 
   * @example
   * ```typescript
   * graph.onAnyError(ctx => {
   *   console.error('Node error:', ctx.error);
   *   return ctx;
   * });
   * ```
   */
  onAnyError(a: Action<Ctx<G, I>>): this {
    this._onAnyError.push(a);
    return this;
  }

  /**
   * Provide a custom edge selection function for advanced routing logic.
   * 
   * @param fn - Custom function to select the next edge
   * @returns this (for method chaining)
   */
  selectEdge(fn: (candidates: EdgeDef<Ctx<G, I>>[], ctx: Ctx<G, I>) => EdgeDef<Ctx<G, I>> | null): this {
    this._selectEdge = fn;
    return this;
  }

  // ---------------------------------------------------------------------------
  // Build
  // ---------------------------------------------------------------------------

  /**
   * Build the graph definition.
   * 
   * Returns a pure `GraphDef` object (declarative definition only).
   * Runtime options (like `selectEdge`) are handled separately via `buildRuntimeOptions()`.
   * 
   * **Breaking Change (v0.2.0):** Previously returned `Graph` with runtime options attached.
   * Now returns pure `GraphDef`. Use `buildRuntimeOptions()` for runtime hooks.
   * 
   * @example
   * ```typescript
   * const graphDef = new ManagedCyclicGraph()
   *   .node('start', { label: 'Start' })
   *   .node('process', { label: 'Process' })
   *   .edge({ from: 'start', to: 'process' })
   *   .start('start')
   *   .build();
   * 
   * // For backward compatibility, use createManager()
   * const manager = builder.createManager();
   * await manager.start({ initialContext: { data: {} } });
   * ```
   */
  build(): GraphDef<Ctx<G, I>> {
    const issues = this.validate();
    if (issues.length) {
      console.warn(`[ManagedCyclicGraph:${this.graphId}] build validation warnings:\n - ${issues.join('\n - ')}`);
    }

    const nodes: Record<string, NodeDef<Ctx<G, I>>> = {};
    const edges: EdgeDef<Ctx<G, I>>[] = [];
    const guards = new Map(this.customGuards);
    const rules  = new Map(this.customRules);
    const actions = new Map(this.customActions);

    // Default ANY guard (map key 'any' -> id 'g:any')
    if (!guards.has('any')) {
      guards.set('any', { id: 'g:any', evaluate: () => ({ ok: true }) });
    }

    // Nodes
    for (const [id, config] of this.nodeConfigs) {
      nodes[id] = this.buildNode(id, config, actions, guards);
    }

    // Endpoints / pseudo-endpoints
    for (const [id, config] of this.endpointConfigs) {
      nodes[id] = this.buildEndpoint(id, config, actions, guards, rules, edges);
    }

    // Auto edges (simple linear from start through declared order)
    this.generateAutoEdges(edges, guards, nodes);

    // Custom edges
    for (const edgeConfig of this.customEdges) {
      if (!nodes[edgeConfig.from]) throw new Error(`Edge source node not found: ${edgeConfig.from}`);
      if (!nodes[edgeConfig.to]) throw new Error(`Edge target node not found: ${edgeConfig.to}`);
      edges.push(this.buildEdge(edgeConfig, guards, rules));
    }

    // Global allRequired guard (built after nodes recorded their completion fields)
    if (this.requiredNodes.length > 0 && !guards.has('allRequired')) {
      guards.set('allRequired', this.buildAllRequiredGuard());
    }

    const graphDef: GraphDef<Ctx<G, I>> = {
      id: this.graphId,
      nodes,
      edges,
      rules: Array.from(rules.values()).filter((r): r is GraphRule<Ctx<G, I>> => 'scope' in r),
      onAnyStep: this._onAnyStep.length ? this._onAnyStep : undefined,
      onAnyError: this._onAnyError.length ? this._onAnyError : undefined,
    };

    return graphDef;
  }

  /**
   * Build runtime options for graph execution.
   * 
   * Returns `GraphRuntimeOptions` containing execution hooks like `selectEdge`.
   * These are separate from the declarative `GraphDef`.
   * 
   * @example
   * ```typescript
   * const graphDef = builder.build();
   * const runtimeOptions = builder.buildRuntimeOptions();
   * 
   * const manager = new Manager(graphDef, runtimeOptions);
   * ```
   */
  buildRuntimeOptions(): GraphRuntimeOptions<Ctx<G, I>> {
    return {
      selectEdge: this._selectEdge ?? ((cands: EdgeDef<Ctx<G, I>>[]) => 
        cands.sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0))[0] ?? null
      ),
    };
  }

  /**
   * Build a backward-compatible `Graph` object with runtime options attached.
   * 
   * **Deprecated:** Use `build()` + `buildRuntimeOptions()` separately instead.
   * This method exists for backward compatibility only.
   * 
   * @deprecated Use `build()` and `buildRuntimeOptions()` separately
   */
  buildLegacy(): Graph<Ctx<G, I>> {
    const graphDef = this.build();
    const runtimeOptions = this.buildRuntimeOptions();
    
    const graph = graphDef as Graph<Ctx<G, I>> & { 
      __runtimeOptions?: GraphRuntimeOptions<Ctx<G, I>>;
      __graphBus?: any;
      __nodeBus?: any;
    };
    
    graph.__runtimeOptions = runtimeOptions;
    graph.__graphBus = this.graphBus;
    graph.__nodeBus = this.nodeBus;
    
    return graph as Graph<Ctx<G, I>>;
  }

  // ---------------------------------------------------------------------------
  // Plugin System
  // ---------------------------------------------------------------------------

  /**
   * Register a plugin that can contribute node handlers and/or services.
   *
   * Node handlers are keyed by an arbitrary string (commonly node id or a custom
   * node "type" field). At execution time you can look up the handler using
   * whatever keying strategy you choose.
   * 
   * Services are stored and injected into ctx.services during execution.
   * 
   * @example
   * ```typescript
   * // Register node handlers
   * graph.use({
   *   nodes: {
   *     llm: llmHandler,
   *     embedding: embeddingHandler
   *   }
   * });
   * 
   * // Register services
   * graph.use({
   *   services: {
   *     secrets: secretsAdapter,
   *     store: storeAdapter
   *   }
   * });
   * 
   * // Register both with lifecycle
   * graph.use({
   *   name: 'my-plugin',
   *   version: '1.0.0',
   *   nodes: { llm: llmHandler },
   *   services: { secrets: secretsAdapter },
   *   async onInit(services) {
   *     // Initialize resources
   *   },
   *   async onDispose(services) {
   *     // Clean up resources
   *   }
   * });
   * ```
   */
  use(plugin: Plugin<Ctx<G, I>, NodeDef<Ctx<G, I>>>): this {
    // Store plugin for lifecycle management
    this.plugins.push(plugin);
    
    // Register node handlers
    if (plugin.nodes) {
      for (const [type, handler] of Object.entries(plugin.nodes)) {
        this.nodeHandlers.set(type, handler as NodeHandler<Ctx<G, I>, NodeDef<Ctx<G, I>>>);
      }
    }
    
    // Register services
    if (plugin.services) {
      for (const [name, service] of Object.entries(plugin.services)) {
        this.services.set(name, service);
      }
    }
    
    return this;
  }
  
  /**
   * Get all registered services.
   * 
   * **Note:** This is primarily for debugging and setup. In production code,
   * access services via `ctx.services` for portability and testability.
   * 
   * @returns Map of service name to service instance
   */
  getServices(): ReadonlyMap<string, any> {
    return this.services;
  }
  
  /**
   * Initialize all registered plugins.
   * 
   * Calls the `onInit` lifecycle hook for each plugin that defines one.
   * Each plugin receives only its own services, not the merged registry.
   * This should be called once when creating a Manager instance.
   * 
   * @internal
   */
  async initializePlugins(): Promise<void> {
    for (const plugin of this.plugins) {
      if (plugin.onInit && plugin.services) {
        // Pass only this plugin's services
        await plugin.onInit({ services: plugin.services });
      }
    }
  }
  
  /**
   * Dispose all registered plugins.
   * 
   * Calls the `onDispose` lifecycle hook for each plugin that defines one.
   * Each plugin receives only its own services for cleanup.
   * This should be called when disposing a Manager instance.
   * 
   * @internal
   */
  async disposePlugins(): Promise<void> {
    // Dispose in reverse order
    for (let i = this.plugins.length - 1; i >= 0; i--) {
      const plugin = this.plugins[i];
      if (plugin.onDispose && plugin.services) {
        // Pass only this plugin's services
        await plugin.onDispose({ services: plugin.services });
      }
    }
  }

  /**
   * Execute a single node using a registered plugin handler.
   *
   * @param key - Lookup key for the handler (node id or custom type)
   * @param node - Node definition to execute
   * @param ctx - Current graph context
   * @param meta - Execution metadata (run id, step index)
   */
  async executeNode(
    key: string,
    node: NodeDef<Ctx<G, I>>,
    ctx: Ctx<G, I>,
    meta: { runId: string; step: number }
  ): Promise<Ctx<G, I>> {
    const handler = this.nodeHandlers.get(key);
    if (!handler) {
      throw new Error(`Unknown node handler key: ${key}`);
    }
    return handler({ ctx, node, ...meta });
  }

  // ---------------------------------------------------------------------------
  // Validation
  // ---------------------------------------------------------------------------

  validate(): string[] {
    const issues: string[] = [];
    if (!this.startNode) issues.push('No start node configured.');
    if (this.startNode && !this.nodeConfigs.has(this.startNode) && !this.endpointConfigs.has(this.startNode)) {
      issues.push(`Start node '${this.startNode}' not found in node/endpoint configs.`);
    }
    // Required nodes without autoGuard (warn)
    for (const id of this.requiredNodes) {
      const cfg = this.nodeConfigs.get(id);
      const hasField = (cfg as any)?.autoGuard !== undefined;
      if (!hasField) issues.push(`Required node '${id}' has no autoGuard; "allRequired" will check default 'complete'.`);
    }
    // Endpoints with remediation but zero targets
    for (const [id, cfg] of this.endpointConfigs) {
      if (cfg.remediation && (!cfg.remediation.targets || cfg.remediation.targets.length === 0)) {
        issues.push(`Endpoint '${id}' has remediation configured but no targets.`);
      }
    }
    return issues;
  }

  // ---------------------------------------------------------------------------
  // Internals: Node / Endpoint builders
  // ---------------------------------------------------------------------------

  private buildNode(
    id: string,
    config: NodeConfig<I, G>,
    actions: Map<string, Action<Ctx<G, I>>>,
    guards: Map<string, Guard<Ctx<G, I>>>
  ): NodeDef<Ctx<G, I>> {
    const alias = config.alias ?? id;
    const label = config.label ?? id;

    // Collect node execute actions (auto + custom)
    const execute: Action<Ctx<G, I>>[] = [];

    // Check if node has a type that maps to a plugin handler
    const nodeType = (config as any).type as string | undefined;
    if (nodeType) {
      const handler = this.nodeHandlers.get(nodeType);
      if (!handler) {
        throw new Error(`No plugin handler registered for node type "${nodeType}". Did you forget to .use() the plugin?`);
      }
      
      // Create an action that invokes the plugin handler
      const pluginAction: Action<Ctx<G, I>> = {
        id: `plugin-${nodeType}-${id}`,
        description: `Plugin handler for type: ${nodeType}`,
        run: async (ctx: Ctx<G, I>): Promise<Ctx<G, I>> => {
          // Build a temporary node def for the handler
          const tempNode: NodeDef<Ctx<G, I>> = {
            id,
            alias: config.alias ?? id,
            label: config.label ?? id,
            meta: config.meta ?? {},
            isEndpoint: !!config.isEndpoint,
          };
          
          // Invoke the plugin handler
          return await handler({
            ctx,
            node: tempNode,
            runId: 'plugin-invocation',
            step: 0
          });
        }
      };
      
      actions.set(pluginAction.id, pluginAction);
      execute.push(pluginAction);
    }

    if ((config as any).action) {
      const auto = this.generateAction(id, (config as any).action) as Action<Ctx<G, I>>;
      if (!auto?.id) throw new Error(`Generated action for node "${id}" must have an id`);
      if (actions.has(auto.id)) {
        throw new Error(`Duplicate action id "${auto.id}" for node "${id}"`);
      }
      actions.set(auto.id, auto);
      execute.push(auto);
    }

    if ((config as any).execute?.length) {
      for (const a of (config as any).execute) {
        if (!a?.id) throw new Error(`Custom execute action missing id on node "${id}"`);
        if (actions.has(a.id)) throw new Error(`Duplicate action id "${a.id}" on node "${id}"`);
        actions.set(a.id, a);
        execute.push(a);
      }
    }

    // Auto-guard: mark completion field and materialize guard
    if ((config as any).autoGuard) {
      const fieldName = typeof (config as any).autoGuard === 'string' ? (config as any).autoGuard : 'complete';
      this.completionField.set(id, fieldName); // keep keyed by canonical node id
      const g = this.generateCompletionGuard(id, fieldName) as Guard<Ctx<G, I>>;
      if (!g?.id) throw new Error(`Generated completion guard for node "${id}" must have an id`);
      if (guards.has(g.id)) throw new Error(`Duplicate guard id "${g.id}" for node "${id}"`);
      guards.set(g.id, g);
    }

    // Normalize node event handlers (on.* must be arrays if present)
    let on: Partial<Record<NodeEventName, NodeEventHandler<G, I>[]>> | undefined;
    if ((config as any).on) {
      on = {};
      (['NodeEnter', 'NodeExecute', 'NodeExit', 'NodeError'] as const).forEach(k => {
        const v = (config as any).on![k];
        if (v && v.length) (on as any)[k] = [...v];
      });
      if (Object.keys(on).length === 0) on = undefined;
    }

    // Resolve policy with graph defaults
    const policy = {
      timeoutMs: (config as any).policy?.timeoutMs ?? this.defaults?.nodeTimeoutMs ?? undefined,
      retries: (config as any).policy?.retries ?? this.defaults?.nodeRetries ?? 0,
      retryDelayMs: (config as any).policy?.retryDelayMs ?? this.defaults?.nodeRetryDelayMs ?? 150,
    };

    // Assemble final node definition
    const def: NodeDef<Ctx<G, I>> = {
      id,
      alias,
      label,
      meta: { ...(config.meta ?? {}) },
      action: (config as any).action as any,
      autoGuard: (config as any).autoGuard,
      required: !!(config as any).required,
      isEndpoint: !!config.isEndpoint,
      execute: execute.length ? execute : undefined,
      onEnter: (config as any).onEnter?.length ? [...(config as any).onEnter] : undefined,
      onError: (config as any).onError, // Node-level error hook (optional)
      on,                     // Node-scope event handlers (optional)
      policy,                 // Local execution policy (resolved)
    };

    return def;
  }

  private buildEndpoint(
    id: string,
    config: EndpointConfig<I>,
    actions: Map<string, Action<Ctx<G, I>>>,
    guards: Map<string, Guard<Ctx<G, I>>>,
    rules: Map<string, Rule<Ctx<G, I>> | GraphRule<Ctx<G, I>>>,
    edges: EdgeDef<Ctx<G, I>>[]
  ): NodeDef<Ctx<G, I>> {
    const isTerminal = !config.remediation;

    if (config.execute?.length) {
      for (const a of config.execute) {
        if (!a?.id) throw new Error(`Endpoint action missing id on node "${id}"`);
        if (actions.has(a.id)) throw new Error(`Duplicate action id "${a.id}" on endpoint "${id}"`);
        actions.set(a.id, a as unknown as Action<Ctx<G, I>>);
      }
    }

    // Pseudo-endpoint with remediation
    if (config.remediation) {
      this.generateRemediationFlow(id, config.remediation, guards, rules, edges);
    }

    return {
      id,
      alias: id,
      label: id,
      meta: {},
      execute: (config.execute as unknown as Action<Ctx<G, I>>[]) || undefined,
      isEndpoint: isTerminal,
    };
  }

  // ---------------------------------------------------------------------------
  // Internals: Actions
  // ---------------------------------------------------------------------------

  private generateAction(nodeId: string, config: NodeActionConfig<I>): Action<Ctx<G, I>> {
    if ((config as any).custom) return { id: `a:${nodeId}`, run: (config as any).custom as any };
    if ((config as any).setFrom) return this.generateSetFromAction(nodeId, (config as any).setFrom);
    if ((config as any).loop)   return this.generateLoopAction(nodeId, (config as any).loop);
    return { id: `a:${nodeId}`, run: (ctx) => ctx }; // no-op
  }

  private generateSetFromAction(nodeId: string, path: string): Action<Ctx<G, I>> {
    return {
      id: `a:${nodeId}`,
      run: (ctx) => {
        const value = this.getNestedValue(ctx.injected, path);
        return propose(ctx, {
          op: 'set',
          path: `data.${nodeId}.${path.split('.').pop()}`,
          value,
          ts: Date.now(),
          by: nodeId
        }) as Ctx<G, I>;
      }
    };
  }

  private generateLoopAction(
    nodeId: string,
    config: { injectedKey: string; dataKey: string; addCommand?: string; doneCommand?: string; minCount?: number }
  ): Action<Ctx<G, I>> {
    const addCmd  = config.addCommand ?? 'add';
    const doneCmd = config.doneCommand ?? 'done';
    const min = config.minCount ?? 1;

    return {
      id: `a:${nodeId}`,
      run: (ctx) => {
        const seq = (ctx.injected as any)[config.injectedKey] ?? [doneCmd];
        const visit = ((ctx.node[nodeId]?.['visit'] ?? 0) as number) + 1;
        const cmd = seq[Math.min(visit - 1, seq.length - 1)];

        let n: any = propose(ctx, { op: 'set', path: `node.${nodeId}.visit`, value: visit, ts: Date.now(), by: nodeId });

        if (cmd === addCmd) {
          n = propose(n, { op: 'inc', path: `data.${config.dataKey}.count`, value: 1, ts: Date.now(), by: nodeId });
          n = propose(n, { op: 'set', path: `data.${config.dataKey}.complete`, value: false, ts: Date.now(), by: nodeId });
        } else {
          const count = (n.data as any)?.[config.dataKey]?.count ?? 0;
          n = propose(n, { op: 'set', path: `data.${config.dataKey}.complete`, value: count >= min, ts: Date.now(), by: nodeId });
        }

        return n as Ctx<G, I>;
      }
    };
  }

  // ---------------------------------------------------------------------------
  // Internals: Guards
  // ---------------------------------------------------------------------------

  private generateCompletionGuard(nodeId: string, fieldName: string): Guard<Ctx<G, I>> {
    return {
      id: `g:${nodeId}Complete`,
      evaluate: (ctx) => {
        const value = (ctx.data as any)?.[nodeId]?.[fieldName];
        return { ok: !!value };
      }
    };
  }

  private buildAllRequiredGuard(): Guard<Ctx<G, I>> {
    return {
      id: 'g:allRequired',
      evaluate: (ctx) => {
        for (const nodeId of this.requiredNodes) {
          const field = this.completionField.get(nodeId) ?? 'complete';
          const ok = !!(ctx.data as any)?.[nodeId]?.[field];
          if (!ok) return { ok: false, reason: `${nodeId}.${field} incomplete` };
        }
        return { ok: true };
      }
    };
  }

  // ---------------------------------------------------------------------------
  // Internals: Edges
  // ---------------------------------------------------------------------------

  private generateAutoEdges(
    edges: EdgeDef<Ctx<G, I>>[],
    guards: Map<string, Guard<Ctx<G, I>>>,
    nodes: Record<string, NodeDef<Ctx<G, I>>>
  ): void {
    const nodeIds = Array.from(this.nodeConfigs.keys());
    if (!nodeIds.length || !this.startNode) return;

    const startIdx = nodeIds.indexOf(this.startNode);
    if (startIdx === -1) return;

    for (let i = startIdx; i < nodeIds.length - 1; i++) {
      const from = nodeIds[i];
      const to = nodeIds[i + 1];
      if (!nodes[from] || !nodes[to]) continue;

      edges.push({
        id: `e:auto:${from}->${to}`,
        source: from,
        target: to,
        guards: [this.mustGet(guards, 'any', 'Guard')],
        priority: 0
      });
    }
  }

  private buildEdge(
    config: EdgeConfig,
    guards: Map<string, Guard<Ctx<G, I>>>,
    rules: Map<string, Rule<Ctx<G, I>> | GraphRule<Ctx<G, I>>>
  ): EdgeDef<Ctx<G, I>> {
    return {
      id: `e:${config.from}->${config.to}`,
      source: config.from,
      target: config.to,
      guards: (config.guards ?? []).map((gid) => this.mustGet(guards, gid, 'Guard')),
      rules:  (config.rules ?? []).map((rid) => {
        const r = this.mustGet(rules, rid, 'Rule');
        if ('scope' in r) {
          throw new Error(`GraphRule '${rid}' cannot be attached to an edge; use rule() for edge rules or graphRule() for graph-level rules.`);
        }
        return r as Rule<Ctx<G, I>>;
      }),
      priority: config.priority ?? 0
    };
  }

  // ---------------------------------------------------------------------------
  // Internals: Remediation Flow
  // ---------------------------------------------------------------------------

  private generateRemediationFlow(
    pseudoEndpointId: string,
    config: RemediationConfig,
    guards: Map<string, Guard<Ctx<G, I>>>,
    rules: Map<string, Rule<Ctx<G, I>> | GraphRule<Ctx<G, I>>>,
    edges: EdgeDef<Ctx<G, I>>[]
  ): void {
    const maxRounds = config.maxRounds ?? 5;
    const budgetGuardId = config.budgetGuard ?? 'g:underRemediationBudget';

    // Budget guard
    if (!guards.has(budgetGuardId)) {
      guards.set(budgetGuardId, {
        id: budgetGuardId,
        evaluate: (ctx) => {
          const rounds = (((ctx.data as any)?.__remRounds ?? 0) as number);
          return { ok: rounds < maxRounds };
        }
      });
    }

    // Over-budget helper (inverse)
    const overBudgetId = `g:rem:${pseudoEndpointId}:overBudget`;
    if (!guards.has(overBudgetId)) {
      guards.set(overBudgetId, {
        id: overBudgetId,
        evaluate: (ctx) => {
          const rounds = (((ctx.data as any)?.__remRounds ?? 0) as number);
          return { ok: rounds >= maxRounds };
        }
      });
    }

    // Bump remediation rounds rule
    const bumpRuleId = 'r:bumpRemediation';
    if (!rules.has(bumpRuleId)) {
      rules.set(bumpRuleId, {
        id: bumpRuleId,
        when: () => ({ ok: true }),
        then: (ctx) => {
          const v = (((ctx.data as any)?.__remRounds ?? 0) as number) + 1;
          return propose(ctx, { op: 'set', path: 'data.__remRounds', value: v, ts: Date.now(), by: 'remediation' }) as Ctx<G, I>;
        }
      });
    }

    // Needs guards per target (only route to incomplete sections)
    const needsGuardIds: string[] = [];
    for (const target of config.targets) {
      const field = this.completionField.get(target) ?? 'complete';
      const needsGuardId = `g:needs:${target}`;
      if (!guards.has(needsGuardId)) {
        guards.set(needsGuardId, {
          id: needsGuardId,
          evaluate: (ctx) => ({ ok: !((ctx.data as any)?.[target]?.[field]) })
        });
      }
      needsGuardIds.push(needsGuardId);
    }

    // Nothing-to-fix helper: all targets complete
    const nothingToFixId = `g:rem:${pseudoEndpointId}:nothingToFix`;
    if (!guards.has(nothingToFixId)) {
      guards.set(nothingToFixId, {
        id: nothingToFixId,
        evaluate: (ctx) => {
          return {
            ok: !config.targets.some((t) => {
              const field = this.completionField.get(t) ?? 'complete';
              return !((ctx.data as any)?.[t]?.[field]);
            })
          };
        }
      });
    }

    // Edges: pseudo-endpoint -> each needed target (budget + needs guard)
    config.targets.forEach((target, idx) => {
      edges.push({
        id: `e:rem:${pseudoEndpointId}->${target}:${idx}`,
        source: pseudoEndpointId,
        target,
        guards: [
          this.mustGet(guards, budgetGuardId, 'Guard'),
          this.mustGet(guards, `g:needs:${target}`, 'Guard'),
        ],
        rules: [ this.mustGet(rules, bumpRuleId, 'Rule') as Rule<Ctx<G, I>> ],
        priority: idx
      });
    });

    // NOTE: wire `nothingToFixId` and `overBudgetId` externally with edge()
    // e.g. edge({ from: pseudoEndpointId, to: 'EndIncomplete', guards: [ nothingToFixId ] })
    //      edge({ from: pseudoEndpointId, to: 'EndIncomplete', guards: [ overBudgetId ] })
  }

  // ---------------------------------------------------------------------------
  // Utilities
  // ---------------------------------------------------------------------------

  /**
   * Create a Manager instance with this graph.
   * 
   * This is a convenience method that uses `buildLegacy()` for backward compatibility.
   * 
   * @example
   * ```typescript
   * const manager = new ManagedCyclicGraph()
   *   .node('start', { label: 'Start' })
   *   .build()
   *   .createManager();
   * ```
   */
  createManager(options?: { maxSteps?: number }): Manager<Ctx<G, I>> {
    const graph = this.buildLegacy();
    return new Manager(graph, options);
  }

  private getNestedValue(obj: any, path: string): any {
    return path.split('.').reduce((curr, key) => curr?.[key], obj);
  }

  private mustGet<T>(map: Map<string, T>, id: string, kind: string): T {
    const v = map.get(id);
    if (!v) throw new Error(`${kind} not found: ${id}`);
    return v;
  }

  private randid() {
    return Math.random().toString(36).slice(2) + Date.now().toString(36);
  }
}
