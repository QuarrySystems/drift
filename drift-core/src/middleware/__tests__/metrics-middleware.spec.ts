/**
 * Tests for MetricsMiddleware
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { createMetricsMiddleware } from '../metrics-middleware';
import type { NodeEndEvent, ServiceCallEndEvent, ErrorEvent, SnapshotEvent, Ctx } from '@quarry-systems/drift-contracts';

describe('MetricsMiddleware', () => {
  let middleware: ReturnType<typeof createMetricsMiddleware>;

  beforeEach(() => {
    middleware = createMetricsMiddleware();
  });

  describe('Configuration', () => {
    it('should create middleware with correct metadata', () => {
      expect(middleware.name).toBe('metrics');
      expect(middleware.version).toBe('1.0.0');
    });

    it('should have getMetrics method', () => {
      expect(typeof middleware.getMetrics).toBe('function');
    });

    it('should have reset method', () => {
      expect(typeof middleware.reset).toBe('function');
    });
  });

  describe('Node Metrics Collection', () => {
    it('should track successful node execution', () => {
      const event: NodeEndEvent<Ctx> = {
        nodeId: 'test-node',
        timestamp: Date.now(),
        duration: 150,
        context: {} as Ctx,
        runId: 'run-1',
        graphId: 'graph-1',
        success: true
      };

      middleware.onNodeEnd?.(event);

      const metrics = middleware.getMetrics();
      expect(metrics.nodes['test-node']).toBeDefined();
      expect(metrics.nodes['test-node'].executions).toBe(1);
      expect(metrics.nodes['test-node'].successes).toBe(1);
      expect(metrics.nodes['test-node'].failures).toBe(0);
      expect(metrics.nodes['test-node'].totalDuration).toBe(150);
      expect(metrics.nodes['test-node'].avgDuration).toBe(150);
      expect(metrics.nodes['test-node'].successRate).toBe(1);
    });

    it('should track failed node execution', () => {
      const event: NodeEndEvent<Ctx> = {
        nodeId: 'test-node',
        timestamp: Date.now(),
        duration: 100,
        context: {} as Ctx,
        runId: 'run-1',
        graphId: 'graph-1',
        success: false,
        error: {
          message: 'Test error',
          nodeId: 'test-node',
          timestamp: Date.now()
        }
      };

      middleware.onNodeEnd?.(event);

      const metrics = middleware.getMetrics();
      expect(metrics.nodes['test-node'].executions).toBe(1);
      expect(metrics.nodes['test-node'].successes).toBe(0);
      expect(metrics.nodes['test-node'].failures).toBe(1);
      expect(metrics.nodes['test-node'].successRate).toBe(0);
    });

    it('should calculate average duration correctly', () => {
      const events: NodeEndEvent<Ctx>[] = [
        {
          nodeId: 'test-node',
          timestamp: Date.now(),
          duration: 100,
          context: {} as Ctx,
          runId: 'run-1',
          graphId: 'graph-1',
          success: true
        },
        {
          nodeId: 'test-node',
          timestamp: Date.now(),
          duration: 200,
          context: {} as Ctx,
          runId: 'run-1',
          graphId: 'graph-1',
          success: true
        },
        {
          nodeId: 'test-node',
          timestamp: Date.now(),
          duration: 150,
          context: {} as Ctx,
          runId: 'run-1',
          graphId: 'graph-1',
          success: true
        }
      ];

      events.forEach(event => middleware.onNodeEnd?.(event));

      const metrics = middleware.getMetrics();
      expect(metrics.nodes['test-node'].executions).toBe(3);
      expect(metrics.nodes['test-node'].totalDuration).toBe(450);
      expect(metrics.nodes['test-node'].avgDuration).toBe(150);
    });

    it('should track min and max duration', () => {
      const events: NodeEndEvent<Ctx>[] = [
        { nodeId: 'test-node', timestamp: Date.now(), duration: 100, context: {} as Ctx, runId: 'run-1', graphId: 'graph-1', success: true },
        { nodeId: 'test-node', timestamp: Date.now(), duration: 300, context: {} as Ctx, runId: 'run-1', graphId: 'graph-1', success: true },
        { nodeId: 'test-node', timestamp: Date.now(), duration: 50, context: {} as Ctx, runId: 'run-1', graphId: 'graph-1', success: true }
      ];

      events.forEach(event => middleware.onNodeEnd?.(event));

      const metrics = middleware.getMetrics();
      expect(metrics.nodes['test-node'].minDuration).toBe(50);
      expect(metrics.nodes['test-node'].maxDuration).toBe(300);
    });

    it('should track multiple nodes independently', () => {
      middleware.onNodeEnd?.({
        nodeId: 'node-1',
        timestamp: Date.now(),
        duration: 100,
        context: {} as Ctx,
        runId: 'run-1',
        graphId: 'graph-1',
        success: true
      });

      middleware.onNodeEnd?.({
        nodeId: 'node-2',
        timestamp: Date.now(),
        duration: 200,
        context: {} as Ctx,
        runId: 'run-1',
        graphId: 'graph-1',
        success: true
      });

      const metrics = middleware.getMetrics();
      expect(metrics.nodes['node-1'].avgDuration).toBe(100);
      expect(metrics.nodes['node-2'].avgDuration).toBe(200);
    });
  });

  describe('Service Metrics Collection', () => {
    it('should track successful service calls', () => {
      const event: ServiceCallEndEvent = {
        service: 'database',
        method: 'query',
        args: [],
        timestamp: Date.now(),
        duration: 50,
        runId: 'run-1',
        nodeId: 'test-node',
        success: true
      };

      middleware.onServiceCallEnd?.(event);

      const metrics = middleware.getMetrics();
      expect(metrics.services['database.query']).toBeDefined();
      expect(metrics.services['database.query'].calls).toBe(1);
      expect(metrics.services['database.query'].successes).toBe(1);
      expect(metrics.services['database.query'].failures).toBe(0);
      expect(metrics.services['database.query'].successRate).toBe(1);
    });

    it('should track failed service calls', () => {
      const event: ServiceCallEndEvent = {
        service: 'database',
        method: 'query',
        args: [],
        timestamp: Date.now(),
        duration: 50,
        runId: 'run-1',
        nodeId: 'test-node',
        success: false,
        error: new Error('Connection failed')
      };

      middleware.onServiceCallEnd?.(event);

      const metrics = middleware.getMetrics();
      expect(metrics.services['database.query'].calls).toBe(1);
      expect(metrics.services['database.query'].successes).toBe(0);
      expect(metrics.services['database.query'].failures).toBe(1);
      expect(metrics.services['database.query'].successRate).toBe(0);
    });

    it('should calculate average call duration', () => {
      const events: ServiceCallEndEvent[] = [
        { service: 'api', method: 'fetch', args: [], timestamp: Date.now(), duration: 100, runId: 'run-1', success: true },
        { service: 'api', method: 'fetch', args: [], timestamp: Date.now(), duration: 200, runId: 'run-1', success: true },
        { service: 'api', method: 'fetch', args: [], timestamp: Date.now(), duration: 150, runId: 'run-1', success: true }
      ];

      events.forEach(event => middleware.onServiceCallEnd?.(event));

      const metrics = middleware.getMetrics();
      expect(metrics.services['api.fetch'].calls).toBe(3);
      expect(metrics.services['api.fetch'].avgDuration).toBe(150);
    });
  });

  describe('Error Tracking', () => {
    it('should increment error count', () => {
      const event: ErrorEvent = {
        error: {
          message: 'Test error',
          nodeId: 'test-node',
          timestamp: Date.now()
        },
        timestamp: Date.now(),
        runId: 'run-1',
        graphId: 'graph-1',
        recoverable: false
      };

      middleware.onError?.(event);

      const metrics = middleware.getMetrics();
      expect(metrics.totalErrors).toBe(1);
    });

    it('should track multiple errors', () => {
      for (let i = 0; i < 5; i++) {
        middleware.onError?.({
          error: {
            message: `Error ${i}`,
            nodeId: 'test-node',
            timestamp: Date.now()
          },
          timestamp: Date.now(),
          runId: 'run-1',
          graphId: 'graph-1',
          recoverable: false
        });
      }

      const metrics = middleware.getMetrics();
      expect(metrics.totalErrors).toBe(5);
    });
  });

  describe('Snapshot Tracking', () => {
    it('should increment snapshot count', () => {
      const event: SnapshotEvent<Ctx> = {
        runId: 'run-1',
        graphId: 'graph-1',
        version: 1,
        nodeId: 'test-node',
        context: {} as Ctx,
        timestamp: Date.now()
      };

      middleware.onSnapshot?.(event);

      const metrics = middleware.getMetrics();
      expect(metrics.totalSnapshots).toBe(1);
    });
  });

  describe('Reset Functionality', () => {
    it('should reset all metrics', () => {
      // Add some metrics
      middleware.onNodeEnd?.({
        nodeId: 'test-node',
        timestamp: Date.now(),
        duration: 100,
        context: {} as Ctx,
        runId: 'run-1',
        graphId: 'graph-1',
        success: true
      });

      middleware.onError?.({
        error: { message: 'Error', nodeId: 'test-node', timestamp: Date.now() },
        timestamp: Date.now(),
        runId: 'run-1',
        graphId: 'graph-1',
        recoverable: false
      });

      // Reset
      middleware.reset();

      const metrics = middleware.getMetrics();
      expect(Object.keys(metrics.nodes)).toHaveLength(0);
      expect(Object.keys(metrics.services)).toHaveLength(0);
      expect(metrics.totalErrors).toBe(0);
      expect(metrics.totalSnapshots).toBe(0);
    });

    it('should update start time on reset', () => {
      const metrics1 = middleware.getMetrics();
      const startTime1 = metrics1.startTime;

      // Wait a bit
      setTimeout(() => {
        middleware.reset();
        const metrics2 = middleware.getMetrics();
        expect(metrics2.startTime).toBeGreaterThan(startTime1);
      }, 10);
    });
  });

  describe('Metrics Report', () => {
    it('should include end time in metrics', () => {
      const metrics = middleware.getMetrics();
      expect(metrics.endTime).toBeDefined();
      expect(typeof metrics.endTime).toBe('number');
    });

    it('should have start time', () => {
      const metrics = middleware.getMetrics();
      expect(metrics.startTime).toBeDefined();
      expect(typeof metrics.startTime).toBe('number');
    });
  });
});
