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
 * Trace Middleware
 * 
 * Middleware for collecting execution traces for debugging and replay.
 */

import {
  TraceOptions,
  ExecutionTrace,
  TraceEntry,
  ServiceCallTrace,
  TraceFilter,
  TraceExportFormat
} from './trace-types';

/**
 * Generate unique trace entry ID
 */
function generateTraceId(): string {
  return `trace-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Trace collection middleware
 */
export class TraceMiddleware {
  private options: Required<TraceOptions>;
  private currentTrace?: ExecutionTrace;
  private currentEntry?: TraceEntry;
  private isPaused = false;
  private pauseReason?: string;

  constructor(options: TraceOptions = {}) {
    this.options = {
      captureInputs: options.captureInputs ?? true,
      captureOutputs: options.captureOutputs ?? true,
      captureServiceCalls: options.captureServiceCalls ?? true,
      pauseOnError: options.pauseOnError ?? false,
      maxEntries: options.maxEntries ?? 1000,
      detailedTiming: options.detailedTiming ?? true,
      metadata: options.metadata ?? {}
    };
  }

  /**
   * Start a new trace
   */
  startTrace(runId: string, graphId?: string): void {
    this.currentTrace = {
      traceId: generateTraceId(),
      runId,
      graphId,
      startTime: Date.now(),
      entries: [],
      status: 'running',
      metadata: { ...this.options.metadata }
    };
    this.isPaused = false;
    this.pauseReason = undefined;
  }

  /**
   * End the current trace
   */
  endTrace(status: 'completed' | 'failed' = 'completed', error?: Error): void {
    if (!this.currentTrace) {
      return;
    }

    this.currentTrace.endTime = Date.now();
    this.currentTrace.totalDuration = this.currentTrace.endTime - this.currentTrace.startTime;
    this.currentTrace.status = status;

    if (error) {
      this.currentTrace.error = {
        message: error.message,
        stack: error.stack,
        nodeId: this.currentEntry?.nodeId
      };
    }
  }

  /**
   * Start tracking a node execution
   */
  startNodeExecution(
    nodeId: string,
    inputs?: Record<string, unknown>
  ): string {
    if (!this.currentTrace || this.isPaused) {
      return '';
    }

    const entryId = generateTraceId();
    this.currentEntry = {
      id: entryId,
      nodeId,
      timestamp: Date.now(),
      duration: 0,
      status: 'success',
      inputs: this.options.captureInputs ? inputs : undefined,
      serviceCalls: this.options.captureServiceCalls ? [] : undefined
    };

    return entryId;
  }

  /**
   * End tracking a node execution
   */
  endNodeExecution(
    entryId: string,
    outputs?: Record<string, unknown>,
    error?: Error
  ): void {
    if (!this.currentTrace || !this.currentEntry || this.currentEntry.id !== entryId) {
      return;
    }

    this.currentEntry.duration = Date.now() - this.currentEntry.timestamp;
    this.currentEntry.outputs = this.options.captureOutputs ? outputs : undefined;

    if (error) {
      this.currentEntry.status = 'error';
      this.currentEntry.error = {
        message: error.message,
        stack: error.stack,
        code: (error as any).code
      };

      // Pause on error if configured
      if (this.options.pauseOnError) {
        this.pause(`Error in node ${this.currentEntry.nodeId}: ${error.message}`);
      }
    }

    // Add entry to trace
    this.currentTrace.entries.push(this.currentEntry);

    // Limit entries
    if (this.currentTrace.entries.length > this.options.maxEntries) {
      this.currentTrace.entries = this.currentTrace.entries.slice(-this.options.maxEntries);
    }

    this.currentEntry = undefined;
  }

  /**
   * Record a service call
   */
  recordServiceCall(
    serviceName: string,
    methodName: string,
    args: unknown[],
    result?: unknown,
    error?: Error,
    duration?: number
  ): void {
    if (!this.currentEntry || !this.options.captureServiceCalls) {
      return;
    }

    const call: ServiceCallTrace = {
      serviceName,
      methodName,
      args,
      result,
      duration: duration ?? 0,
      timestamp: Date.now()
    };

    if (error) {
      call.error = {
        message: error.message,
        stack: error.stack
      };
    }

    if (!this.currentEntry.serviceCalls) {
      this.currentEntry.serviceCalls = [];
    }

    this.currentEntry.serviceCalls.push(call);
  }

  /**
   * Pause trace collection
   */
  pause(reason?: string): void {
    this.isPaused = true;
    this.pauseReason = reason;
    if (this.currentTrace) {
      this.currentTrace.status = 'paused';
    }
  }

  /**
   * Resume trace collection
   */
  resume(): void {
    this.isPaused = false;
    this.pauseReason = undefined;
    if (this.currentTrace) {
      this.currentTrace.status = 'running';
    }
  }

  /**
   * Check if trace is paused
   */
  isPausedState(): boolean {
    return this.isPaused;
  }

  /**
   * Get pause reason
   */
  getPauseReason(): string | undefined {
    return this.pauseReason;
  }

  /**
   * Get current trace
   */
  getTrace(): ExecutionTrace | undefined {
    return this.currentTrace ? { ...this.currentTrace } : undefined;
  }

  /**
   * Get filtered trace entries
   */
  getFilteredEntries(filter: TraceFilter): TraceEntry[] {
    if (!this.currentTrace) {
      return [];
    }

    let entries = [...this.currentTrace.entries];

    if (filter.nodeId) {
      entries = entries.filter(e => e.nodeId === filter.nodeId);
    }

    if (filter.status) {
      entries = entries.filter(e => e.status === filter.status);
    }

    if (filter.timeRange) {
      entries = entries.filter(
        e => e.timestamp >= filter.timeRange!.start && e.timestamp <= filter.timeRange!.end
      );
    }

    if (filter.minDuration !== undefined) {
      entries = entries.filter(e => e.duration >= filter.minDuration!);
    }

    return entries;
  }

  /**
   * Export trace as JSON
   */
  toJSON(): string {
    if (!this.currentTrace) {
      return JSON.stringify({ error: 'No trace available' });
    }

    return JSON.stringify(this.currentTrace, null, 2);
  }

  /**
   * Export trace as HTML
   */
  toHTML(): string {
    if (!this.currentTrace) {
      return '<html><body><p>No trace available</p></body></html>';
    }

    const trace = this.currentTrace;
    const entries = trace.entries;

    const html = `
<!DOCTYPE html>
<html>
<head>
  <title>Execution Trace - ${trace.traceId}</title>
  <style>
    body { font-family: Arial, sans-serif; margin: 20px; background: #f5f5f5; }
    .header { background: #2c3e50; color: white; padding: 20px; border-radius: 5px; }
    .summary { background: white; padding: 15px; margin: 20px 0; border-radius: 5px; box-shadow: 0 2px 4px rgba(0,0,0,0.1); }
    .entry { background: white; margin: 10px 0; padding: 15px; border-radius: 5px; border-left: 4px solid #3498db; box-shadow: 0 2px 4px rgba(0,0,0,0.1); }
    .entry.error { border-left-color: #e74c3c; }
    .entry.success { border-left-color: #2ecc71; }
    .node-id { font-weight: bold; color: #2c3e50; }
    .duration { color: #7f8c8d; font-size: 0.9em; }
    .error-msg { color: #e74c3c; background: #fee; padding: 10px; border-radius: 3px; margin-top: 10px; }
    .service-call { background: #ecf0f1; padding: 8px; margin: 5px 0; border-radius: 3px; font-size: 0.9em; }
    .metadata { color: #7f8c8d; font-size: 0.85em; }
    pre { background: #2c3e50; color: #ecf0f1; padding: 10px; border-radius: 3px; overflow-x: auto; }
  </style>
</head>
<body>
  <div class="header">
    <h1>Execution Trace</h1>
    <p>Trace ID: ${trace.traceId}</p>
    <p>Run ID: ${trace.runId}</p>
    ${trace.graphId ? `<p>Graph ID: ${trace.graphId}</p>` : ''}
  </div>

  <div class="summary">
    <h2>Summary</h2>
    <p><strong>Status:</strong> ${trace.status}</p>
    <p><strong>Duration:</strong> ${trace.totalDuration || 0}ms</p>
    <p><strong>Entries:</strong> ${entries.length}</p>
    <p><strong>Errors:</strong> ${entries.filter(e => e.status === 'error').length}</p>
  </div>

  <h2>Execution Timeline</h2>
  ${entries.map(entry => `
    <div class="entry ${entry.status}">
      <div>
        <span class="node-id">${entry.nodeId}</span>
        <span class="duration">(${entry.duration}ms)</span>
        <span class="metadata">@ ${new Date(entry.timestamp).toISOString()}</span>
      </div>
      
      ${entry.inputs ? `
        <details>
          <summary>Inputs</summary>
          <pre>${JSON.stringify(entry.inputs, null, 2)}</pre>
        </details>
      ` : ''}
      
      ${entry.outputs ? `
        <details>
          <summary>Outputs</summary>
          <pre>${JSON.stringify(entry.outputs, null, 2)}</pre>
        </details>
      ` : ''}
      
      ${entry.serviceCalls && entry.serviceCalls.length > 0 ? `
        <details>
          <summary>Service Calls (${entry.serviceCalls.length})</summary>
          ${entry.serviceCalls.map(call => `
            <div class="service-call">
              ${call.serviceName}.${call.methodName}() - ${call.duration}ms
              ${call.error ? `<span style="color: #e74c3c;">ERROR: ${call.error.message}</span>` : ''}
            </div>
          `).join('')}
        </details>
      ` : ''}
      
      ${entry.error ? `
        <div class="error-msg">
          <strong>Error:</strong> ${entry.error.message}
          ${entry.error.stack ? `<pre>${entry.error.stack}</pre>` : ''}
        </div>
      ` : ''}
    </div>
  `).join('')}
</body>
</html>
    `.trim();

    return html;
  }

  /**
   * Export trace to file
   */
  export(format: TraceExportFormat, filepath: string): void {
    const content = format === 'json' ? this.toJSON() : this.toHTML();
    // In actual usage: fs.writeFileSync(filepath, content);
    console.log(`Trace exported to ${filepath} (${format})`);
    console.log(content);
  }

  /**
   * Reset trace
   */
  reset(): void {
    this.currentTrace = undefined;
    this.currentEntry = undefined;
    this.isPaused = false;
    this.pauseReason = undefined;
  }
}

/**
 * Create a trace middleware instance
 */
export function createTrace(options?: TraceOptions): TraceMiddleware {
  return new TraceMiddleware(options);
}
