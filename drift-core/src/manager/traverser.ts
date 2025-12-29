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
 * Traverser - Pure Graph Execution Engine
 * 
 * The Traverser is responsible for executing individual steps in a graph.
 * It handles:
 * - Action execution with retries and idempotency
 * - Guard evaluation
 * - Rule application
 * - Edge selection
 * - Event emission
 * 
 * The Traverser is stateless and focuses purely on execution logic.
 */

import { Ctx, Action, Guard, Rule, commit, propose, EdgeDef } from "../core";
import type { ExecutionError } from "@quarry-systems/drift-contracts";
import {
  GraphWithEvents,
  Env,
  StepResult,
  StepOptions,
  ActionExecutionMeta,
  GuardResult,
  RuleResult,
  GraphEventBus,
  NodeEventBus
} from "./types";
import {
  defaultEnv,
  stableSortByPriority,
  pushUniqBounded,
  withTimeout
} from "./utils";

/**
 * Middleware callbacks for node lifecycle events
 */
export interface MiddlewareCallbacks<TCtx extends Ctx = Ctx> {
  onNodeStart?: (nodeId: string, ctx: TCtx, runId: string) => Promise<void>;
  onNodeEnd?: (nodeId: string, ctx: TCtx, runId: string, duration: number, success: boolean, error?: ExecutionError) => Promise<void>;
}

/**
 * Traverser executes graph steps with event emission and policy enforcement
 */
export class Traverser<TCtx extends Ctx = Ctx> {
  private graphBus?: GraphEventBus;
  private nodeBus?: NodeEventBus;
  private middlewareCallbacks?: MiddlewareCallbacks<TCtx>;

  constructor(
    public graph: GraphWithEvents<TCtx>,
    private env: Env = defaultEnv,
    middlewareCallbacks?: MiddlewareCallbacks<TCtx>
  ) {
    this.graphBus = graph.__graphBus;
    this.nodeBus = graph.__nodeBus;
    this.middlewareCallbacks = middlewareCallbacks;
  }

  /**
   * Create structured ExecutionError from caught error
   */
  private createExecutionError(
    err: unknown,
    nodeId: string,
    actionId?: string,
    ctx?: TCtx
  ): ExecutionError {
    const error = err as Error;
    return {
      message: error.message || String(err),
      nodeId,
      actionId,
      stack: error.stack,
      cause: err,
      timestamp: this.env.now(),
      contextSnapshot: ctx ? {
        data: ctx.data,
        path: (ctx.data['__path'] as string[]) || []
      } : undefined
    };
  }

  /**
   * Sort items by priority (stable sort)
   */
  private sort<T extends { priority?: number }>(items: T[] | undefined): T[] {
    return stableSortByPriority(items ?? []);
  }

  /**
   * Emit a node-level event
   */
  private emitNode(
    type: string,
    runId: string | undefined,
    step: number | undefined,
    nodeId: string,
    ctx: any
  ): void {
    this.nodeBus?.emit(type, {
      type,
      runId,
      step: step ?? 0,
      nodeId
    }, ctx);
  }

  /**
   * Emit a graph-level event
   */
  private emitGraph(type: string, payload: any, ctx: any): void {
    this.graphBus?.emit(type, { type, ...payload }, ctx);
  }

  /**
   * Run actions with retry logic and idempotency support
   * Supports both run(ctx) and run(ctx, meta) signatures
   */
  private async runActions(
    actions: Action<TCtx>[] | undefined,
    ctx: TCtx,
    meta: ActionExecutionMeta
  ): Promise<TCtx> {
    if (!actions?.length) return ctx;

    for (const action of this.sort(actions)) {
      let attempt = 0;
      let lastError: unknown;
      const runWithMeta = (action.run as any)?.length >= 2;
      const actionId = (action as any).id;

      while (true) {
        try {
          ctx = runWithMeta
            ? await (action.run as any)(ctx, { idempotencyKey: meta.idempotencyKey })
            : await action.run(ctx);
          break;
        } catch (err) {
          attempt++;
          lastError = err;

          // Call action-level error handler if present
          if (action.onError) {
            const maybeCtx = await action.onError(err, ctx);
            ctx = maybeCtx ?? ctx;
          }

          // Stop retrying if max attempts reached
          if (attempt > meta.retries) {
            // Create structured error and attach to error
            const executionError = this.createExecutionError(
              err,
              meta.nodeId || 'unknown',
              actionId,
              ctx
            );
            
            // Attach ExecutionError to the original error for Manager to access
            if (err instanceof Error) {
              (err as any).__executionError = executionError;
            }
            
            throw err;
          }

          // Wait before retry
          await new Promise(resolve => setTimeout(resolve, meta.retryDelayMs));
        }
      }
    }

    return ctx;
  }

  /**
   * Evaluate guards in priority order
   * Returns on first failure
   */
  private async passesGuards(
    guards: Guard<TCtx>[] | undefined,
    ctx: TCtx
  ): Promise<GuardResult> {
    if (!guards?.length) return { ok: true };

    const failed: string[] = [];

    for (const guard of this.sort(guards)) {
      const result = await guard.evaluate(ctx);
      if (!result.ok) {
        failed.push((guard as any)?.id ?? 'guard');
        return { ok: false, failed };
      }
    }

    return { ok: true };
  }

  /**
   * Apply rules in staged manner
   * All when() conditions must pass, then all then() effects are applied
   */
  private async applyRules(
    rules: Rule<TCtx>[] | undefined,
    ctx: TCtx
  ): Promise<RuleResult<TCtx>> {
    if (!rules?.length) return { ok: true, ctx };

    const failed: string[] = [];
    let staged = ctx;

    // Phase 1: Check all conditions
    for (const rule of this.sort(rules)) {
      const result = await rule.when(staged);
      if (!result.ok) {
        failed.push((rule as any)?.id ?? 'rule');
        return { ok: false, ctx, failed };
      }
    }

    // Phase 2: Apply all effects
    for (const rule of this.sort(rules)) {
      if (rule.then) {
        staged = await rule.then(staged);
      }
    }

    return { ok: true, ctx: staged };
  }

  /**
   * Select next edge based on guards and rules
   * Returns null if no valid edge found
   */
  private async selectNextEdge(
    nodeId: string,
    ctx: TCtx
  ): Promise<{ edge: EdgeDef<TCtx> | null; guardsFailed?: string[]; rulesFailed?: string[] }> {
    const edges = this.graph.edges.filter(e => e.source === nodeId);
    const sorted = this.sort(edges);

    for (const edge of sorted) {
      // Check guards
      const guardResult = await this.passesGuards(edge.guards, ctx);
      if (!guardResult.ok) {
        continue;
      }

      // Check rules
      const ruleResult = await this.applyRules(edge.rules, ctx);
      if (!ruleResult.ok) {
        return { edge: null, rulesFailed: ruleResult.failed };
      }

      // Edge is valid
      return { edge };
    }

    // No valid edge found - collect failed guards from all edges
    const allGuardsFailed: string[] = [];
    for (const edge of sorted) {
      const guardResult = await this.passesGuards(edge.guards, ctx);
      if (!guardResult.ok && guardResult.failed) {
        allGuardsFailed.push(...guardResult.failed);
      }
    }

    return {
      edge: null,
      guardsFailed: allGuardsFailed.length > 0 ? allGuardsFailed : undefined
    };
  }

  /**
   * Execute one step at the specified node
   * Returns the next node ID and updated context
   */
  async step(nodeId: string, ctx: TCtx, opts: StepOptions): Promise<StepResult<TCtx>> {
    const node = this.graph.nodes[nodeId];
    if (!node) {
      throw new Error(`Node ${nodeId} not found`);
    }

    // Mark current node in context
    ctx = propose(ctx, {
      op: 'set',
      path: 'data.__currentNode',
      value: node.id,
      ts: this.env.now(),
      by: 'traverser'
    }) as TCtx;

    // Add to path history
    ctx = pushUniqBounded(ctx, 'data.__path', node.id, opts.maxPath);

    // Call middleware onNodeStart hook
    const startTime = this.env.now();
    if (this.middlewareCallbacks?.onNodeStart && opts.runId) {
      await this.middlewareCallbacks.onNodeStart(nodeId, ctx, opts.runId);
    }

    // Emit NodeEnter event
    this.emitNode('NodeEnter', opts.runId, opts.step, node.id, ctx);

    // Execute node actions with optional timeout
    const executeNode = async () => {
      // Run onEnter actions
      ctx = await this.runActions(node.onEnter, ctx, {
        idempotencyKey: `${opts.idempotencyKey}:onEnter`,
        retries: opts.actionRetries,
        retryDelayMs: opts.actionRetryDelayMs,
        runId: opts.runId,
        step: opts.step,
        nodeId
      });
      ctx = commit(ctx, node.id);

      // Emit NodeExecute event
      this.emitNode('NodeExecute', opts.runId, opts.step, node.id, ctx);

      // Run execute actions
      ctx = await this.runActions(node.execute, ctx, {
        idempotencyKey: `${opts.idempotencyKey}:execute`,
        retries: opts.actionRetries,
        retryDelayMs: opts.actionRetryDelayMs,
        runId: opts.runId,
        step: opts.step,
        nodeId
      });
      ctx = commit(ctx, node.id);
    };

    // Apply timeout if specified
    if (opts.timeoutMs && Number.isFinite(opts.timeoutMs)) {
      try {
        await withTimeout(
          executeNode(),
          opts.timeoutMs,
          `Node ${nodeId} execution timed out after ${opts.timeoutMs}ms`
        );
      } catch (err) {
        this.emitNode('NodeTimeout', opts.runId, opts.step, node.id, ctx);
        throw err;
      }
    } else {
      await executeNode();
    }

    // Emit NodeExit event
    this.emitNode('NodeExit', opts.runId, opts.step, node.id, ctx);

    // Call middleware onNodeEnd hook (success case)
    const duration = this.env.now() - startTime;
    if (this.middlewareCallbacks?.onNodeEnd && opts.runId) {
      await this.middlewareCallbacks.onNodeEnd(nodeId, ctx, opts.runId, duration, true);
    }

    // Select next edge
    const { edge, guardsFailed, rulesFailed } = await this.selectNextEdge(nodeId, ctx);

    if (!edge) {
      return {
        next: null,
        ctx,
        stuck: {
          guardsFailed,
          rulesFailed
        }
      };
    }

    // Apply edge rules
    const ruleResult = await this.applyRules(edge.rules, ctx);
    if (!ruleResult.ok) {
      return {
        next: null,
        ctx,
        stuck: { rulesFailed: ruleResult.failed }
      };
    }

    ctx = ruleResult.ctx;

    // Run edge transit actions
    ctx = await this.runActions(edge.onTransit, ctx, {
      idempotencyKey: `${opts.idempotencyKey}:transit`,
      retries: opts.actionRetries,
      retryDelayMs: opts.actionRetryDelayMs,
      runId: opts.runId,
      step: opts.step,
      nodeId
    });
    ctx = commit(ctx, node.id);

    return {
      next: edge.target,
      ctx
    };
  }
}
