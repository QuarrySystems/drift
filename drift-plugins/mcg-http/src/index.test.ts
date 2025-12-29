import { describe, it, expect } from 'vitest';
import {
  httpGet,
  httpPost,
  httpPut,
  httpPatch,
  httpDelete,
  withAuth,
  withHeaders,
  withRetry,
  withTimeout,
} from './index';

describe('mcg-http helpers', () => {
  describe('httpGet', () => {
    it('should create GET config', () => {
      const config = httpGet('https://api.example.com/users');
      
      expect(config.method).toBe('GET');
      expect(config.url).toBe('https://api.example.com/users');
    });

    it('should include options', () => {
      const config = httpGet('https://api.example.com/users', {
        headers: { 'X-Custom': 'value' },
      });
      
      expect(config.headers).toEqual({ 'X-Custom': 'value' });
    });
  });

  describe('httpPost', () => {
    it('should create POST config with body', () => {
      const config = httpPost('https://api.example.com/users', { name: 'Alice' });
      
      expect(config.method).toBe('POST');
      expect(config.url).toBe('https://api.example.com/users');
      expect(config.body).toEqual({ name: 'Alice' });
    });
  });

  describe('httpPut', () => {
    it('should create PUT config', () => {
      const config = httpPut('https://api.example.com/users/1', { name: 'Bob' });
      
      expect(config.method).toBe('PUT');
      expect(config.body).toEqual({ name: 'Bob' });
    });
  });

  describe('httpPatch', () => {
    it('should create PATCH config', () => {
      const config = httpPatch('https://api.example.com/users/1', { name: 'Charlie' });
      
      expect(config.method).toBe('PATCH');
    });
  });

  describe('httpDelete', () => {
    it('should create DELETE config', () => {
      const config = httpDelete('https://api.example.com/users/1');
      
      expect(config.method).toBe('DELETE');
    });
  });

  describe('withAuth', () => {
    it('should add Bearer token by default', () => {
      const base = httpGet('https://api.example.com');
      const config = withAuth(base, 'my-token');
      
      expect(config.headers?.Authorization).toBe('Bearer my-token');
    });

    it('should add Basic auth when specified', () => {
      const base = httpGet('https://api.example.com');
      const config = withAuth(base, 'credentials', 'Basic');
      
      expect(config.headers?.Authorization).toBe('Basic credentials');
    });

    it('should preserve existing headers', () => {
      const base = httpGet('https://api.example.com', {
        headers: { 'X-Custom': 'value' },
      });
      const config = withAuth(base, 'token');
      
      expect(config.headers?.['X-Custom']).toBe('value');
      expect(config.headers?.Authorization).toBe('Bearer token');
    });
  });

  describe('withHeaders', () => {
    it('should add headers', () => {
      const base = httpGet('https://api.example.com');
      const config = withHeaders(base, {
        'Content-Type': 'application/json',
        'X-Custom': 'value',
      });
      
      expect(config.headers?.['Content-Type']).toBe('application/json');
      expect(config.headers?.['X-Custom']).toBe('value');
    });

    it('should merge with existing headers', () => {
      const base = httpGet('https://api.example.com', {
        headers: { 'X-Existing': 'existing' },
      });
      const config = withHeaders(base, { 'X-New': 'new' });
      
      expect(config.headers?.['X-Existing']).toBe('existing');
      expect(config.headers?.['X-New']).toBe('new');
    });
  });

  describe('withRetry', () => {
    it('should set retry options', () => {
      const base = httpGet('https://api.example.com');
      const config = withRetry(base, 3, 1000);
      
      expect(config.retries).toBe(3);
      expect(config.retryDelayMs).toBe(1000);
    });
  });

  describe('withTimeout', () => {
    it('should set timeout', () => {
      const base = httpGet('https://api.example.com');
      const config = withTimeout(base, 5000);
      
      expect(config.timeoutMs).toBe(5000);
    });
  });

  describe('chaining helpers', () => {
    it('should allow chaining multiple helpers', () => {
      const config = withTimeout(
        withRetry(
          withAuth(
            withHeaders(
              httpPost('https://api.example.com/data', { key: 'value' }),
              { 'Content-Type': 'application/json' }
            ),
            'token'
          ),
          3,
          1000
        ),
        5000
      );
      
      expect(config.method).toBe('POST');
      expect(config.headers?.['Content-Type']).toBe('application/json');
      expect(config.headers?.Authorization).toBe('Bearer token');
      expect(config.retries).toBe(3);
      expect(config.timeoutMs).toBe(5000);
    });
  });
});
