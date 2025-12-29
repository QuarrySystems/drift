/**
 * Tests for Recording and Replay
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { createRecorder } from '../recording-middleware';
import { createReplayer, loadRecording } from '../replay-middleware';
import type { Recording } from '../recording-types';

// Mock service for testing
interface TestService {
  getValue(key: string): Promise<string>;
  setValue(key: string, value: string): Promise<void>;
  throwError(message: string): Promise<never>;
}

class SimpleTestService implements TestService {
  private store = new Map<string, string>();

  async getValue(key: string): Promise<string> {
    return this.store.get(key) || '';
  }

  async setValue(key: string, value: string): Promise<void> {
    this.store.set(key, value);
  }

  async throwError(message: string): Promise<never> {
    throw new Error(message);
  }
}

describe('Recording and Replay', () => {
  describe('ServiceRecorder', () => {
    let service: TestService;
    let recorder: ReturnType<typeof createRecorder>;

    beforeEach(() => {
      service = new SimpleTestService();
      recorder = createRecorder();
    });

    it('should record service calls', async () => {
      const wrapped = recorder.wrapService('test', service);

      await wrapped.setValue('key1', 'value1');
      await wrapped.getValue('key1');

      const calls = recorder.getCalls();
      expect(calls).toHaveLength(2);
      expect(calls[0].service).toBe('test');
      expect(calls[0].method).toBe('setValue');
      expect(calls[1].method).toBe('getValue');
    });

    it('should record method arguments', async () => {
      const wrapped = recorder.wrapService('test', service);

      await wrapped.setValue('myKey', 'myValue');

      const calls = recorder.getCalls();
      expect(calls[0].args).toEqual(['myKey', 'myValue']);
    });

    it('should record method results', async () => {
      const wrapped = recorder.wrapService('test', service);

      await wrapped.setValue('key1', 'value1');
      await wrapped.getValue('key1');

      const calls = recorder.getCalls();
      expect(calls[1].result).toBe('value1');
    });

    it('should record errors', async () => {
      const wrapped = recorder.wrapService('test', service);

      await expect(wrapped.throwError('Test error')).rejects.toThrow('Test error');

      const calls = recorder.getCalls();
      expect(calls[0].error).toBeDefined();
      expect(calls[0].error?.message).toBe('Test error');
    });

    it('should record call sequence', async () => {
      const wrapped = recorder.wrapService('test', service);

      await wrapped.setValue('key1', 'value1');
      await wrapped.setValue('key2', 'value2');
      await wrapped.getValue('key1');

      const calls = recorder.getCalls();
      expect(calls[0].sequence).toBe(0);
      expect(calls[1].sequence).toBe(1);
      expect(calls[2].sequence).toBe(2);
    });

    it('should record call duration', async () => {
      const wrapped = recorder.wrapService('test', service);

      await wrapped.getValue('key1');

      const calls = recorder.getCalls();
      expect(calls[0].duration).toBeDefined();
      expect(calls[0].duration).toBeGreaterThanOrEqual(0);
    });

    it('should wrap multiple services', async () => {
      const service1 = new SimpleTestService();
      const service2 = new SimpleTestService();

      const wrapped = recorder.wrapServices({
        service1,
        service2
      });

      await (wrapped.service1 as TestService).getValue('key1');
      await (wrapped.service2 as TestService).getValue('key2');

      const calls = recorder.getCalls();
      expect(calls).toHaveLength(2);
      expect(calls[0].service).toBe('service1');
      expect(calls[1].service).toBe('service2');
    });

    it('should filter services to record', async () => {
      const recorder = createRecorder({ services: ['service1'] });
      const service1 = new SimpleTestService();
      const service2 = new SimpleTestService();

      const wrapped = recorder.wrapServices({
        service1,
        service2
      });

      await (wrapped.service1 as TestService).getValue('key1');
      await (wrapped.service2 as TestService).getValue('key2');

      const calls = recorder.getCalls();
      expect(calls).toHaveLength(1);
      expect(calls[0].service).toBe('service1');
    });

    it('should exclude methods from recording', async () => {
      const recorder = createRecorder({ excludeMethods: ['setValue'] });
      const wrapped = recorder.wrapService('test', service);

      await wrapped.setValue('key1', 'value1');
      await wrapped.getValue('key1');

      const calls = recorder.getCalls();
      expect(calls).toHaveLength(1);
      expect(calls[0].method).toBe('getValue');
    });

    it('should respect max calls limit', async () => {
      const recorder = createRecorder({ maxCalls: 2 });
      const wrapped = recorder.wrapService('test', service);

      await wrapped.getValue('key1');
      await wrapped.getValue('key2');
      await wrapped.getValue('key3');

      const calls = recorder.getCalls();
      expect(calls).toHaveLength(2);
    });

    it('should generate recording with metadata', async () => {
      const wrapped = recorder.wrapService('test', service);

      await wrapped.setValue('key1', 'value1');
      await wrapped.getValue('key1');

      const recording = recorder.getRecording('run-123', 'graph-456');

      expect(recording.metadata.version).toBe('1.0.0');
      expect(recording.metadata.runId).toBe('run-123');
      expect(recording.metadata.graphId).toBe('graph-456');
      expect(recording.metadata.totalCalls).toBe(2);
      expect(recording.metadata.services).toEqual(['test']);
    });

    it('should export to JSON', async () => {
      const wrapped = recorder.wrapService('test', service);

      await wrapped.getValue('key1');

      const json = recorder.toJSON();
      const parsed = JSON.parse(json);

      expect(parsed.metadata).toBeDefined();
      expect(parsed.calls).toHaveLength(1);
    });

    it('should clear recorded calls', async () => {
      const wrapped = recorder.wrapService('test', service);

      await wrapped.getValue('key1');
      expect(recorder.getCallCount()).toBe(1);

      recorder.clear();
      expect(recorder.getCallCount()).toBe(0);
    });

    it('should get calls for specific service', async () => {
      const service1 = new SimpleTestService();
      const service2 = new SimpleTestService();

      const wrapped = recorder.wrapServices({ service1, service2 });

      await (wrapped.service1 as TestService).getValue('key1');
      await (wrapped.service2 as TestService).getValue('key2');

      const service1Calls = recorder.getCallsForService('service1');
      expect(service1Calls).toHaveLength(1);
      expect(service1Calls[0].service).toBe('service1');
    });

    it('should get calls for specific method', async () => {
      const wrapped = recorder.wrapService('test', service);

      await wrapped.setValue('key1', 'value1');
      await wrapped.getValue('key1');
      await wrapped.getValue('key2');

      const getCalls = recorder.getCallsForMethod('test', 'getValue');
      expect(getCalls).toHaveLength(2);
    });
  });

  describe('ServiceReplayer', () => {
    let recording: Recording;

    beforeEach(() => {
      recording = {
        metadata: {
          version: '1.0.0',
          timestamp: new Date().toISOString(),
          totalCalls: 2,
          totalDuration: 100,
          services: ['test']
        },
        calls: [
          {
            service: 'test',
            method: 'getValue',
            args: ['key1'],
            result: 'value1',
            timestamp: Date.now(),
            sequence: 0
          },
          {
            service: 'test',
            method: 'setValue',
            args: ['key2', 'value2'],
            result: undefined,
            timestamp: Date.now(),
            sequence: 1
          }
        ]
      };
    });

    it('should replay recorded calls', async () => {
      const replayer = createReplayer(recording);
      const service = new SimpleTestService();
      const wrapped = replayer.wrapService('test', service);

      const result = await wrapped.getValue('key1');

      expect(result).toBe('value1');
      expect(replayer.getCurrentIndex()).toBe(1);
    });

    it('should replay multiple calls in sequence', async () => {
      const replayer = createReplayer(recording);
      const service = new SimpleTestService();
      const wrapped = replayer.wrapService('test', service);

      await wrapped.getValue('key1');
      await wrapped.setValue('key2', 'value2');

      expect(replayer.isComplete()).toBe(true);
    });

    it('should validate call sequence', async () => {
      const replayer = createReplayer(recording, { validateSequence: true });
      const service = new SimpleTestService();
      const wrapped = replayer.wrapService('test', service);

      // Call in wrong order
      await wrapped.setValue('key2', 'value2');

      const validation = replayer.getValidation();
      expect(validation.valid).toBe(false);
      expect(validation.errors.length).toBeGreaterThan(0);
    });

    it('should validate arguments', async () => {
      const replayer = createReplayer(recording, { validateArgs: true });
      const service = new SimpleTestService();
      const wrapped = replayer.wrapService('test', service);

      // Call with wrong arguments
      await wrapped.getValue('wrongKey');

      const validation = replayer.getValidation();
      expect(validation.valid).toBe(false);
      expect(validation.mismatches).toBeDefined();
      expect(validation.mismatches?.length).toBeGreaterThan(0);
    });

    it('should throw on mismatch when configured', async () => {
      const replayer = createReplayer(recording, { 
        validateArgs: true,
        throwOnMismatch: true 
      });
      const service = new SimpleTestService();
      const wrapped = replayer.wrapService('test', service);

      await expect(wrapped.getValue('wrongKey')).rejects.toThrow('Arguments mismatch');
    });

    it('should replay errors', async () => {
      const errorRecording: Recording = {
        metadata: {
          version: '1.0.0',
          timestamp: new Date().toISOString(),
          totalCalls: 1,
          totalDuration: 10,
          services: ['test']
        },
        calls: [
          {
            service: 'test',
            method: 'throwError',
            args: ['Test error'],
            error: {
              message: 'Test error',
              name: 'Error'
            },
            timestamp: Date.now(),
            sequence: 0
          }
        ]
      };

      const replayer = createReplayer(errorRecording);
      const service = new SimpleTestService();
      const wrapped = replayer.wrapService('test', service);

      await expect(wrapped.throwError('Test error')).rejects.toThrow('Test error');
    });

    it('should reset replay state', async () => {
      const replayer = createReplayer(recording);
      const service = new SimpleTestService();
      const wrapped = replayer.wrapService('test', service);

      await wrapped.getValue('key1');
      expect(replayer.getCurrentIndex()).toBe(1);

      replayer.reset();
      expect(replayer.getCurrentIndex()).toBe(0);
    });

    it('should check if replay is complete', async () => {
      const replayer = createReplayer(recording);
      const service = new SimpleTestService();
      const wrapped = replayer.wrapService('test', service);

      expect(replayer.isComplete()).toBe(false);

      await wrapped.getValue('key1');
      await wrapped.setValue('key2', 'value2');

      expect(replayer.isComplete()).toBe(true);
    });

    it('should get recording metadata', () => {
      const replayer = createReplayer(recording);

      const metadata = replayer.getMetadata();
      expect(metadata.version).toBe('1.0.0');
      expect(metadata.totalCalls).toBe(2);
    });

    it('should filter services to replay', async () => {
      const replayer = createReplayer(recording, { services: ['other'] });
      const service = new SimpleTestService();
      const wrapped = replayer.wrapService('test', service);

      // Should fall back to actual service since 'test' is not in filter
      await wrapped.setValue('key1', 'value1');
      const result = await wrapped.getValue('key1');

      expect(result).toBe('value1'); // Actual service result
    });
  });

  describe('Integration', () => {
    it('should record and replay a workflow', async () => {
      // Record
      const recorder = createRecorder();
      const service = new SimpleTestService();
      const wrapped = recorder.wrapService('test', service);

      await wrapped.setValue('key1', 'value1');
      await wrapped.setValue('key2', 'value2');
      const result1 = await wrapped.getValue('key1');

      expect(result1).toBe('value1');

      const recording = recorder.getRecording();

      // Replay
      const replayer = createReplayer(recording);
      const newService = new SimpleTestService(); // Fresh service
      const replayWrapped = replayer.wrapService('test', newService);

      await replayWrapped.setValue('key1', 'value1');
      await replayWrapped.setValue('key2', 'value2');
      const result2 = await replayWrapped.getValue('key1');

      expect(result2).toBe('value1'); // Same as recorded
      expect(replayer.isComplete()).toBe(true);

      const validation = replayer.getValidation();
      expect(validation.valid).toBe(true);
    });

    it('should load recording from JSON', () => {
      const json = JSON.stringify({
        metadata: {
          version: '1.0.0',
          timestamp: new Date().toISOString(),
          totalCalls: 1,
          totalDuration: 10,
          services: ['test']
        },
        calls: [
          {
            service: 'test',
            method: 'getValue',
            args: ['key1'],
            result: 'value1',
            timestamp: Date.now(),
            sequence: 0
          }
        ]
      });

      const recording = loadRecording(json);
      expect(recording.metadata.totalCalls).toBe(1);
      expect(recording.calls).toHaveLength(1);
    });
  });
});
