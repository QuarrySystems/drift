/**
 * Tests for Mock HTTP Service
 */

import { describe, it, expect } from 'vitest';
import { mockHttp } from '../mock-http';

describe('Mock HTTP Service', () => {
  describe('GET Requests', () => {
    it('should return configured response for GET', async () => {
      const mock = mockHttp()
        .getReturns('/api/users', { users: [{ id: 1, name: 'Test' }] });

      const service = mock.build();
      const response = await service.get('/api/users');

      expect(response.status).toBe(200);
      expect(response.data).toEqual({ users: [{ id: 1, name: 'Test' }] });
    });

    it('should track GET calls', async () => {
      const mock = mockHttp()
        .getReturns('/api/users', { users: [] });

      const service = mock.build();
      await service.get('/api/users');
      await service.get('/api/users');

      expect(mock.getGetCallCount()).toBe(2);
    });

    it('should check if GET was called with specific URL', async () => {
      const mock = mockHttp();
      const service = mock.build();

      await service.get('/api/users');

      expect(mock.wasGetCalledWith('/api/users')).toBe(true);
      expect(mock.wasGetCalledWith('/api/posts')).toBe(false);
    });

    it('should throw configured error on GET', async () => {
      const mock = mockHttp()
        .getThrows('/api/users', new Error('Network error'));

      const service = mock.build();

      await expect(service.get('/api/users')).rejects.toThrow('Network error');
    });
  });

  describe('POST Requests', () => {
    it('should return configured response for POST', async () => {
      const mock = mockHttp()
        .postReturns('/api/users', { id: 1, name: 'Created' }, 201);

      const service = mock.build();
      const response = await service.post('/api/users', { name: 'Test' });

      expect(response.status).toBe(201);
      expect(response.data).toEqual({ id: 1, name: 'Created' });
    });

    it('should track POST calls', async () => {
      const mock = mockHttp();
      const service = mock.build();

      await service.post('/api/users', { name: 'Test' });

      expect(mock.getPostCallCount()).toBe(1);
    });

    it('should check if POST was called with specific URL', async () => {
      const mock = mockHttp();
      const service = mock.build();

      await service.post('/api/users', { name: 'Test' });

      expect(mock.wasPostCalledWith('/api/users')).toBe(true);
    });

    it('should throw configured error on POST', async () => {
      const mock = mockHttp()
        .postThrows('/api/users', 'Validation error');

      const service = mock.build();

      await expect(service.post('/api/users', {})).rejects.toThrow('Validation error');
    });
  });

  describe('PUT Requests', () => {
    it('should return configured response for PUT', async () => {
      const mock = mockHttp()
        .putReturns('/api/users/1', { id: 1, name: 'Updated' });

      const service = mock.build();
      const response = await service.put('/api/users/1', { name: 'Updated' });

      expect(response.status).toBe(200);
      expect(response.data).toEqual({ id: 1, name: 'Updated' });
    });
  });

  describe('DELETE Requests', () => {
    it('should return configured response for DELETE', async () => {
      const mock = mockHttp()
        .deleteReturns('/api/users/1', {}, 204);

      const service = mock.build();
      const response = await service.delete('/api/users/1');

      expect(response.status).toBe(204);
    });
  });

  describe('Delay Simulation', () => {
    it('should delay all requests', async () => {
      const mock = mockHttp()
        .withDelay(100);

      const service = mock.build();
      
      const start = Date.now();
      await service.get('/api/test');
      const duration = Date.now() - start;

      expect(duration).toBeGreaterThanOrEqual(90);
    });
  });

  describe('Call Tracking', () => {
    it('should track all HTTP methods', async () => {
      const mock = mockHttp();
      const service = mock.build();

      await service.get('/api/users');
      await service.post('/api/users', {});
      await service.put('/api/users/1', {});
      await service.delete('/api/users/1');

      const calls = mock.getCalls();
      expect(calls).toHaveLength(4);
      expect(calls[0].method).toBe('get');
      expect(calls[1].method).toBe('post');
      expect(calls[2].method).toBe('put');
      expect(calls[3].method).toBe('delete');
    });

    it('should track request arguments', async () => {
      const mock = mockHttp();
      const service = mock.build();

      await service.get('/api/users', { headers: { 'Authorization': 'Bearer token' } });

      const calls = mock.getCallsFor('get');
      expect(calls[0].args[0]).toBe('/api/users');
      expect(calls[0].args[1]).toEqual({ headers: { 'Authorization': 'Bearer token' } });
    });
  });

  describe('Reset Functionality', () => {
    it('should reset call history', async () => {
      const mock = mockHttp();
      const service = mock.build();

      await service.get('/api/users');
      expect(mock.getGetCallCount()).toBe(1);

      mock.reset();
      expect(mock.getGetCallCount()).toBe(0);
    });
  });

  describe('Integration Scenarios', () => {
    it('should support REST API workflow', async () => {
      const mock = mockHttp()
        .getReturns('/api/users', { users: [] })
        .postReturns('/api/users', { id: 1, name: 'Test' }, 201)
        .putReturns('/api/users/1', { id: 1, name: 'Updated' })
        .deleteReturns('/api/users/1', {}, 204);

      const service = mock.build();

      // List users
      const listResponse = await service.get('/api/users');
      expect(listResponse.data).toEqual({ users: [] });

      // Create user
      const createResponse = await service.post('/api/users', { name: 'Test' });
      expect(createResponse.status).toBe(201);
      expect(createResponse.data).toEqual({ id: 1, name: 'Test' });

      // Update user
      const updateResponse = await service.put('/api/users/1', { name: 'Updated' });
      expect(updateResponse.data).toEqual({ id: 1, name: 'Updated' });

      // Delete user
      const deleteResponse = await service.delete('/api/users/1');
      expect(deleteResponse.status).toBe(204);

      // Verify all calls were made
      expect(mock.getGetCallCount()).toBe(1);
      expect(mock.getPostCallCount()).toBe(1);
    });

    it('should support error handling workflow', async () => {
      const mock = mockHttp()
        .getReturns('/api/users', { users: [] })
        .postThrows('/api/users', new Error('Validation failed'));

      const service = mock.build();

      // Successful GET
      const getResponse = await service.get('/api/users');
      expect(getResponse.status).toBe(200);

      // Failed POST
      await expect(service.post('/api/users', {})).rejects.toThrow('Validation failed');

      // Verify GET succeeded but POST failed
      expect(mock.getGetCallCount()).toBe(1);
      expect(mock.getPostCallCount()).toBe(1);
    });
  });
});
