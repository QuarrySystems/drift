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
 * Error Types and Interfaces for MCG
 * 
 * Provides structured error information for better debugging and error handling.
 */

/**
 * Detailed error information captured during graph execution.
 */
export interface ExecutionError {
  /** Error message */
  message: string;
  
  /** Node ID where the error occurred */
  nodeId: string;
  
  /** Action ID within the node (if applicable) */
  actionId?: string;
  
  /** Error stack trace */
  stack?: string;
  
  /** Original error cause */
  cause?: unknown;
  
  /** Timestamp when error occurred */
  timestamp: number;
  
  /** Additional context data at time of error */
  contextSnapshot?: {
    data?: Record<string, unknown>;
    path?: string[];
  };
}

/**
 * Execution trace entry for a single node execution.
 */
export interface TraceEntry {
  /** Node ID */
  nodeId: string;
  
  /** Node label (if provided) */
  label?: string;
  
  /** Execution status */
  status: 'pending' | 'running' | 'completed' | 'failed' | 'skipped';
  
  /** Start timestamp */
  startTime: number;
  
  /** End timestamp (if completed or failed) */
  endTime?: number;
  
  /** Duration in milliseconds */
  duration?: number;
  
  /** Actions executed within this node */
  actions?: Array<{
    actionId: string;
    status: 'completed' | 'failed';
    duration: number;
    error?: string;
  }>;
  
  /** Error information (if failed) */
  error?: ExecutionError;
}

/**
 * Complete execution trace for a graph run.
 */
export interface ExecutionTrace {
  /** Run ID */
  runId: string;
  
  /** Overall status */
  status: 'pending' | 'running' | 'completed' | 'failed';
  
  /** Start timestamp */
  startTime: number;
  
  /** End timestamp (if completed or failed) */
  endTime?: number;
  
  /** Total duration in milliseconds */
  duration?: number;
  
  /** Ordered list of node executions */
  entries: TraceEntry[];
  
  /** Path taken through the graph */
  path: string[];
}

/**
 * Timeline event for visualization and debugging.
 */
export interface TimelineEvent {
  /** Event type */
  type: 'run_start' | 'run_end' | 'node_start' | 'node_end' | 'action_start' | 'action_end' | 'error';
  
  /** Timestamp relative to run start (ms) */
  timestamp: number;
  
  /** Node ID (if applicable) */
  nodeId?: string;
  
  /** Action ID (if applicable) */
  actionId?: string;
  
  /** Event status */
  status?: 'success' | 'failure' | 'timeout';
  
  /** Duration (for end events) */
  duration?: number;
  
  /** Error information (if applicable) */
  error?: {
    message: string;
    stack?: string;
  };
  
  /** Additional metadata */
  metadata?: Record<string, unknown>;
}

/**
 * Complete timeline for a graph run.
 */
export interface ExecutionTimeline {
  /** Run ID */
  runId: string;
  
  /** Timeline events in chronological order */
  events: TimelineEvent[];
  
  /** Total duration */
  totalDuration: number;
  
  /** Summary statistics */
  stats: {
    totalNodes: number;
    completedNodes: number;
    failedNodes: number;
    totalActions: number;
    errors: number;
  };
}

/**
 * Options for debug logging.
 */
export interface DebugOptions {
  /** Enable debug mode */
  enabled: boolean;
  
  /** Log level */
  logLevel?: 'error' | 'warn' | 'info' | 'debug' | 'verbose';
  
  /** Include context snapshots in logs */
  includeContext?: boolean;
  
  /** Include timing information */
  includeTiming?: boolean;
  
  /** Custom logger function */
  logger?: (level: string, message: string, meta?: Record<string, unknown>) => void;
}
