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

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  envSecretsAdapter,
  literalSecretsAdapter,
  createSecretsAdapter,
  defaultSecretsAdapter,
  resolveRequired,
} from './index';

describe('mcg-secrets', () => {
  describe('envSecretsAdapter', () => {
    const originalEnv = process.env;
    
    beforeEach(() => {
      process.env = { ...originalEnv };
    });
    
    afterEach(() => {
      process.env = originalEnv;
    });
    
    it('should resolve env: references', async () => {
      process.env.TEST_SECRET = 'my-secret-value';
      const adapter = envSecretsAdapter();
      
      const value = await adapter.resolve('env:TEST_SECRET');
      expect(value).toBe('my-secret-value');
    });
    
    it('should return undefined for missing env vars', async () => {
      const adapter = envSecretsAdapter();
      
      const value = await adapter.resolve('env:NONEXISTENT_VAR');
      expect(value).toBeUndefined();
    });
    
    it('should return undefined for non-env references', async () => {
      const adapter = envSecretsAdapter();
      
      const value = await adapter.resolve('ssm:/path/to/secret');
      expect(value).toBeUndefined();
    });
    
    it('should correctly identify resolvable refs', () => {
      const adapter = envSecretsAdapter();
      
      expect(adapter.canResolve('env:TEST')).toBe(true);
      expect(adapter.canResolve('ssm:/path')).toBe(false);
      expect(adapter.canResolve('literal:value')).toBe(false);
    });
    
    it('should resolve many refs', async () => {
      process.env.VAR_A = 'value-a';
      process.env.VAR_B = 'value-b';
      const adapter = envSecretsAdapter();
      
      const results = await adapter.resolveMany([
        'env:VAR_A',
        'env:VAR_B',
        'env:VAR_C', // doesn't exist
        'ssm:/ignored', // wrong type
      ]);
      
      expect(results.get('env:VAR_A')).toBe('value-a');
      expect(results.get('env:VAR_B')).toBe('value-b');
      expect(results.get('env:VAR_C')).toBeUndefined();
      expect(results.has('ssm:/ignored')).toBe(false);
    });
  });
  
  describe('literalSecretsAdapter', () => {
    it('should resolve literal: references', async () => {
      const adapter = literalSecretsAdapter();
      
      const value = await adapter.resolve('literal:my-test-value');
      expect(value).toBe('my-test-value');
    });
    
    it('should handle empty literal values', async () => {
      const adapter = literalSecretsAdapter();
      
      const value = await adapter.resolve('literal:');
      expect(value).toBe('');
    });
    
    it('should return undefined for non-literal references', async () => {
      const adapter = literalSecretsAdapter();
      
      const value = await adapter.resolve('env:TEST');
      expect(value).toBeUndefined();
    });
    
    it('should correctly identify resolvable refs', () => {
      const adapter = literalSecretsAdapter();
      
      expect(adapter.canResolve('literal:test')).toBe(true);
      expect(adapter.canResolve('env:TEST')).toBe(false);
    });
  });
  
  describe('createSecretsAdapter (composite)', () => {
    const originalEnv = process.env;
    
    beforeEach(() => {
      process.env = { ...originalEnv };
    });
    
    afterEach(() => {
      process.env = originalEnv;
    });
    
    it('should chain multiple adapters', async () => {
      process.env.MY_VAR = 'env-value';
      
      const secrets = createSecretsAdapter()
        .use(envSecretsAdapter())
        .use(literalSecretsAdapter());
      
      expect(await secrets.resolve('env:MY_VAR')).toBe('env-value');
      expect(await secrets.resolve('literal:test')).toBe('test');
    });
    
    it('should return undefined for unhandled refs', async () => {
      const secrets = createSecretsAdapter()
        .use(envSecretsAdapter());
      
      const value = await secrets.resolve('ssm:/path');
      expect(value).toBeUndefined();
    });
    
    it('should route to first matching adapter', async () => {
      const secrets = createSecretsAdapter()
        .use(envSecretsAdapter())
        .use(literalSecretsAdapter());
      
      // env adapter handles env: refs
      expect(secrets.canResolve('env:TEST')).toBe(true);
      // literal adapter handles literal: refs
      expect(secrets.canResolve('literal:test')).toBe(true);
      // neither handles ssm:
      expect(secrets.canResolve('ssm:/path')).toBe(false);
    });
    
    it('should resolve many from multiple adapters', async () => {
      process.env.ENV_VAR = 'from-env';
      
      const secrets = createSecretsAdapter()
        .use(envSecretsAdapter())
        .use(literalSecretsAdapter());
      
      const results = await secrets.resolveMany([
        'env:ENV_VAR',
        'literal:from-literal',
        'ssm:/ignored',
      ]);
      
      expect(results.get('env:ENV_VAR')).toBe('from-env');
      expect(results.get('literal:from-literal')).toBe('from-literal');
      expect(results.has('ssm:/ignored')).toBe(false);
    });
  });
  
  describe('defaultSecretsAdapter', () => {
    it('should include env and literal adapters', async () => {
      const secrets = defaultSecretsAdapter();
      
      expect(secrets.canResolve('env:TEST')).toBe(true);
      expect(secrets.canResolve('literal:test')).toBe(true);
    });
  });
  
  describe('resolveRequired', () => {
    const originalEnv = process.env;
    
    beforeEach(() => {
      process.env = { ...originalEnv };
    });
    
    afterEach(() => {
      process.env = originalEnv;
    });
    
    it('should return value when found', async () => {
      process.env.REQUIRED_VAR = 'required-value';
      const adapter = envSecretsAdapter();
      
      const value = await resolveRequired(adapter, 'env:REQUIRED_VAR');
      expect(value).toBe('required-value');
    });
    
    it('should throw when not found', async () => {
      const adapter = envSecretsAdapter();
      
      await expect(
        resolveRequired(adapter, 'env:MISSING_VAR')
      ).rejects.toThrow('Secret not found: env:MISSING_VAR');
    });
  });
});
