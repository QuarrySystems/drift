/**
 * Tests for LoggingMiddleware
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createLoggingMiddleware } from '../logging-middleware';
import type { NodeStartEvent, NodeEndEvent, ErrorEvent, SnapshotEvent } from '@quarry-systems/drift-contracts';

describe('LoggingMiddleware', () => {
  let logSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    logSpy = vi.fn();
  });

  describe('Configuration', () => {
    it('should create middleware with default options', () => {
      const middleware = createLoggingMiddleware();
      
      expect(middleware.name).toBe('logging');
      expect(middleware.version).toBe('1.0.0');
    });

    it('should accept custom logger', () => {
      const customLogger = vi.fn();
      const middleware = createLoggingMiddleware({ logger: customLogger });
      
      const event: NodeStartEvent<any> = {
        nodeId: 'test-node',
        timestamp: Date.now(),
        context: {} as any,
        runId: 'run-1',
        graphId: 'graph-1'
      };
      
      middleware.onNodeStart?.(event);
      expect(customLogger).toHaveBeenCalled();
    });
  });

  describe('Node Lifecycle Logging', () => {
    it('should log node start when enabled', () => {
      const middleware = createLoggingMiddleware({
        logNodes: true,
        logger: logSpy
      });
      
      const event: NodeStartEvent<any> = {
        nodeId: 'test-node',
        timestamp: Date.now(),
        context: {} as any,
        runId: 'run-1',
        graphId: 'graph-1'
      };
      
      middleware.onNodeStart?.(event);
      
      expect(logSpy).toHaveBeenCalledWith(
        expect.stringContaining('Node started: test-node'),
        expect.objectContaining({
          runId: 'run-1',
          graphId: 'graph-1'
        })
      );
    });

    it('should not log node start when disabled', () => {
      const middleware = createLoggingMiddleware({
        logNodes: false,
        logger: logSpy
      });
      
      const event: NodeStartEvent<any> = {
        nodeId: 'test-node',
        timestamp: Date.now(),
        context: {} as any,
        runId: 'run-1',
        graphId: 'graph-1'
      };
      
      middleware.onNodeStart?.(event);
      expect(logSpy).not.toHaveBeenCalled();
    });

    it('should log successful node completion', () => {
      const middleware = createLoggingMiddleware({
        logNodes: true,
        logger: logSpy
      });
      
      const event: NodeEndEvent<any> = {
        nodeId: 'test-node',
        timestamp: Date.now(),
        duration: 150,
        context: {} as any,
        runId: 'run-1',
        graphId: 'graph-1',
        success: true
      };
      
      middleware.onNodeEnd?.(event);
      
      expect(logSpy).toHaveBeenCalledWith(
        expect.stringContaining('✓'),
        expect.objectContaining({
          success: true,
          duration: 150
        })
      );
    });

    it('should log failed node completion', () => {
      const middleware = createLoggingMiddleware({
        logNodes: true,
        logger: logSpy
      });
      
      const event: NodeEndEvent<any> = {
        nodeId: 'test-node',
        timestamp: Date.now(),
        duration: 150,
        context: {} as any,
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
      
      expect(logSpy).toHaveBeenCalledWith(
        expect.stringContaining('✗'),
        expect.objectContaining({
          success: false,
          error: 'Test error'
        })
      );
    });
  });

  describe('Error Logging', () => {
    it('should log errors when enabled', () => {
      const middleware = createLoggingMiddleware({
        logErrors: true,
        logger: logSpy
      });
      
      const event: ErrorEvent = {
        error: {
          message: 'Test error',
          nodeId: 'test-node',
          timestamp: Date.now()
        },
        timestamp: Date.now(),
        runId: 'run-1',
        graphId: 'graph-1',
        nodeId: 'test-node',
        recoverable: false
      };
      
      middleware.onError?.(event);
      
      expect(logSpy).toHaveBeenCalledWith(
        expect.stringContaining('❌ Error: Test error'),
        expect.objectContaining({
          recoverable: false
        })
      );
    });

    it('should not log errors when disabled', () => {
      const middleware = createLoggingMiddleware({
        logErrors: false,
        logger: logSpy
      });
      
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
      expect(logSpy).not.toHaveBeenCalled();
    });
  });

  describe('Snapshot Logging', () => {
    it('should log snapshots when enabled', () => {
      const middleware = createLoggingMiddleware({
        logSnapshots: true,
        logger: logSpy
      });
      
      const event: SnapshotEvent<any> = {
        runId: 'run-1',
        graphId: 'graph-1',
        version: 5,
        nodeId: 'test-node',
        context: {} as any,
        timestamp: Date.now()
      };
      
      middleware.onSnapshot?.(event);
      
      expect(logSpy).toHaveBeenCalledWith(
        expect.stringContaining('📸 Snapshot saved: v5'),
        expect.objectContaining({
          version: 5
        })
      );
    });

    it('should not log snapshots when disabled', () => {
      const middleware = createLoggingMiddleware({
        logSnapshots: false,
        logger: logSpy
      });
      
      const event: SnapshotEvent<any> = {
        runId: 'run-1',
        graphId: 'graph-1',
        version: 5,
        nodeId: 'test-node',
        context: {} as any,
        timestamp: Date.now()
      };
      
      middleware.onSnapshot?.(event);
      expect(logSpy).not.toHaveBeenCalled();
    });
  });

  describe('Service Call Logging', () => {
    it('should log service calls when enabled', () => {
      const middleware = createLoggingMiddleware({
        logServiceCalls: true,
        logger: logSpy
      });
      
      const startEvent = {
        service: 'database',
        method: 'query',
        args: ['SELECT * FROM users'],
        timestamp: Date.now(),
        runId: 'run-1',
        nodeId: 'test-node'
      };
      
      middleware.onServiceCallStart?.(startEvent);
      
      expect(logSpy).toHaveBeenCalledWith(
        expect.stringContaining('Service call: database.query()'),
        expect.any(Object)
      );
    });

    it('should not log service calls when disabled', () => {
      const middleware = createLoggingMiddleware({
        logServiceCalls: false,
        logger: logSpy
      });
      
      const startEvent = {
        service: 'database',
        method: 'query',
        args: ['SELECT * FROM users'],
        timestamp: Date.now(),
        runId: 'run-1',
        nodeId: 'test-node'
      };
      
      middleware.onServiceCallStart?.(startEvent);
      expect(logSpy).not.toHaveBeenCalled();
    });
  });
});
