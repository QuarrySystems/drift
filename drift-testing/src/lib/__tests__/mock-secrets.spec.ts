/**
 * Tests for Mock Secrets Service
 */

import { describe, it, expect } from 'vitest';
import { mockSecrets } from '../mock-secrets';

describe('Mock Secrets Service', () => {
  describe('Basic Functionality', () => {
    it('should create mock with initial secrets', async () => {
      const mock = mockSecrets({
        'API_KEY': 'test-key',
        'DB_PASSWORD': 'test-password'
      });

      const service = mock.build();
      
      const apiKey = await service.resolve('API_KEY');
      const dbPassword = await service.resolve('DB_PASSWORD');

      expect(apiKey).toBe('test-key');
      expect(dbPassword).toBe('test-password');
    });

    it('should resolve empty string for unknown keys', async () => {
      const mock = mockSecrets();
      const service = mock.build();

      const result = await service.resolve('UNKNOWN_KEY');
      expect(result).toBe('');
    });

    it('should resolve many secrets', async () => {
      const mock = mockSecrets({
        'KEY1': 'value1',
        'KEY2': 'value2',
        'KEY3': 'value3'
      });

      const service = mock.build();
      const results = await service.resolveMany(['KEY1', 'KEY2', 'KEY3']);

      expect(results).toEqual({
        'KEY1': 'value1',
        'KEY2': 'value2',
        'KEY3': 'value3'
      });
    });
  });

  describe('Fluent API', () => {
    it('should add secrets with withSecret', async () => {
      const mock = mockSecrets()
        .withSecret('API_KEY', 'test-key')
        .withSecret('DB_PASSWORD', 'test-password');

      const service = mock.build();
      
      expect(await service.resolve('API_KEY')).toBe('test-key');
      expect(await service.resolve('DB_PASSWORD')).toBe('test-password');
    });

    it('should add multiple secrets with withSecrets', async () => {
      const mock = mockSecrets()
        .withSecrets({
          'KEY1': 'value1',
          'KEY2': 'value2'
        });

      const service = mock.build();
      
      expect(await service.resolve('KEY1')).toBe('value1');
      expect(await service.resolve('KEY2')).toBe('value2');
    });

    it('should configure resolve to return specific value', async () => {
      const mock = mockSecrets()
        .resolveReturns('CUSTOM_KEY', 'custom-value');

      const service = mock.build();
      
      expect(await service.resolve('CUSTOM_KEY')).toBe('custom-value');
    });
  });

  describe('Error Simulation', () => {
    it('should throw configured error on resolve', async () => {
      const mock = mockSecrets()
        .resolveThrows(new Error('Secret not found'));

      const service = mock.build();

      await expect(service.resolve('ANY_KEY')).rejects.toThrow('Secret not found');
    });

    it('should throw string error on resolve', async () => {
      const mock = mockSecrets()
        .resolveThrows('Access denied');

      const service = mock.build();

      await expect(service.resolve('ANY_KEY')).rejects.toThrow('Access denied');
    });

    it('should throw error on resolveMany', async () => {
      const mock = mockSecrets()
        .resolveManyThrows(new Error('Batch operation failed'));

      const service = mock.build();

      await expect(service.resolveMany(['KEY1', 'KEY2'])).rejects.toThrow('Batch operation failed');
    });
  });

  describe('Delay Simulation', () => {
    it('should delay resolve operation', async () => {
      const mock = mockSecrets({ 'KEY': 'value' })
        .resolveDelays(100);

      const service = mock.build();
      
      const start = Date.now();
      await service.resolve('KEY');
      const duration = Date.now() - start;

      expect(duration).toBeGreaterThanOrEqual(90); // Allow some margin
    });
  });

  describe('Call Tracking', () => {
    it('should track resolve calls', async () => {
      const mock = mockSecrets({ 'KEY': 'value' });
      const service = mock.build();

      await service.resolve('KEY');
      await service.resolve('KEY');

      expect(mock.getResolveCallCount()).toBe(2);
    });

    it('should track resolveMany calls', async () => {
      const mock = mockSecrets({ 'KEY1': 'value1', 'KEY2': 'value2' });
      const service = mock.build();

      await service.resolveMany(['KEY1', 'KEY2']);

      expect(mock.getResolveManyCallCount()).toBe(1);
    });

    it('should check if resolve was called with specific key', async () => {
      const mock = mockSecrets({ 'API_KEY': 'test-key' });
      const service = mock.build();

      await service.resolve('API_KEY');

      expect(mock.wasResolveCalledWith('API_KEY')).toBe(true);
      expect(mock.wasResolveCalledWith('OTHER_KEY')).toBe(false);
    });

    it('should get all calls', async () => {
      const mock = mockSecrets({ 'KEY': 'value' });
      const service = mock.build();

      await service.resolve('KEY');
      await service.resolveMany(['KEY']);

      const calls = mock.getCalls();
      expect(calls).toHaveLength(2);
      expect(calls[0].method).toBe('resolve');
      expect(calls[1].method).toBe('resolveMany');
    });

    it('should get calls for specific method', async () => {
      const mock = mockSecrets({ 'KEY': 'value' });
      const service = mock.build();

      await service.resolve('KEY1');
      await service.resolve('KEY2');
      await service.resolveMany(['KEY1', 'KEY2']);

      const resolveCalls = mock.getCallsFor('resolve');
      expect(resolveCalls).toHaveLength(2);
    });
  });

  describe('Reset Functionality', () => {
    it('should reset call history', async () => {
      const mock = mockSecrets({ 'KEY': 'value' });
      const service = mock.build();

      await service.resolve('KEY');
      expect(mock.getResolveCallCount()).toBe(1);

      mock.reset();
      expect(mock.getResolveCallCount()).toBe(0);
    });

    it('should allow reuse after reset', async () => {
      const mock = mockSecrets({ 'KEY': 'value' });
      const service = mock.build();

      await service.resolve('KEY');
      mock.reset();
      await service.resolve('KEY');

      expect(mock.getResolveCallCount()).toBe(1);
    });
  });

  describe('Integration Scenarios', () => {
    it('should support multiple secret lookups', async () => {
      const mock = mockSecrets({
        'DB_HOST': 'localhost',
        'DB_PORT': '5432',
        'DB_USER': 'admin',
        'DB_PASSWORD': 'secret'
      });

      const service = mock.build();

      const host = await service.resolve('DB_HOST');
      const port = await service.resolve('DB_PORT');
      const user = await service.resolve('DB_USER');
      const password = await service.resolve('DB_PASSWORD');

      expect(host).toBe('localhost');
      expect(port).toBe('5432');
      expect(user).toBe('admin');
      expect(password).toBe('secret');
      expect(mock.getResolveCallCount()).toBe(4);
    });

    it('should support batch secret resolution', async () => {
      const mock = mockSecrets({
        'AWS_ACCESS_KEY': 'AKIA...',
        'AWS_SECRET_KEY': 'secret...',
        'AWS_REGION': 'us-east-1'
      });

      const service = mock.build();
      const awsConfig = await service.resolveMany([
        'AWS_ACCESS_KEY',
        'AWS_SECRET_KEY',
        'AWS_REGION'
      ]);

      expect(awsConfig).toEqual({
        'AWS_ACCESS_KEY': 'AKIA...',
        'AWS_SECRET_KEY': 'secret...',
        'AWS_REGION': 'us-east-1'
      });
    });
  });
});
