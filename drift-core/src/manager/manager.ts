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
 * Manager - Graph Execution Orchestrator
 * 
 * The Manager orchestrates graph execution by:
 * - Managing run lifecycle (start, resume, abort)
 * - Coordinating with Traverser for step execution
 * - Persisting snapshots via SnapshotStore
 * - Emitting graph-level events
 * - Enforcing execution limits and policies
 * 
 * The Manager is stateful and tracks multiple concurrent runs.
 */

import { Ctx, commit, licenseManager } from "../core";
import type { 
  DebugOptions, 
  ExecutionTrace, 
  TraceEntry, 
  ExecutionTimeline, 
  TimelineEvent,
  Middleware,
  ArtifactStore,
  NodeStartEvent,
  NodeEndEvent,
  ErrorEvent,
  SnapshotEvent,
  ExecutionError,
  ServiceRegistry,
  ServiceRunContext
} from "@quarry-systems/drift-contracts";
import type {
  UUID,
  RunSnapshot,
  RunState,
  RunStatus,
  ManagerOptions,
  StartOptions,
  ResumeOptions,
  Env,
  SnapshotStore,
  GraphWithEvents
} from "./types";
import { Traverser } from "./traverser";
import { InMemorySnapshotStore } from "./snapshot-store";
import { defaultEnv, toPlain } from "./utils";
import { mergeServices, validateRequiredServices, resolveServicesForRun } from '../services/service-injector';

/**
 * Default manager options
 */
const DEFAULT_OPTIONS: Required<Omit<ManagerOptions, 'env' | 'store' | 'debug' | 'middleware' | 'artifactStore' | 'services' | 'requiredServices'>> = {
  maxSteps: 1000,
  maxPath: 100,
  actionRetries: 2,
  actionRetryDelayMs: 100,
  snapshotEvery: 10,
  nodeTimeoutMs: 30000,
  serviceMergeStrategy: 'runtime-overrides'
};

/**
 * Manager orchestrates graph execution with persistence and lifecycle management
 */
export class Manager<TCtx extends Ctx = Ctx> {
  private traverser: Traverser<TCtx>;
  private store: SnapshotStore<TCtx>;
  private env: Env;
  private opts: Required<Omit<ManagerOptions, 'env' | 'store' | 'debug' | 'middleware' | 'artifactStore' | 'services' | 'requiredServices'>>;
  private debug?: DebugOptions;
  private middleware: Middleware<TCtx>[];
  private artifactStore?: ArtifactStore;
  private mergedServices: Record<string, unknown>;
  private requiredServices: string[];
  private runs = new Map<UUID, RunState>();
  private seqCounters = new Map<UUID, number>();
  
  // Trace and timeline collection
  private traces = new Map<UUID, TraceEntry[]>();
  private timelines = new Map<UUID, TimelineEvent[]>();
  private runStartTimes = new Map<UUID, number>();

  constructor(
    public graph: GraphWithEvents<TCtx>,
    options: ManagerOptions = {}
  ) {
    // Check license compliance
    licenseManager.checkCompliance();
    
    this.opts = { ...DEFAULT_OPTIONS, ...options };
    this.debug = options.debug;
    this.env = options.env ?? defaultEnv;
    this.store = options.store ?? new InMemorySnapshotStore<TCtx>();
    this.middleware = options.middleware ?? [];
    this.artifactStore = options.artifactStore;
    this.requiredServices = options.requiredServices ?? [];
    
    // Merge plugin services with runtime services
    const pluginServices = (this.graph as any).getServices 
      ? Object.fromEntries((this.graph as any).getServices())
      : {};
    const mergeResult = mergeServices(
      pluginServices,
      options.services ?? {},
      this.opts.serviceMergeStrategy
    );
    
    // Check for conflicts if strategy is 'error-on-conflict'
    if (mergeResult.conflicts && mergeResult.conflicts.length > 0) {
      throw new Error(
        `Service conflicts detected: ${mergeResult.conflicts.join(', ')}. ` +
        `Both plugin and runtime provide these services. ` +
        `Change serviceMergeStrategy to 'runtime-overrides' or 'plugin-overrides' to resolve.`
      );
    }
    
    this.mergedServices = mergeResult.services;
    
    // Validate required services
    if (this.requiredServices.length > 0) {
      validateRequiredServices(this.mergedServices, this.requiredServices);
    }
    
    // Pass middleware callbacks to Traverser
    this.traverser = new Traverser(graph, this.env, {
      onNodeStart: this.middleware.length > 0 
        ? (nodeId, ctx, runId) => this.callMiddlewareNodeStart(nodeId, ctx, runId)
        : undefined,
      onNodeEnd: this.middleware.length > 0
        ? (nodeId, ctx, runId, duration, success, error) => 
            this.callMiddlewareNodeEnd(nodeId, ctx, runId, duration, success, error)
        : undefined
    });
  }

  /**
   * Emit a graph-level event
   */
  private emitGraph(type: string, payload: any, ctx: any): void {
    this.graph.__graphBus?.emit(type, { type, ...payload }, ctx);
  }

  /**
   * Get next sequence number for a run
   */
  private nextSeq(runId: UUID): number {
    const current = this.seqCounters.get(runId) ?? 0;
    const next = current + 1;
    this.seqCounters.set(runId, next);
    return next;
  }

  /**
   * Record a trace entry for a node execution
   */
  private recordTrace(runId: UUID, entry: TraceEntry): void {
    const traces = this.traces.get(runId) || [];
    traces.push(entry);
    this.traces.set(runId, traces);
  }

  /**
   * Record a timeline event
   */
  private recordTimelineEvent(runId: UUID, event: TimelineEvent): void {
    const timeline = this.timelines.get(runId) || [];
    timeline.push(event);
    this.timelines.set(runId, timeline);
  }

  /**
   * Get relative timestamp for timeline events
   */
  private getRelativeTime(runId: UUID): number {
    const startTime = this.runStartTimes.get(runId) || this.env.now();
    return this.env.now() - startTime;
  }

  /**
   * Call middleware onNodeStart hooks
   */
  private async callMiddlewareNodeStart(
    nodeId: string,
    ctx: TCtx,
    runId: UUID
  ): Promise<void> {
    if (this.middleware.length === 0) return;

    const event: NodeStartEvent<TCtx> = {
      nodeId,
      timestamp: this.env.now(),
      context: ctx,
      runId,
      graphId: this.graph.id
    };

    for (const m of this.middleware) {
      if (m.onNodeStart) {
        await m.onNodeStart(event);
      }
    }
  }

  /**
   * Call middleware onNodeEnd hooks
   */
  private async callMiddlewareNodeEnd(
    nodeId: string,
    ctx: TCtx,
    runId: UUID,
    duration: number,
    success: boolean,
    error?: ExecutionError
  ): Promise<void> {
    if (this.middleware.length === 0) return;

    const event: NodeEndEvent<TCtx> = {
      nodeId,
      timestamp: this.env.now(),
      duration,
      context: ctx,
      runId,
      graphId: this.graph.id,
      success,
      error
    };

    for (const m of this.middleware) {
      if (m.onNodeEnd) {
        await m.onNodeEnd(event);
      }
    }
  }

  /**
   * Call middleware onError hooks
   */
  private async callMiddlewareError(
    error: ExecutionError,
    runId: UUID,
    nodeId?: string,
    recoverable = false
  ): Promise<void> {
    if (this.middleware.length === 0) return;

    const event: ErrorEvent = {
      error,
      timestamp: this.env.now(),
      runId,
      graphId: this.graph.id,
      nodeId,
      recoverable
    };

    for (const m of this.middleware) {
      if (m.onError) {
        await m.onError(event);
      }
    }
  }

  /**
   * Call middleware onSnapshot hooks
   */
  private async callMiddlewareSnapshot(
    runId: UUID,
    version: number,
    nodeId: string,
    ctx: TCtx
  ): Promise<void> {
    if (this.middleware.length === 0) return;

    const event: SnapshotEvent<TCtx> = {
      runId,
      graphId: this.graph.id,
      version,
      nodeId,
      context: ctx,
      timestamp: this.env.now()
    };

    for (const m of this.middleware) {
      if (m.onSnapshot) {
        await m.onSnapshot(event);
      }
    }
  }

  /**
   * Save a snapshot
   */
  private async save(
    runId: UUID,
    nodeId: string | null,
    ctx: TCtx,
    status: RunStatus,
    step: number,
    reason?: string,
    errorStack?: string,
    meta?: any,
    error?: any
  ): Promise<void> {
    const snapshot: RunSnapshot<TCtx> = {
      runId,
      graphId: this.graph.id,
      nodeId,
      ctx: toPlain(ctx),
      version: ctx.version,
      step,
      status,
      ts: this.env.now(),
      seq: this.nextSeq(runId),
      reason,
      errorStack,
      error,
      meta
    };

    await this.store.saveCurrent(snapshot);
    
    if (this.store.appendHistory) {
      await this.store.appendHistory(snapshot);
    }

    // Call middleware snapshot hooks (after data protection would be applied)
    if (nodeId) {
      await this.callMiddlewareSnapshot(runId, ctx.version, nodeId, ctx);
    }
  }

  /**
   * Initialize context with defaults
   */
  private async initContext(initialContext?: Partial<TCtx>, runId?: UUID): Promise<TCtx> {
    const actualRunId = runId ?? this.env.uid();
    
    // Resolve services for this run (handles per-run factories)
    const runContext: ServiceRunContext = {
      runId: actualRunId,
      graphId: this.graph.id,
      initialData: initialContext?.data as Record<string, unknown> | undefined,
      timestamp: this.env.now()
    };
    
    const resolvedServices = await resolveServicesForRun(this.mergedServices, runContext);
    
    // Services are provided via plugins or initialContext.services
    // Default to unknown type (empty object) if not provided
    const defaultCtx: Ctx<unknown, unknown, unknown> = {
      global: {},
      injected: {},
      services: resolvedServices,
      data: {},
      artifacts: {},
      node: {},
      timestamp: this.env.now(),
      runId: actualRunId,
      version: 0,
      journal: [],
      events: [],
      idempotency: {},
      metrics: {
        traversals: 0,
        errors: 0,
        byNode: {}
      }
    };

    return {
      ...defaultCtx,
      ...initialContext,
      // Ensure services from resolved services take precedence
      services: {
        ...resolvedServices,
        ...(initialContext?.services ?? {})
      }
    } as TCtx;
  }

  /**
   * Start a new run
   * 
   * @param options - Start options
   * @returns Run ID
   */
  async start(options: StartOptions<TCtx> = {}): Promise<UUID> {
    const runId = options.runId ?? this.env.uid();
    const startNode = options.startNode ?? this.findStartNode();

    if (!startNode) {
      throw new Error('No start node found in graph');
    }

    // Initialize context
    const ctx = await this.initContext(options.initialContext, runId);

    // Initialize run state
    this.runs.set(runId, {
      aborted: false,
      status: 'running',
      currentNode: startNode,
      step: 0
    });

    this.seqCounters.set(runId, 0);
    
    // Initialize trace and timeline collection
    this.traces.set(runId, []);
    this.timelines.set(runId, []);
    this.runStartTimes.set(runId, this.env.now());
    
    // Record run start timeline event
    this.recordTimelineEvent(runId, {
      type: 'run_start',
      timestamp: 0,
      status: 'success'
    });

    // Save initial snapshot
    await this.save(runId, startNode, ctx, 'running', 0, undefined, undefined, {
      lastNodeStartedAt: this.env.now()
    });

    // Emit start event
    this.emitGraph('RunStart', { runId, startNode }, ctx);

    // Execute the run
    await this.execute(runId, startNode, ctx);

    return runId;
  }

  /**
   * Resume an existing run from snapshot
   * 
   * @param options - Resume options
   */
  async resume(options: ResumeOptions): Promise<void> {
    const snapshot = await this.store.load(options.runId);

    if (!snapshot) {
      throw new Error(`No snapshot found for run ${options.runId}`);
    }

    if (snapshot.status !== 'running') {
      throw new Error(`Cannot resume run with status: ${snapshot.status}`);
    }

    if (!snapshot.nodeId) {
      throw new Error('Cannot resume: no current node in snapshot');
    }

    // Restore run state
    this.runs.set(options.runId, {
      aborted: false,
      status: 'running',
      currentNode: snapshot.nodeId,
      step: snapshot.step
    });

    this.seqCounters.set(options.runId, snapshot.seq);

    // Merge context overrides
    let ctx = snapshot.ctx;
    if (options.contextOverrides) {
      ctx = { ...ctx, ...options.contextOverrides } as TCtx;
    }

    // Emit resume event
    this.emitGraph('RunResume', { runId: options.runId, nodeId: snapshot.nodeId }, ctx);

    // Continue execution
    await this.execute(options.runId, snapshot.nodeId, ctx, snapshot.step);
  }

  /**
   * Abort a running execution
   * 
   * @param runId - Run to abort
   */
  async abort(runId: UUID): Promise<void> {
    const runState = this.runs.get(runId);

    if (!runState) {
      throw new Error(`Run ${runId} not found`);
    }

    runState.aborted = true;
    runState.status = 'aborted';

    // Load current snapshot to get context
    const snapshot = await this.store.load(runId);
    if (snapshot) {
      await this.save(
        runId,
        snapshot.nodeId,
        snapshot.ctx,
        'aborted',
        snapshot.step,
        'Aborted by user'
      );

      this.emitGraph('RunAbort', { runId }, snapshot.ctx);
    }
  }

  /**
   * Main execution loop
   */
  private async execute(
    runId: UUID,
    startNodeId: string,
    initialCtx: TCtx,
    startStep = 0
  ): Promise<void> {
    let nodeId: string | null = startNodeId;
    let ctx = initialCtx;
    let step = startStep;
    let status: RunStatus = 'running';

    const snapEvery = this.opts.snapshotEvery;
    const maxSteps = this.opts.maxSteps;

    while (nodeId && step < maxSteps) {
      // Check for abort
      const runState = this.runs.get(runId);
      if (runState?.aborted) {
        status = 'aborted';
        await this.save(runId, nodeId, ctx, status, step, 'Aborted');
        this.emitGraph('RunAbort', { runId, step, nodeId }, ctx);
        return;
      }

      step++;
      const curNodeForSnap = nodeId;
      const lastCtx = ctx;
      
      // Get node info for trace
      const node = this.graph.nodes[nodeId];
      const nodeStartTime = this.env.now();

      // Emit StepStart event
      this.emitGraph('StepStart', { runId, step, nodeId }, ctx);
      
      // Record node start timeline event
      this.recordTimelineEvent(runId, {
        type: 'node_start',
        timestamp: this.getRelativeTime(runId),
        nodeId,
        status: 'success'
      });

      // Execute step
      let result;
      try {
        result = await this.traverser.step(nodeId, ctx, {
          idempotencyKey: `${runId}:${step}`,
          maxPath: this.opts.maxPath,
          actionRetries: this.opts.actionRetries,
          actionRetryDelayMs: this.opts.actionRetryDelayMs,
          runId,
          step,
          timeoutMs: this.opts.nodeTimeoutMs
        });

        ctx = result.ctx;
        
        // Record successful node execution
        const nodeEndTime = this.env.now();
        const duration = nodeEndTime - nodeStartTime;
        
        this.recordTrace(runId, {
          nodeId,
          label: node?.label,
          status: 'completed',
          startTime: nodeStartTime,
          endTime: nodeEndTime,
          duration
        });
        
        // Record node end timeline event
        this.recordTimelineEvent(runId, {
          type: 'node_end',
          timestamp: this.getRelativeTime(runId),
          nodeId,
          status: 'success',
          duration
        });
      } catch (err) {
        // Handle step error
        status = 'failed';
        const errorStack = err instanceof Error ? err.stack : String(err);
        const reason = err instanceof Error ? err.message : 'Unknown error';
        
        // Extract ExecutionError if available (attached by Traverser)
        const executionError = (err as any).__executionError;
        
        // Record failed node execution
        const nodeEndTime = this.env.now();
        const duration = nodeEndTime - nodeStartTime;
        
        this.recordTrace(runId, {
          nodeId,
          label: node?.label,
          status: 'failed',
          startTime: nodeStartTime,
          endTime: nodeEndTime,
          duration,
          error: executionError
        });
        
        // Record error timeline event
        this.recordTimelineEvent(runId, {
          type: 'error',
          timestamp: this.getRelativeTime(runId),
          nodeId,
          status: 'failure',
          duration,
          error: {
            message: reason,
            stack: errorStack
          }
        });

        await this.save(runId, nodeId, ctx, status, step, reason, errorStack, undefined, executionError);
        this.emitGraph('RunError', { runId, step, nodeId, error: err }, ctx);
        
        this.runs.set(runId, { aborted: false, status, currentNode: nodeId, step });
        return;
      }

      const { next, stuck } = result;

      // Update meta with timing and stuck info
      const meta = {
        lastNodeEndedAt: this.env.now(),
        ...(next === null ? {
          stuckAtNode: nodeId,
          stuckReason: JSON.stringify(stuck ?? {})
        } : {})
      };

      // Emit stuck event if no next node
      if (next === null) {
        this.emitGraph('Stuck', {
          runId,
          step: step - 1,
          nodeId,
          guardsFailed: stuck?.guardsFailed,
          rulesFailed: stuck?.rulesFailed
        }, lastCtx);
      }

      // Periodic snapshot
      if (step % snapEvery === 0) {
        await this.save(runId, curNodeForSnap, lastCtx, 'running', step, undefined, undefined, meta);
      }

      // Emit StepEnd event
      this.emitGraph('StepEnd', { runId, step: step - 1, nodeId }, lastCtx);

      // Move to next node
      nodeId = next;
      this.runs.set(runId, { aborted: false, status: 'running', currentNode: nodeId, step });

      // Prepare meta for next node
      if (nodeId) {
        await this.save(runId, nodeId, lastCtx, 'running', step, undefined, undefined, {
          lastNodeStartedAt: this.env.now()
        });
      }
    }

    // Determine final status
    status = nodeId ? 'failed' : 'completed';
    const reason = nodeId == null
      ? 'Completed normally'
      : `Exceeded maxSteps=${maxSteps}`;

    await this.save(runId, nodeId, ctx, status, step, reason);
    this.runs.set(runId, { aborted: false, status, currentNode: nodeId, step });

    // Emit completion event
    const eventType = status === 'completed' ? 'RunComplete' : 'RunFailed';
    this.emitGraph(eventType, { runId, step, reason }, ctx);
  }

  /**
   * Find the start node in the graph
   */
  private findStartNode(): string | null {
    // Look for node with id 'start' or alias 'start'
    for (const [id, node] of Object.entries(this.graph.nodes)) {
      if (id === 'start' || node.alias === 'start') {
        return id;
      }
    }

    // Return first node if no explicit start
    const firstNode = Object.keys(this.graph.nodes)[0];
    return firstNode ?? null;
  }

  /**
   * Get current snapshot for a run
   */
  async getSnapshot(runId: UUID): Promise<RunSnapshot<TCtx> | null> {
    return this.store.load(runId);
  }

  /**
   * Get snapshot history for a run
   */
  async getHistory(runId: UUID, limit?: number): Promise<RunSnapshot<TCtx>[]> {
    return this.store.history(runId, limit);
  }

  /**
   * Get current run state
   */
  getRunState(runId: UUID): RunState | undefined {
    return this.runs.get(runId);
  }

  /**
   * Get all active run IDs
   */
  getActiveRuns(): UUID[] {
    return Array.from(this.runs.keys()).filter(runId => {
      const state = this.runs.get(runId);
      return state?.status === 'running';
    });
  }

  /**
   * Get execution trace for a run
   * 
   * @param runId - Run ID
   * @returns Execution trace with timing and status information
   */
  getExecutionTrace(runId: UUID): ExecutionTrace | null {
    const traces = this.traces.get(runId);
    const runState = this.runs.get(runId);
    const startTime = this.runStartTimes.get(runId);
    
    if (!traces || !startTime) {
      return null;
    }
    
    const status = runState?.status || 'completed';
    const endTime = traces.length > 0 ? traces[traces.length - 1].endTime : undefined;
    const duration = endTime ? endTime - startTime : undefined;
    
    // Build execution path
    const path = traces.map(t => t.nodeId);
    
    return {
      runId,
      status: status as any,
      startTime,
      endTime,
      duration,
      entries: traces,
      path
    };
  }

  /**
   * Get execution timeline for a run
   * 
   * @param runId - Run ID
   * @returns Timeline with events and statistics
   */
  getTimeline(runId: UUID): ExecutionTimeline | null {
    const events = this.timelines.get(runId);
    const traces = this.traces.get(runId);
    const startTime = this.runStartTimes.get(runId);
    
    if (!events || !startTime) {
      return null;
    }
    
    const totalDuration = events.length > 0 
      ? events[events.length - 1].timestamp 
      : 0;
    
    // Calculate statistics
    const totalNodes = traces?.length || 0;
    const completedNodes = traces?.filter(t => t.status === 'completed').length || 0;
    const failedNodes = traces?.filter(t => t.status === 'failed').length || 0;
    const errors = events.filter(e => e.type === 'error').length;
    
    // Count actions (estimate based on node executions)
    const totalActions = totalNodes; // Simplified - could be enhanced
    
    return {
      runId,
      events,
      totalDuration,
      stats: {
        totalNodes,
        completedNodes,
        failedNodes,
        totalActions,
        errors
      }
    };
  }
}
