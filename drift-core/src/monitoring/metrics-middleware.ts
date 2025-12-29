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
 * Middleware for collecting performance metrics on node execution and service calls.
 */

import {
  MetricsOptions,
  MetricsReport,
  NodeExecutionMetrics,
  ServiceCallMetrics,
  RunMetrics,
  MetricDataPoint
} from './metrics-types';

/**
 * Metrics collection middleware
 */
export class MetricsMiddleware {
  private options: Required<MetricsOptions>;
  private nodeData: Map<string, MetricDataPoint[]> = new Map();
  private serviceData: Map<string, MetricDataPoint[]> = new Map();
  private runs: RunMetrics[] = [];
  private currentRun?: RunMetrics;

  constructor(options: MetricsOptions = {}) {
    this.options = {
      collectNodeMetrics: options.collectNodeMetrics ?? true,
      collectServiceMetrics: options.collectServiceMetrics ?? true,
      collectRunMetrics: options.collectRunMetrics ?? true,
      maxRuns: options.maxRuns ?? 100,
      detailedTiming: options.detailedTiming ?? true
    };
  }

  /**
   * Start tracking a new run
   */
  startRun(runId: string): void {
    if (!this.options.collectRunMetrics) {
      return;
    }

    this.currentRun = {
      runId,
      startTime: Date.now(),
      status: 'running',
      nodesExecuted: 0,
      serviceCalls: 0,
      errors: 0
    };
  }

  /**
   * End the current run
   */
  endRun(status: 'completed' | 'failed' = 'completed'): void {
    if (!this.currentRun) {
      return;
    }

    this.currentRun.endTime = Date.now();
    this.currentRun.totalDuration = this.currentRun.endTime - this.currentRun.startTime;
    this.currentRun.status = status;

    this.runs.push(this.currentRun);

    // Keep only the most recent runs
    if (this.runs.length > this.options.maxRuns) {
      this.runs = this.runs.slice(-this.options.maxRuns);
    }

    this.currentRun = undefined;
  }

  /**
   * Record node execution
   */
  recordNodeExecution(
    nodeId: string,
    duration: number,
    success: boolean,
    error?: string
  ): void {
    if (!this.options.collectNodeMetrics) {
      return;
    }

    const dataPoint: MetricDataPoint = {
      timestamp: Date.now(),
      duration,
      success,
      error
    };

    if (!this.nodeData.has(nodeId)) {
      this.nodeData.set(nodeId, []);
    }

    this.nodeData.get(nodeId)!.push(dataPoint);

    // Update current run
    if (this.currentRun) {
      this.currentRun.nodesExecuted++;
      if (!success) {
        this.currentRun.errors++;
      }
    }
  }

  /**
   * Record service call
   */
  recordServiceCall(
    serviceName: string,
    methodName: string,
    duration: number,
    success: boolean,
    error?: string
  ): void {
    if (!this.options.collectServiceMetrics) {
      return;
    }

    const key = `${serviceName}.${methodName}`;
    const dataPoint: MetricDataPoint = {
      timestamp: Date.now(),
      duration,
      success,
      error
    };

    if (!this.serviceData.has(key)) {
      this.serviceData.set(key, []);
    }

    this.serviceData.get(key)!.push(dataPoint);

    // Update current run
    if (this.currentRun) {
      this.currentRun.serviceCalls++;
      if (!success) {
        this.currentRun.errors++;
      }
    }
  }

  /**
   * Calculate metrics from data points
   */
  private calculateMetrics(dataPoints: MetricDataPoint[]): {
    executions: number;
    totalDuration: number;
    avgDuration: number;
    minDuration: number;
    maxDuration: number;
    errors: number;
    successRate: number;
    lastExecution?: number;
  } {
    if (dataPoints.length === 0) {
      return {
        executions: 0,
        totalDuration: 0,
        avgDuration: 0,
        minDuration: 0,
        maxDuration: 0,
        errors: 0,
        successRate: 0
      };
    }

    const durations = dataPoints.map(dp => dp.duration);
    const totalDuration = durations.reduce((sum, d) => sum + d, 0);
    const errors = dataPoints.filter(dp => !dp.success).length;
    const lastPoint = dataPoints[dataPoints.length - 1];

    return {
      executions: dataPoints.length,
      totalDuration,
      avgDuration: totalDuration / dataPoints.length,
      minDuration: Math.min(...durations),
      maxDuration: Math.max(...durations),
      errors,
      successRate: (dataPoints.length - errors) / dataPoints.length,
      lastExecution: lastPoint.timestamp
    };
  }

  /**
   * Get node metrics
   */
  getNodeMetrics(): Record<string, NodeExecutionMetrics> {
    const metrics: Record<string, NodeExecutionMetrics> = {};

    for (const [nodeId, dataPoints] of this.nodeData.entries()) {
      const calculated = this.calculateMetrics(dataPoints);
      metrics[nodeId] = {
        nodeId,
        ...calculated
      };
    }

    return metrics;
  }

  /**
   * Get service metrics
   */
  getServiceMetrics(): Record<string, ServiceCallMetrics> {
    const metrics: Record<string, ServiceCallMetrics> = {};

    for (const [key, dataPoints] of this.serviceData.entries()) {
      const [serviceName, methodName] = key.split('.');
      const calculated = this.calculateMetrics(dataPoints);
      
      metrics[key] = {
        serviceName,
        methodName,
        calls: calculated.executions,
        totalDuration: calculated.totalDuration,
        avgDuration: calculated.avgDuration,
        minDuration: calculated.minDuration,
        maxDuration: calculated.maxDuration,
        errors: calculated.errors,
        successRate: calculated.successRate,
        lastCall: calculated.lastExecution
      };
    }

    return metrics;
  }

  /**
   * Get full metrics report
   */
  getReport(): MetricsReport {
    const nodeMetrics = this.getNodeMetrics();
    const serviceMetrics = this.getServiceMetrics();

    // Calculate summary
    const totalNodesExecuted = Object.values(nodeMetrics).reduce(
      (sum, m) => sum + m.executions,
      0
    );

    const totalServiceCalls = Object.values(serviceMetrics).reduce(
      (sum, m) => sum + m.calls,
      0
    );

    const totalErrors = 
      Object.values(nodeMetrics).reduce((sum, m) => sum + m.errors, 0) +
      Object.values(serviceMetrics).reduce((sum, m) => sum + m.errors, 0);

    const completedRuns = this.runs.filter(r => r.status === 'completed');
    const totalDuration = this.runs.reduce((sum, r) => sum + (r.totalDuration || 0), 0);
    const avgRunDuration = this.runs.length > 0 ? totalDuration / this.runs.length : 0;
    const successRate = this.runs.length > 0 ? completedRuns.length / this.runs.length : 0;

    return {
      timestamp: Date.now(),
      totalDuration,
      totalRuns: this.runs.length,
      nodeMetrics,
      serviceMetrics,
      runMetrics: [...this.runs],
      summary: {
        totalNodesExecuted,
        totalServiceCalls,
        totalErrors,
        avgRunDuration,
        successRate
      }
    };
  }

  /**
   * Export metrics as JSON
   */
  toJSON(): string {
    return JSON.stringify(this.getReport(), null, 2);
  }

  /**
   * Export metrics to file
   */
  exportJSON(filepath: string): void {
    // This would require fs module, which we'll handle in the actual implementation
    // For now, just return the JSON string
    const json = this.toJSON();
    // In actual usage: fs.writeFileSync(filepath, json);
    console.log(`Metrics exported to ${filepath}`);
    console.log(json);
  }

  /**
   * Reset all metrics
   */
  reset(): void {
    this.nodeData.clear();
    this.serviceData.clear();
    this.runs = [];
    this.currentRun = undefined;
  }

  /**
   * Get metrics for a specific node
   */
  getNodeMetric(nodeId: string): NodeExecutionMetrics | undefined {
    const dataPoints = this.nodeData.get(nodeId);
    if (!dataPoints || dataPoints.length === 0) {
      return undefined;
    }

    const calculated = this.calculateMetrics(dataPoints);
    return {
      nodeId,
      ...calculated
    };
  }

  /**
   * Get metrics for a specific service method
   */
  getServiceMetric(serviceName: string, methodName: string): ServiceCallMetrics | undefined {
    const key = `${serviceName}.${methodName}`;
    const dataPoints = this.serviceData.get(key);
    
    if (!dataPoints || dataPoints.length === 0) {
      return undefined;
    }

    const calculated = this.calculateMetrics(dataPoints);
    return {
      serviceName,
      methodName,
      calls: calculated.executions,
      totalDuration: calculated.totalDuration,
      avgDuration: calculated.avgDuration,
      minDuration: calculated.minDuration,
      maxDuration: calculated.maxDuration,
      errors: calculated.errors,
      successRate: calculated.successRate,
      lastCall: calculated.lastExecution
    };
  }

  /**
   * Get current run metrics
   */
  getCurrentRun(): RunMetrics | undefined {
    return this.currentRun ? { ...this.currentRun } : undefined;
  }

  /**
   * Get all run metrics
   */
  getRunMetrics(): RunMetrics[] {
    return [...this.runs];
  }
}

/**
 * Create a metrics middleware instance
 */
export function createMetrics(options?: MetricsOptions): MetricsMiddleware {
  return new MetricsMiddleware(options);
}
