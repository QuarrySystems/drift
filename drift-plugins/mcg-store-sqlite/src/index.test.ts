import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createSQLiteStore } from './index';
import type { RunStoreAdapter } from '@quarry-systems/drift-contracts';

describe('mcg-store-sqlite', () => {
  let store: RunStoreAdapter & { close(): void };
  
  beforeEach(() => {
    // Use in-memory database for each test
    store = createSQLiteStore({ filename: ':memory:' });
  });
  
  afterEach(() => {
    store.close();
  });
  
  describe('createRun', () => {
    it('should create a run with pending status', async () => {
      const run = await store.createRun('test-graph', { data: { foo: 'bar' } });
      
      expect(run.id).toBeDefined();
      expect(run.graphId).toBe('test-graph');
      expect(run.status).toBe('pending');
      expect(run.eventSeq).toBe(0);
      expect(run.startedAt).toBeGreaterThan(0);
    });
    
    it('should store tags', async () => {
      const run = await store.createRun('test-graph', { data: {} }, {
        tags: { tenant: 'acme', env: 'test' },
      });
      
      expect(run.tags).toEqual({ tenant: 'acme', env: 'test' });
    });
    
    it('should store graph version', async () => {
      const run = await store.createRun('test-graph', { data: {} }, {
        graphVersion: '1.2.3',
      });
      
      expect(run.graphVersion).toBe('1.2.3');
    });
  });
  
  describe('getRun', () => {
    it('should return run by id', async () => {
      const created = await store.createRun('test-graph', { data: { x: 1 } });
      const fetched = await store.getRun(created.id);
      
      expect(fetched).not.toBeNull();
      expect(fetched!.id).toBe(created.id);
      expect(fetched!.graphId).toBe('test-graph');
    });
    
    it('should return null for non-existent run', async () => {
      const result = await store.getRun('non-existent-id');
      expect(result).toBeNull();
    });
  });
  
  describe('updateRunStatus', () => {
    it('should update status', async () => {
      const run = await store.createRun('test-graph', { data: {} });
      
      await store.updateRunStatus(run.id, 'running');
      
      const updated = await store.getRun(run.id);
      expect(updated!.status).toBe('running');
    });
    
    it('should set completedAt for terminal statuses', async () => {
      const run = await store.createRun('test-graph', { data: {} });
      
      await store.updateRunStatus(run.id, 'completed');
      
      const updated = await store.getRun(run.id);
      expect(updated!.completedAt).toBeGreaterThan(0);
    });
    
    it('should store error details', async () => {
      const run = await store.createRun('test-graph', { data: {} });
      
      await store.updateRunStatus(run.id, 'failed', {
        error: { message: 'Something went wrong', code: 'ERR_TEST', nodeId: 'node-1' },
      });
      
      const updated = await store.getRun(run.id);
      expect(updated!.error).toEqual({
        message: 'Something went wrong',
        code: 'ERR_TEST',
        nodeId: 'node-1',
      });
    });
    
    it('should update currentNode', async () => {
      const run = await store.createRun('test-graph', { data: {} });
      
      await store.updateRunStatus(run.id, 'running', { currentNode: 'step-2' });
      
      const updated = await store.getRun(run.id);
      expect(updated!.currentNode).toBe('step-2');
    });
  });
  
  describe('appendEvent', () => {
    it('should append events with incrementing sequence', async () => {
      const run = await store.createRun('test-graph', { data: {} });
      
      const seq1 = await store.appendEvent(run.id, {
        schemaVersion: 1,
        type: 'node:enter',
        nodeId: 'start',
        payload: { foo: 'bar' },
        timestamp: Date.now(),
      });
      
      const seq2 = await store.appendEvent(run.id, {
        schemaVersion: 1,
        type: 'node:exit',
        nodeId: 'start',
        payload: {},
        timestamp: Date.now(),
      });
      
      expect(seq1).toBe(1);
      expect(seq2).toBe(2);
      
      // Check eventSeq on run is updated
      const updated = await store.getRun(run.id);
      expect(updated!.eventSeq).toBe(2);
    });
    
    it('should throw for non-existent run', async () => {
      await expect(
        store.appendEvent('non-existent', {
          schemaVersion: 1,
          type: 'test',
          timestamp: Date.now(),
        })
      ).rejects.toThrow('Run non-existent not found');
    });
  });
  
  describe('getEvents', () => {
    it('should return events in sequence order', async () => {
      const run = await store.createRun('test-graph', { data: {} });
      
      await store.appendEvent(run.id, { schemaVersion: 1, type: 'event-1', timestamp: 1000 });
      await store.appendEvent(run.id, { schemaVersion: 1, type: 'event-2', timestamp: 2000 });
      await store.appendEvent(run.id, { schemaVersion: 1, type: 'event-3', timestamp: 3000 });
      
      const events = await store.getEvents(run.id);
      
      expect(events).toHaveLength(3);
      expect(events[0].type).toBe('event-1');
      expect(events[1].type).toBe('event-2');
      expect(events[2].type).toBe('event-3');
    });
    
    it('should filter by fromSequence', async () => {
      const run = await store.createRun('test-graph', { data: {} });
      
      await store.appendEvent(run.id, { schemaVersion: 1, type: 'event-1', timestamp: 1000 });
      await store.appendEvent(run.id, { schemaVersion: 1, type: 'event-2', timestamp: 2000 });
      await store.appendEvent(run.id, { schemaVersion: 1, type: 'event-3', timestamp: 3000 });
      
      const events = await store.getEvents(run.id, 2);
      
      expect(events).toHaveLength(2);
      expect(events[0].type).toBe('event-2');
      expect(events[1].type).toBe('event-3');
    });
  });
  
  describe('saveSnapshot / getSnapshot', () => {
    it('should save and retrieve snapshot', async () => {
      const run = await store.createRun('test-graph', { data: {} });
      
      await store.saveSnapshot({
        runId: run.id,
        version: 1,
        nodeId: 'step-1',
        ctx: { data: { result: 42 } },
      });
      
      const snapshot = await store.getSnapshot(run.id, 1);
      
      expect(snapshot).not.toBeNull();
      expect(snapshot!.version).toBe(1);
      expect(snapshot!.nodeId).toBe('step-1');
      expect(snapshot!.ctx).toEqual({ data: { result: 42 } });
    });
    
    it('should return null for non-existent snapshot', async () => {
      const run = await store.createRun('test-graph', { data: {} });
      const snapshot = await store.getSnapshot(run.id, 999);
      expect(snapshot).toBeNull();
    });
  });
  
  describe('getLatestSnapshot', () => {
    it('should return latest snapshot by version', async () => {
      const run = await store.createRun('test-graph', { data: {} });
      
      await store.saveSnapshot({ runId: run.id, version: 1, nodeId: 'step-1', ctx: { data: { v: 1 } } });
      await store.saveSnapshot({ runId: run.id, version: 2, nodeId: 'step-2', ctx: { data: { v: 2 } } });
      await store.saveSnapshot({ runId: run.id, version: 3, nodeId: 'step-3', ctx: { data: { v: 3 } } });
      
      const latest = await store.getLatestSnapshot(run.id);
      
      expect(latest).not.toBeNull();
      expect(latest!.version).toBe(3);
      expect(latest!.nodeId).toBe('step-3');
    });
    
    it('should return null when no snapshots exist', async () => {
      const run = await store.createRun('test-graph', { data: {} });
      const latest = await store.getLatestSnapshot(run.id);
      expect(latest).toBeNull();
    });
  });
  
  describe('listRuns', () => {
    it('should list all runs', async () => {
      await store.createRun('graph-a', { data: {} });
      await store.createRun('graph-b', { data: {} });
      await store.createRun('graph-a', { data: {} });
      
      const runs = await store.listRuns();
      expect(runs).toHaveLength(3);
    });
    
    it('should filter by graphId', async () => {
      await store.createRun('graph-a', { data: {} });
      await store.createRun('graph-b', { data: {} });
      await store.createRun('graph-a', { data: {} });
      
      const runs = await store.listRuns({ graphId: 'graph-a' });
      expect(runs).toHaveLength(2);
      expect(runs.every(r => r.graphId === 'graph-a')).toBe(true);
    });
    
    it('should filter by status', async () => {
      const run1 = await store.createRun('graph', { data: {} });
      const run2 = await store.createRun('graph', { data: {} });
      await store.createRun('graph', { data: {} });
      
      await store.updateRunStatus(run1.id, 'completed');
      await store.updateRunStatus(run2.id, 'failed');
      
      const completed = await store.listRuns({ status: 'completed' });
      expect(completed).toHaveLength(1);
      
      const terminal = await store.listRuns({ status: ['completed', 'failed'] });
      expect(terminal).toHaveLength(2);
    });
    
    it('should support limit and offset', async () => {
      await store.createRun('graph', { data: {} });
      await store.createRun('graph', { data: {} });
      await store.createRun('graph', { data: {} });
      
      const page1 = await store.listRuns({ limit: 2 });
      expect(page1).toHaveLength(2);
      
      const page2 = await store.listRuns({ limit: 2, offset: 2 });
      expect(page2).toHaveLength(1);
    });
  });
  
  describe('deleteRun', () => {
    it('should delete run and cascade to events/snapshots', async () => {
      const run = await store.createRun('test-graph', { data: {} });
      await store.appendEvent(run.id, { schemaVersion: 1, type: 'test', timestamp: Date.now() });
      await store.saveSnapshot({ runId: run.id, version: 1, nodeId: 'step', ctx: { data: {} } });
      
      await store.deleteRun(run.id);
      
      expect(await store.getRun(run.id)).toBeNull();
      expect(await store.getEvents(run.id)).toHaveLength(0);
      expect(await store.getLatestSnapshot(run.id)).toBeNull();
    });
  });
  
  describe('pruneOldRuns', () => {
    it('should delete old completed runs', async () => {
      const run1 = await store.createRun('graph', { data: {} });
      const run2 = await store.createRun('graph', { data: {} });
      const run3 = await store.createRun('graph', { data: {} });
      
      await store.updateRunStatus(run1.id, 'completed');
      await store.updateRunStatus(run2.id, 'completed');
      // run3 stays pending
      
      // Prune runs older than 0ms (all completed)
      const deleted = await store.pruneOldRuns(0);
      
      expect(deleted).toBe(2);
      expect(await store.getRun(run1.id)).toBeNull();
      expect(await store.getRun(run2.id)).toBeNull();
      expect(await store.getRun(run3.id)).not.toBeNull(); // pending, not pruned
    });
  });
});
