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
 * Trace Types
 * 
 * Types for execution tracing and debugging.
 */

/**
 * Trace entry for a single execution step
 */
export interface TraceEntry {
  /** Entry ID */
  id: string;

  /** Node ID that was executed */
  nodeId: string;

  /** Timestamp when execution started */
  timestamp: number;

  /** Duration in milliseconds */
  duration: number;

  /** Input data */
  inputs?: Record<string, unknown>;

  /** Output data */
  outputs?: Record<string, unknown>;

  /** Error if execution failed */
  error?: {
    message: string;
    stack?: string;
    code?: string;
  };

  /** Execution status */
  status: 'success' | 'error' | 'skipped';

  /** Service calls made during this execution */
  serviceCalls?: ServiceCallTrace[];

  /** Metadata */
  metadata?: Record<string, unknown>;
}

/**
 * Service call trace
 */
export interface ServiceCallTrace {
  /** Service name */
  serviceName: string;

  /** Method name */
  methodName: string;

  /** Arguments */
  args: unknown[];

  /** Result */
  result?: unknown;

  /** Error if call failed */
  error?: {
    message: string;
    stack?: string;
  };

  /** Duration in milliseconds */
  duration: number;

  /** Timestamp */
  timestamp: number;
}

/**
 * Complete execution trace
 */
export interface ExecutionTrace {
  /** Trace ID */
  traceId: string;

  /** Run ID */
  runId: string;

  /** Graph ID */
  graphId?: string;

  /** Start timestamp */
  startTime: number;

  /** End timestamp */
  endTime?: number;

  /** Total duration */
  totalDuration?: number;

  /** Trace entries */
  entries: TraceEntry[];

  /** Final status */
  status: 'running' | 'completed' | 'failed' | 'paused';

  /** Error that caused failure */
  error?: {
    message: string;
    stack?: string;
    nodeId?: string;
  };

  /** Metadata */
  metadata?: Record<string, unknown>;
}

/**
 * Trace options
 */
export interface TraceOptions {
  /** Whether to capture inputs */
  captureInputs?: boolean;

  /** Whether to capture outputs */
  captureOutputs?: boolean;

  /** Whether to capture service calls */
  captureServiceCalls?: boolean;

  /** Whether to pause on error */
  pauseOnError?: boolean;

  /** Maximum number of entries to keep */
  maxEntries?: number;

  /** Whether to capture detailed timing */
  detailedTiming?: boolean;

  /** Custom metadata to include */
  metadata?: Record<string, unknown>;
}

/**
 * Trace export format
 */
export type TraceExportFormat = 'json' | 'html';

/**
 * Trace filter options
 */
export interface TraceFilter {
  /** Filter by node ID */
  nodeId?: string;

  /** Filter by status */
  status?: 'success' | 'error' | 'skipped';

  /** Filter by time range */
  timeRange?: {
    start: number;
    end: number;
  };

  /** Filter by minimum duration */
  minDuration?: number;
}
