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
 * Middleware System
 * 
 * Provides extensibility points for monitoring, debugging, testing, and tracing
 * without invasive core changes. Middleware observes execution lifecycle events.
 * 
 * @packageDocumentation
 */

import type { Ctx } from './context';
import type { ExecutionError } from './errors';

// ============================================================================
// Lifecycle Event Types
// ============================================================================

/**
 * Event fired when a node starts execution
 */
export interface NodeStartEvent<TCtx extends Ctx = Ctx> {
  /** Node identifier */
  nodeId: string;
  
  /** Event timestamp (ms since epoch) */
  timestamp: number;
  
  /** Current context state */
  context: TCtx;
  
  /** Run identifier */
  runId: string;
  
  /** Graph identifier */
  graphId: string;
}

/**
 * Event fired when a node completes execution
 */
export interface NodeEndEvent<TCtx extends Ctx = Ctx> {
  /** Node identifier */
  nodeId: string;
  
  /** Event timestamp (ms since epoch) */
  timestamp: number;
  
  /** Duration in milliseconds */
  duration: number;
  
  /** Updated context state */
  context: TCtx;
  
  /** Run identifier */
  runId: string;
  
  /** Graph identifier */
  graphId: string;
  
  /** Whether node execution succeeded */
  success: boolean;
  
  /** Error if node failed */
  error?: ExecutionError;
}

/**
 * Event fired when a service method is called
 */
export interface ServiceCallStartEvent {
  /** Service name */
  service: string;
  
  /** Method name */
  method: string;
  
  /** Method arguments */
  args: unknown[];
  
  /** Event timestamp (ms since epoch) */
  timestamp: number;
  
  /** Run identifier */
  runId: string;
  
  /** Node identifier (if called from a node) */
  nodeId?: string;
}

/**
 * Event fired when a service method completes
 */
export interface ServiceCallEndEvent {
  /** Service name */
  service: string;
  
  /** Method name */
  method: string;
  
  /** Method arguments */
  args: unknown[];
  
  /** Event timestamp (ms since epoch) */
  timestamp: number;
  
  /** Duration in milliseconds */
  duration: number;
  
  /** Run identifier */
  runId: string;
  
  /** Node identifier (if called from a node) */
  nodeId?: string;
  
  /** Whether call succeeded */
  success: boolean;
  
  /** Result value (if successful) */
  result?: unknown;
  
  /** Error (if failed) */
  error?: Error;
}

/**
 * Event fired when an error occurs during execution
 */
export interface ErrorEvent {
  /** Error object */
  error: ExecutionError;
  
  /** Event timestamp (ms since epoch) */
  timestamp: number;
  
  /** Run identifier */
  runId: string;
  
  /** Graph identifier */
  graphId: string;
  
  /** Node identifier where error occurred */
  nodeId?: string;
  
  /** Whether error is recoverable */
  recoverable: boolean;
}

/**
 * Event fired when a snapshot is saved
 */
export interface SnapshotEvent<TCtx extends Ctx = Ctx> {
  /** Run identifier */
  runId: string;
  
  /** Graph identifier */
  graphId: string;
  
  /** Snapshot version */
  version: number;
  
  /** Node identifier where snapshot was taken */
  nodeId: string;
  
  /** Context state (after data protection applied) */
  context: TCtx;
  
  /** Event timestamp (ms since epoch) */
  timestamp: number;
}

// ============================================================================
// Middleware Interface
// ============================================================================

/**
 * Middleware interface for observing graph execution lifecycle.
 * 
 * Middleware provides extensibility without modifying core execution logic.
 * All hooks are optional and called in registration order.
 * 
 * Middleware is **observer-only** in v1.0 - it cannot modify events or execution flow.
 * 
 * @example
 * ```typescript
 * const loggingMiddleware: Middleware = {
 *   name: 'logging',
 *   version: '1.0.0',
 *   
 *   async onNodeStart(event) {
 *     console.log(`Node ${event.nodeId} started`);
 *   },
 *   
 *   async onNodeEnd(event) {
 *     console.log(`Node ${event.nodeId} completed in ${event.duration}ms`);
 *   }
 * };
 * 
 * const manager = createManager(graphDef, {
 *   services: { secrets, store },
 *   middleware: [loggingMiddleware]
 * });
 * ```
 */
export interface Middleware<TCtx extends Ctx = Ctx> {
  /** Middleware name (for identification and debugging) */
  name: string;
  
  /** Middleware version (semantic versioning) */
  version: string;
  
  /**
   * Called when a node starts execution.
   * 
   * @param event - Node start event
   */
  onNodeStart?(event: NodeStartEvent<TCtx>): void | Promise<void>;
  
  /**
   * Called when a node completes execution.
   * 
   * @param event - Node end event
   */
  onNodeEnd?(event: NodeEndEvent<TCtx>): void | Promise<void>;
  
  /**
   * Called when a service method is invoked.
   * 
   * @param event - Service call start event
   */
  onServiceCallStart?(event: ServiceCallStartEvent): void | Promise<void>;
  
  /**
   * Called when a service method completes.
   * 
   * @param event - Service call end event
   */
  onServiceCallEnd?(event: ServiceCallEndEvent): void | Promise<void>;
  
  /**
   * Called when an error occurs during execution.
   * 
   * @param event - Error event
   */
  onError?(event: ErrorEvent): void | Promise<void>;
  
  /**
   * Called when a snapshot is saved.
   * Note: Context in event is AFTER data protection has been applied.
   * 
   * @param event - Snapshot event
   */
  onSnapshot?(event: SnapshotEvent<TCtx>): void | Promise<void>;
}

// ============================================================================
// Middleware Utilities
// ============================================================================

/**
 * Compose multiple middleware into a single middleware instance.
 * Hooks are called in the order middleware are provided.
 * 
 * @param middleware - Array of middleware to compose
 * @returns Composed middleware
 * 
 * @example
 * ```typescript
 * const composed = composeMiddleware([
 *   loggingMiddleware,
 *   metricsMiddleware,
 *   tracingMiddleware
 * ]);
 * ```
 */
export function composeMiddleware<TCtx extends Ctx = Ctx>(
  middleware: Middleware<TCtx>[]
): Middleware<TCtx> {
  return {
    name: 'composed',
    version: '1.0.0',
    
    async onNodeStart(event) {
      for (const m of middleware) {
        if (m.onNodeStart) {
          await m.onNodeStart(event);
        }
      }
    },
    
    async onNodeEnd(event) {
      for (const m of middleware) {
        if (m.onNodeEnd) {
          await m.onNodeEnd(event);
        }
      }
    },
    
    async onServiceCallStart(event) {
      for (const m of middleware) {
        if (m.onServiceCallStart) {
          await m.onServiceCallStart(event);
        }
      }
    },
    
    async onServiceCallEnd(event) {
      for (const m of middleware) {
        if (m.onServiceCallEnd) {
          await m.onServiceCallEnd(event);
        }
      }
    },
    
    async onError(event) {
      for (const m of middleware) {
        if (m.onError) {
          await m.onError(event);
        }
      }
    },
    
    async onSnapshot(event) {
      for (const m of middleware) {
        if (m.onSnapshot) {
          await m.onSnapshot(event);
        }
      }
    }
  };
}

/**
 * Create a no-op middleware (useful for testing or conditional middleware)
 * 
 * @returns No-op middleware
 */
export function createNoOpMiddleware<TCtx extends Ctx = Ctx>(): Middleware<TCtx> {
  return {
    name: 'noop',
    version: '1.0.0'
  };
}
