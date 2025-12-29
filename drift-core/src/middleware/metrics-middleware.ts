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
 * Metrics Middleware
 * 
 * Collects execution metrics for performance monitoring and analysis.
 * Tracks node execution times, error rates, and service call performance.
 */

import type { Middleware, Ctx } from '@quarry-systems/drift-contracts';

export interface NodeMetrics {
  /** Total number of executions */
  executions: number;
  
  /** Total execution time in milliseconds */
  totalDuration: number;
  
  /** Average execution time in milliseconds */
  avgDuration: number;
  
  /** Minimum execution time in milliseconds */
  minDuration: number;
  
  /** Maximum execution time in milliseconds */
  maxDuration: number;
  
  /** Number of successful executions */
  successes: number;
  
  /** Number of failed executions */
  failures: number;
  
  /** Success rate (0-1) */
  successRate: number;
}

export interface ServiceMetrics {
  /** Total number of calls */
  calls: number;
  
  /** Total call time in milliseconds */
  totalDuration: number;
  
  /** Average call time in milliseconds */
  avgDuration: number;
  
  /** Number of successful calls */
  successes: number;
  
  /** Number of failed calls */
  failures: number;
  
  /** Success rate (0-1) */
  successRate: number;
}

export interface ExecutionMetrics {
  /** Metrics by node ID */
  nodes: Record<string, NodeMetrics>;
  
  /** Metrics by service.method */
  services: Record<string, ServiceMetrics>;
  
  /** Total number of errors */
  totalErrors: number;
  
  /** Total number of snapshots */
  totalSnapshots: number;
  
  /** Metrics collection start time */
  startTime: number;
  
  /** Metrics collection end time */
  endTime?: number;
}

/**
 * Create a metrics collection middleware.
 * 
 * @returns Metrics middleware with getMetrics() method
 * 
 * @example
 * ```typescript
 * const metricsMiddleware = createMetricsMiddleware();
 * 
 * const manager = new Manager(graph, {
 *   middleware: [metricsMiddleware]
 * });
 * 
 * await manager.start();
 * 
 * // Get collected metrics
 * const metrics = metricsMiddleware.getMetrics();
 * console.log('Average node duration:', metrics.nodes['myNode'].avgDuration);
 * ```
 */
export function createMetricsMiddleware<TCtx extends Ctx = Ctx>(): Middleware<TCtx> & {
  getMetrics(): ExecutionMetrics;
  reset(): void;
} {
  const metrics: ExecutionMetrics = {
    nodes: {},
    services: {},
    totalErrors: 0,
    totalSnapshots: 0,
    startTime: Date.now()
  };

  const updateNodeMetrics = (nodeId: string, duration: number, success: boolean) => {
    if (!metrics.nodes[nodeId]) {
      metrics.nodes[nodeId] = {
        executions: 0,
        totalDuration: 0,
        avgDuration: 0,
        minDuration: Infinity,
        maxDuration: 0,
        successes: 0,
        failures: 0,
        successRate: 0
      };
    }

    const node = metrics.nodes[nodeId];
    node.executions++;
    node.totalDuration += duration;
    node.avgDuration = node.totalDuration / node.executions;
    node.minDuration = Math.min(node.minDuration, duration);
    node.maxDuration = Math.max(node.maxDuration, duration);
    
    if (success) {
      node.successes++;
    } else {
      node.failures++;
    }
    
    node.successRate = node.successes / node.executions;
  };

  const updateServiceMetrics = (service: string, method: string, duration: number, success: boolean) => {
    const key = `${service}.${method}`;
    
    if (!metrics.services[key]) {
      metrics.services[key] = {
        calls: 0,
        totalDuration: 0,
        avgDuration: 0,
        successes: 0,
        failures: 0,
        successRate: 0
      };
    }

    const svc = metrics.services[key];
    svc.calls++;
    svc.totalDuration += duration;
    svc.avgDuration = svc.totalDuration / svc.calls;
    
    if (success) {
      svc.successes++;
    } else {
      svc.failures++;
    }
    
    svc.successRate = svc.successes / svc.calls;
  };

  const middleware: Middleware<TCtx> & { getMetrics(): ExecutionMetrics; reset(): void } = {
    name: 'metrics',
    version: '1.0.0',
    
    onNodeEnd(event) {
      updateNodeMetrics(event.nodeId, event.duration, event.success);
    },
    
    onServiceCallEnd(event) {
      updateServiceMetrics(event.service, event.method, event.duration, event.success);
    },
    
    onError() {
      metrics.totalErrors++;
    },
    
    onSnapshot() {
      metrics.totalSnapshots++;
    },
    
    getMetrics() {
      return {
        ...metrics,
        endTime: Date.now()
      };
    },
    
    reset() {
      metrics.nodes = {};
      metrics.services = {};
      metrics.totalErrors = 0;
      metrics.totalSnapshots = 0;
      metrics.startTime = Date.now();
      delete metrics.endTime;
    }
  };

  return middleware;
}
