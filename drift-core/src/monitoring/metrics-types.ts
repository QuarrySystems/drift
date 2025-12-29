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
 * Metrics Types
 * 
 * Types for performance monitoring and metrics collection.
 */

/**
 * Node execution metrics
 */
export interface NodeExecutionMetrics {
  /** Node ID */
  nodeId: string;

  /** Number of executions */
  executions: number;

  /** Total duration in milliseconds */
  totalDuration: number;

  /** Average duration in milliseconds */
  avgDuration: number;

  /** Minimum duration in milliseconds */
  minDuration: number;

  /** Maximum duration in milliseconds */
  maxDuration: number;

  /** Number of errors */
  errors: number;

  /** Success rate (0-1) */
  successRate: number;

  /** Last execution timestamp */
  lastExecution?: number;
}

/**
 * Service call metrics
 */
export interface ServiceCallMetrics {
  /** Service name */
  serviceName: string;

  /** Method name */
  methodName: string;

  /** Number of calls */
  calls: number;

  /** Total duration in milliseconds */
  totalDuration: number;

  /** Average duration in milliseconds */
  avgDuration: number;

  /** Minimum duration in milliseconds */
  minDuration: number;

  /** Maximum duration in milliseconds */
  maxDuration: number;

  /** Number of errors */
  errors: number;

  /** Success rate (0-1) */
  successRate: number;

  /** Last call timestamp */
  lastCall?: number;
}

/**
 * Run metrics
 */
export interface RunMetrics {
  /** Run ID */
  runId: string;

  /** Start timestamp */
  startTime: number;

  /** End timestamp */
  endTime?: number;

  /** Total duration in milliseconds */
  totalDuration?: number;

  /** Run status */
  status: 'running' | 'completed' | 'failed';

  /** Number of nodes executed */
  nodesExecuted: number;

  /** Number of service calls */
  serviceCalls: number;

  /** Number of errors */
  errors: number;
}

/**
 * Overall metrics report
 */
export interface MetricsReport {
  /** Report generation timestamp */
  timestamp: number;

  /** Total duration across all runs */
  totalDuration: number;

  /** Number of runs */
  totalRuns: number;

  /** Node-level metrics */
  nodeMetrics: Record<string, NodeExecutionMetrics>;

  /** Service-level metrics */
  serviceMetrics: Record<string, ServiceCallMetrics>;

  /** Run-level metrics */
  runMetrics: RunMetrics[];

  /** Summary statistics */
  summary: {
    /** Total nodes executed */
    totalNodesExecuted: number;

    /** Total service calls */
    totalServiceCalls: number;

    /** Total errors */
    totalErrors: number;

    /** Average run duration */
    avgRunDuration: number;

    /** Success rate */
    successRate: number;
  };
}

/**
 * Metrics collection options
 */
export interface MetricsOptions {
  /** Whether to collect node metrics */
  collectNodeMetrics?: boolean;

  /** Whether to collect service metrics */
  collectServiceMetrics?: boolean;

  /** Whether to collect run metrics */
  collectRunMetrics?: boolean;

  /** Maximum number of runs to keep in memory */
  maxRuns?: number;

  /** Whether to track detailed timing */
  detailedTiming?: boolean;
}

/**
 * Individual metric data point
 */
export interface MetricDataPoint {
  /** Timestamp */
  timestamp: number;

  /** Duration in milliseconds */
  duration: number;

  /** Whether the operation succeeded */
  success: boolean;

  /** Error message if failed */
  error?: string;
}
