/**
 * Tests for Mock Store Service
 */

import { describe, it, expect } from 'vitest';
import { mockStore } from '../mock-store';

describe('Mock Store Service', () => {
  describe('Basic Functionality', () => {
    it('should create mock with initial data', async () => {
      const mock = mockStore({
        'key1': 'value1',
        'key2': { data: 'value2' }
      });

      const service = mock.build();
      
      const value1 = await service.get('key1');
      const value2 = await service.get('key2');

      expect(value1).toBe('value1');
      expect(value2).toEqual({ data: 'value2' });
    });

    it('should return null for non-existent keys', async () => {
      const mock = mockStore();
      const service = mock.build();

      const result = await service.get('nonexistent');
      expect(result).toBeNull();
    });

    it('should set and get values', async () => {
      const mock = mockStore();
      const service = mock.build();

      await service.set('key1', 'value1');
      const result = await service.get('key1');

      expect(result).toBe('value1');
    });

    it('should delete values', async () => {
      const mock = mockStore({ 'key1': 'value1' });
      const service = mock.build();

      const existed = await service.delete('key1');
      expect(existed).toBe(true);

      const value = await service.get('key1');
      expect(value).toBeNull();
    });

    it('should return false when deleting non-existent key', async () => {
      const mock = mockStore();
      const service = mock.build();

      const existed = await service.delete('nonexistent');
      expect(existed).toBe(false);
    });

    it('should check if key exists', async () => {
      const mock = mockStore({ 'key1': 'value1' });
      const service = mock.build();

      expect(await service.has('key1')).toBe(true);
      expect(await service.has('key2')).toBe(false);
    });

    it('should clear all data', async () => {
      const mock = mockStore({ 'key1': 'value1', 'key2': 'value2' });
      const service = mock.build();

      await service.clear();

      expect(await service.has('key1')).toBe(false);
      expect(await service.has('key2')).toBe(false);
    });

    it('should list all keys', async () => {
      const mock = mockStore({ 'key1': 'value1', 'key2': 'value2' });
      const service = mock.build();

      const keys = await service.keys();
      expect(keys).toHaveLength(2);
      expect(keys).toContain('key1');
      expect(keys).toContain('key2');
    });
  });

  describe('Fluent API', () => {
    it('should add data with withData', async () => {
      const mock = mockStore()
        .withData('key1', 'value1')
        .withData('key2', 'value2');

      const service = mock.build();
      
      expect(await service.get('key1')).toBe('value1');
      expect(await service.get('key2')).toBe('value2');
    });

    it('should add multiple data with withMultiple', async () => {
      const mock = mockStore()
        .withMultiple({
          'key1': 'value1',
          'key2': 'value2'
        });

      const service = mock.build();
      
      expect(await service.get('key1')).toBe('value1');
      expect(await service.get('key2')).toBe('value2');
    });

    it('should configure get to return specific value', async () => {
      const mock = mockStore()
        .getReturns('custom', { data: 'custom-value' });

      const service = mock.build();
      
      expect(await service.get('custom')).toEqual({ data: 'custom-value' });
    });
  });

  describe('Error Simulation', () => {
    it('should throw configured error on get', async () => {
      const mock = mockStore()
        .getThrows(new Error('Get failed'));

      const service = mock.build();

      await expect(service.get('any')).rejects.toThrow('Get failed');
    });

    it('should throw string error on get', async () => {
      const mock = mockStore()
        .getThrows('Access denied');

      const service = mock.build();

      await expect(service.get('any')).rejects.toThrow('Access denied');
    });

    it('should throw error on set', async () => {
      const mock = mockStore()
        .setThrows(new Error('Set failed'));

      const service = mock.build();

      await expect(service.set('key', 'value')).rejects.toThrow('Set failed');
    });

    it('should throw error on delete', async () => {
      const mock = mockStore()
        .deleteThrows(new Error('Delete failed'));

      const service = mock.build();

      await expect(service.delete('key')).rejects.toThrow('Delete failed');
    });
  });

  describe('Delay Simulation', () => {
    it('should delay operations', async () => {
      const mock = mockStore({ 'key': 'value' })
        .withDelay(100);

      const service = mock.build();
      
      const start = Date.now();
      await service.get('key');
      const duration = Date.now() - start;

      expect(duration).toBeGreaterThanOrEqual(90);
    });
  });

  describe('Call Tracking', () => {
    it('should track get calls', async () => {
      const mock = mockStore({ 'key': 'value' });
      const service = mock.build();

      await service.get('key');
      await service.get('key');

      expect(mock.getGetCallCount()).toBe(2);
    });

    it('should track set calls', async () => {
      const mock = mockStore();
      const service = mock.build();

      await service.set('key1', 'value1');
      await service.set('key2', 'value2');

      expect(mock.getSetCallCount()).toBe(2);
    });

    it('should track delete calls', async () => {
      const mock = mockStore({ 'key': 'value' });
      const service = mock.build();

      await service.delete('key');

      expect(mock.getDeleteCallCount()).toBe(1);
    });

    it('should check if get was called with specific key', async () => {
      const mock = mockStore({ 'key1': 'value1' });
      const service = mock.build();

      await service.get('key1');

      expect(mock.wasGetCalledWith('key1')).toBe(true);
      expect(mock.wasGetCalledWith('key2')).toBe(false);
    });

    it('should check if set was called with specific key', async () => {
      const mock = mockStore();
      const service = mock.build();

      await service.set('key1', 'value1');

      expect(mock.wasSetCalledWith('key1')).toBe(true);
      expect(mock.wasSetCalledWith('key1', 'value1')).toBe(true);
      expect(mock.wasSetCalledWith('key1', 'wrong')).toBe(false);
    });

    it('should check if delete was called with specific key', async () => {
      const mock = mockStore({ 'key1': 'value1' });
      const service = mock.build();

      await service.delete('key1');

      expect(mock.wasDeleteCalledWith('key1')).toBe(true);
      expect(mock.wasDeleteCalledWith('key2')).toBe(false);
    });

    it('should get all calls', async () => {
      const mock = mockStore({ 'key': 'value' });
      const service = mock.build();

      await service.get('key');
      await service.set('key2', 'value2');
      await service.delete('key');

      const calls = mock.getCalls();
      expect(calls).toHaveLength(3);
      expect(calls[0].method).toBe('get');
      expect(calls[1].method).toBe('set');
      expect(calls[2].method).toBe('delete');
    });
  });

  describe('Reset Functionality', () => {
    it('should reset call history', async () => {
      const mock = mockStore({ 'key': 'value' });
      const service = mock.build();

      await service.get('key');
      expect(mock.getGetCallCount()).toBe(1);

      mock.reset();
      expect(mock.getGetCallCount()).toBe(0);
    });
  });

  describe('Integration Scenarios', () => {
    it('should support cache-like operations', async () => {
      const mock = mockStore();
      const service = mock.build();

      // Set cache entries
      await service.set('user:123', { name: 'Alice', email: 'alice@example.com' });
      await service.set('user:456', { name: 'Bob', email: 'bob@example.com' });

      // Get cache entries
      const user1 = await service.get('user:123');
      const user2 = await service.get('user:456');

      expect(user1).toEqual({ name: 'Alice', email: 'alice@example.com' });
      expect(user2).toEqual({ name: 'Bob', email: 'bob@example.com' });

      // Delete cache entry
      await service.delete('user:123');
      expect(await service.has('user:123')).toBe(false);
      expect(await service.has('user:456')).toBe(true);
    });

    it('should support session storage', async () => {
      const mock = mockStore({
        'session:abc123': {
          userId: '123',
          expiresAt: Date.now() + 3600000
        }
      });

      const service = mock.build();

      const session = await service.get('session:abc123');
      expect(session).toHaveProperty('userId', '123');

      // Update session
      await service.set('session:abc123', {
        userId: '123',
        expiresAt: Date.now() + 7200000,
        lastActivity: Date.now()
      });

      const updated = await service.get<any>('session:abc123');
      expect(updated).toHaveProperty('lastActivity');
    });

    it('should support configuration storage', async () => {
      const mock = mockStore({
        'config:theme': 'dark',
        'config:language': 'en',
        'config:notifications': true
      });

      const service = mock.build();

      const keys = await service.keys();
      const configKeys = keys.filter(k => k.startsWith('config:'));
      expect(configKeys).toHaveLength(3);

      const theme = await service.get('config:theme');
      expect(theme).toBe('dark');
    });
  });
});
