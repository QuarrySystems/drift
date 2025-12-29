import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ssmSecretsAdapter } from './index';

// Mock the AWS SDK
vi.mock('@aws-sdk/client-ssm', () => {
  const mockSend = vi.fn();
  
  return {
    SSMClient: vi.fn().mockImplementation(() => ({
      send: mockSend,
    })),
    GetParameterCommand: vi.fn().mockImplementation((input) => ({
      input,
      _type: 'GetParameterCommand',
    })),
    GetParametersCommand: vi.fn().mockImplementation((input) => ({
      input,
      _type: 'GetParametersCommand',
    })),
    __mockSend: mockSend,
  };
});

// Get the mock send function
async function getMockSend() {
  const mod = await import('@aws-sdk/client-ssm');
  return (mod as unknown as { __mockSend: ReturnType<typeof vi.fn> }).__mockSend;
}

describe('mcg-secrets-ssm', () => {
  beforeEach(async () => {
    const mockSend = await getMockSend();
    mockSend.mockReset();
  });
  
  describe('ssmSecretsAdapter', () => {
    it('should resolve ssm: references', async () => {
      const mockSend = await getMockSend();
      mockSend.mockResolvedValueOnce({
        Parameter: {
          Name: '/prod/db/password',
          Value: 'secret-password',
        },
      });
      
      const adapter = ssmSecretsAdapter({ cacheTtlMs: 0 });
      const value = await adapter.resolve('ssm:/prod/db/password');
      
      expect(value).toBe('secret-password');
      expect(mockSend).toHaveBeenCalledTimes(1);
    });
    
    it('should return undefined for missing parameters', async () => {
      const mockSend = await getMockSend();
      const notFoundError = new Error('ParameterNotFound');
      notFoundError.name = 'ParameterNotFound';
      mockSend.mockRejectedValueOnce(notFoundError);
      
      const adapter = ssmSecretsAdapter({ cacheTtlMs: 0 });
      const value = await adapter.resolve('ssm:/nonexistent');
      
      expect(value).toBeUndefined();
    });
    
    it('should return undefined for non-ssm references', async () => {
      const adapter = ssmSecretsAdapter();
      const value = await adapter.resolve('env:TEST');
      
      expect(value).toBeUndefined();
    });
    
    it('should correctly identify resolvable refs', () => {
      const adapter = ssmSecretsAdapter();
      
      expect(adapter.canResolve('ssm:/path/to/secret')).toBe(true);
      expect(adapter.canResolve('env:TEST')).toBe(false);
      expect(adapter.canResolve('literal:value')).toBe(false);
    });
    
    it('should cache resolved values', async () => {
      const mockSend = await getMockSend();
      mockSend.mockResolvedValue({
        Parameter: {
          Name: '/cached/param',
          Value: 'cached-value',
        },
      });
      
      const adapter = ssmSecretsAdapter({ cacheTtlMs: 60000 });
      
      // First call - should hit SSM
      await adapter.resolve('ssm:/cached/param');
      expect(mockSend).toHaveBeenCalledTimes(1);
      
      // Second call - should use cache
      const value = await adapter.resolve('ssm:/cached/param');
      expect(value).toBe('cached-value');
      expect(mockSend).toHaveBeenCalledTimes(1); // Still 1
    });
    
    it('should resolve many refs in batches', async () => {
      const mockSend = await getMockSend();
      mockSend.mockResolvedValueOnce({
        Parameters: [
          { Name: '/param1', Value: 'value1' },
          { Name: '/param2', Value: 'value2' },
        ],
      });
      
      const adapter = ssmSecretsAdapter({ cacheTtlMs: 0 });
      const results = await adapter.resolveMany([
        'ssm:/param1',
        'ssm:/param2',
        'env:IGNORED', // wrong type
      ]);
      
      expect(results.get('ssm:/param1')).toBe('value1');
      expect(results.get('ssm:/param2')).toBe('value2');
      expect(results.has('env:IGNORED')).toBe(false);
    });
    
    it('should mark missing params as undefined in batch', async () => {
      const mockSend = await getMockSend();
      mockSend.mockResolvedValueOnce({
        Parameters: [
          { Name: '/exists', Value: 'found' },
        ],
        // /missing is not in the response
      });
      
      const adapter = ssmSecretsAdapter({ cacheTtlMs: 0 });
      const results = await adapter.resolveMany([
        'ssm:/exists',
        'ssm:/missing',
      ]);
      
      expect(results.get('ssm:/exists')).toBe('found');
      expect(results.get('ssm:/missing')).toBeUndefined();
    });
    
    it('should use configured region', async () => {
      const { SSMClient } = await import('@aws-sdk/client-ssm');
      
      ssmSecretsAdapter({ region: 'eu-west-1' });
      
      expect(SSMClient).toHaveBeenCalledWith({ region: 'eu-west-1' });
    });
    
    it('should rethrow non-ParameterNotFound errors', async () => {
      const mockSend = await getMockSend();
      const accessDenied = new Error('Access Denied');
      accessDenied.name = 'AccessDeniedException';
      mockSend.mockRejectedValueOnce(accessDenied);
      
      const adapter = ssmSecretsAdapter({ cacheTtlMs: 0 });
      
      await expect(adapter.resolve('ssm:/forbidden')).rejects.toThrow('Access Denied');
    });
  });
});
