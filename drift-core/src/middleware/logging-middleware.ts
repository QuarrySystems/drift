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
 * Logging Middleware
 * 
 * Example middleware that logs execution lifecycle events to console.
 * Useful for development and debugging.
 */

import type { Middleware, Ctx } from '@quarry-systems/drift-contracts';

export interface LoggingMiddlewareOptions {
  /**
   * Whether to log node start/end events
   * @default true
   */
  logNodes?: boolean;
  
  /**
   * Whether to log service call events
   * @default false
   */
  logServiceCalls?: boolean;
  
  /**
   * Whether to log error events
   * @default true
   */
  logErrors?: boolean;
  
  /**
   * Whether to log snapshot events
   * @default false
   */
  logSnapshots?: boolean;
  
  /**
   * Custom logger function (defaults to console.log)
   */
  logger?: (message: string, data?: unknown) => void;
}

/**
 * Create a logging middleware instance.
 * 
 * @param options - Configuration options
 * @returns Logging middleware
 * 
 * @example
 * ```typescript
 * const manager = new Manager(graph, {
 *   middleware: [
 *     createLoggingMiddleware({
 *       logNodes: true,
 *       logErrors: true,
 *       logServiceCalls: false
 *     })
 *   ]
 * });
 * ```
 */
export function createLoggingMiddleware<TCtx extends Ctx = Ctx>(
  options: LoggingMiddlewareOptions = {}
): Middleware<TCtx> {
  const {
    logNodes = true,
    logServiceCalls = false,
    logErrors = true,
    logSnapshots = false,
    logger = console.log
  } = options;

  return {
    name: 'logging',
    version: '1.0.0',
    
    onNodeStart(event) {
      if (!logNodes) return;
      
      logger(`[MCG] Node started: ${event.nodeId}`, {
        runId: event.runId,
        graphId: event.graphId,
        timestamp: new Date(event.timestamp).toISOString()
      });
    },
    
    onNodeEnd(event) {
      if (!logNodes) return;
      
      const status = event.success ? '✓' : '✗';
      logger(`[MCG] Node ${status} completed: ${event.nodeId} (${event.duration}ms)`, {
        runId: event.runId,
        graphId: event.graphId,
        success: event.success,
        duration: event.duration,
        error: event.error?.message
      });
    },
    
    onServiceCallStart(event) {
      if (!logServiceCalls) return;
      
      logger(`[MCG] Service call: ${event.service}.${event.method}()`, {
        runId: event.runId,
        nodeId: event.nodeId,
        args: event.args
      });
    },
    
    onServiceCallEnd(event) {
      if (!logServiceCalls) return;
      
      const status = event.success ? '✓' : '✗';
      logger(`[MCG] Service ${status}: ${event.service}.${event.method}() (${event.duration}ms)`, {
        runId: event.runId,
        nodeId: event.nodeId,
        success: event.success,
        duration: event.duration,
        error: event.error?.message
      });
    },
    
    onError(event) {
      if (!logErrors) return;
      
      logger(`[MCG] ❌ Error: ${event.error.message}`, {
        runId: event.runId,
        graphId: event.graphId,
        nodeId: event.nodeId,
        recoverable: event.recoverable,
        stack: event.error.stack
      });
    },
    
    onSnapshot(event) {
      if (!logSnapshots) return;
      
      logger(`[MCG] 📸 Snapshot saved: v${event.version}`, {
        runId: event.runId,
        graphId: event.graphId,
        nodeId: event.nodeId,
        version: event.version
      });
    }
  };
}
