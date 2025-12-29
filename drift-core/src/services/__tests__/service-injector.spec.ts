/**
 * Tests for Service Injector
 */

import { describe, it, expect } from 'vitest';
import {
  isServiceFactory,
  isServiceDefinition,
  normalizeServiceEntry,
  mergeServices,
  resolveServicesForRun,
  validateRequiredServices,
  getServiceScope,
  isServiceRequired,
  defineService,
} from '../service-injector';
import type { ServiceRunContext } from '@quarry-systems/drift-contracts';

describe('Service Injector', () => {
  describe('Type Guards', () => {
    describe('isServiceFactory', () => {
      it('should identify function as factory', () => {
        const factory = () => ({ value: 'test' });
        expect(isServiceFactory(factory)).toBe(true);
      });

      it('should reject non-function values', () => {
        expect(isServiceFactory({ value: 'test' })).toBe(false);
        expect(isServiceFactory('string')).toBe(false);
        expect(isServiceFactory(null)).toBe(false);
        expect(isServiceFactory(undefined)).toBe(false);
      });
    });

    describe('isServiceDefinition', () => {
      it('should identify service definition', () => {
        const def = {
          instance: { value: 'test' },
          scope: 'global' as const,
        };
        expect(isServiceDefinition(def)).toBe(true);
      });

      it('should identify definition with only instance', () => {
        const def = {
          instance: { value: 'test' },
        };
        expect(isServiceDefinition(def)).toBe(true);
      });

      it('should reject plain objects', () => {
        expect(isServiceDefinition({ value: 'test' })).toBe(false);
        expect(isServiceDefinition(null)).toBe(false);
        expect(isServiceDefinition('string')).toBe(false);
      });
    });
  });

  describe('normalizeServiceEntry', () => {
    it('should pass through service definition', () => {
      const def = {
        instance: { value: 'test' },
        scope: 'global' as const,
        required: true,
      };
      const normalized = normalizeServiceEntry(def);
      expect(normalized).toEqual(def);
    });

    it('should normalize factory function to per-run definition', () => {
      const factory = () => ({ value: 'test' });
      const normalized = normalizeServiceEntry(factory);
      
      expect(normalized.instance).toBe(factory);
      expect(normalized.scope).toBe('per-run');
    });

    it('should normalize plain object to global definition', () => {
      const service = { value: 'test' };
      const normalized = normalizeServiceEntry(service);
      
      expect(normalized.instance).toBe(service);
      expect(normalized.scope).toBe('global');
    });
  });

  describe('mergeServices', () => {
    describe('runtime-overrides strategy (default)', () => {
      it('should allow runtime services to override plugin services', () => {
        const pluginServices = {
          secrets: { type: 'plugin-secrets' },
          store: { type: 'plugin-store' },
        };
        
        const runtimeServices = {
          secrets: { type: 'runtime-secrets' },
        };
        
        const result = mergeServices(pluginServices, runtimeServices, 'runtime-overrides');
        
        expect(result.services.secrets).toEqual({ type: 'runtime-secrets' });
        expect(result.services.store).toEqual({ type: 'plugin-store' });
        expect(result.overridden).toContain('secrets');
        expect(result.fromPlugins).toContain('store');
        expect(result.fromRuntime).toContain('secrets');
      });

      it('should include services from both sources', () => {
        const pluginServices = {
          secrets: { type: 'plugin-secrets' },
        };
        
        const runtimeServices = {
          store: { type: 'runtime-store' },
        };
        
        const result = mergeServices(pluginServices, runtimeServices);
        
        expect(result.services.secrets).toEqual({ type: 'plugin-secrets' });
        expect(result.services.store).toEqual({ type: 'runtime-store' });
        expect(result.overridden).toHaveLength(0);
        expect(result.fromPlugins).toContain('secrets');
        expect(result.fromRuntime).toContain('store');
      });

      it('should handle empty runtime services', () => {
        const pluginServices = {
          secrets: { type: 'plugin-secrets' },
        };
        
        const result = mergeServices(pluginServices, {});
        
        expect(result.services.secrets).toEqual({ type: 'plugin-secrets' });
        expect(result.fromPlugins).toContain('secrets');
        expect(result.fromRuntime).toHaveLength(0);
      });

      it('should handle empty plugin services', () => {
        const runtimeServices = {
          secrets: { type: 'runtime-secrets' },
        };
        
        const result = mergeServices({}, runtimeServices);
        
        expect(result.services.secrets).toEqual({ type: 'runtime-secrets' });
        expect(result.fromRuntime).toContain('secrets');
        expect(result.fromPlugins).toHaveLength(0);
      });
    });

    describe('plugin-overrides strategy', () => {
      it('should allow plugin services to override runtime services', () => {
        const pluginServices = {
          secrets: { type: 'plugin-secrets' },
        };
        
        const runtimeServices = {
          secrets: { type: 'runtime-secrets' },
        };
        
        const result = mergeServices(pluginServices, runtimeServices, 'plugin-overrides');
        
        expect(result.services.secrets).toEqual({ type: 'plugin-secrets' });
        expect(result.fromPlugins).toContain('secrets');
        expect(result.overridden).toHaveLength(0);
      });
    });

    describe('error-on-conflict strategy', () => {
      it('should detect conflicts without merging', () => {
        const pluginServices = {
          secrets: { type: 'plugin-secrets' },
        };
        
        const runtimeServices = {
          secrets: { type: 'runtime-secrets' },
        };
        
        const result = mergeServices(pluginServices, runtimeServices, 'error-on-conflict');
        
        expect(result.conflicts).toContain('secrets');
        expect(result.conflicts).toHaveLength(1);
      });

      it('should not report conflicts for non-overlapping services', () => {
        const pluginServices = {
          secrets: { type: 'plugin-secrets' },
        };
        
        const runtimeServices = {
          store: { type: 'runtime-store' },
        };
        
        const result = mergeServices(pluginServices, runtimeServices, 'error-on-conflict');
        
        expect(result.conflicts).toBeUndefined();
        expect(result.services.secrets).toEqual({ type: 'plugin-secrets' });
        expect(result.services.store).toEqual({ type: 'runtime-store' });
      });
    });

    it('should handle service factories in runtime services', () => {
      const pluginServices = {
        secrets: { type: 'plugin-secrets' },
      };
      
      const factory = () => ({ type: 'runtime-auth' });
      const runtimeServices = {
        auth: factory,
      };
      
      const result = mergeServices(pluginServices, runtimeServices);
      
      expect(result.services.auth).toBe(factory);
      expect(result.fromRuntime).toContain('auth');
    });
  });

  describe('resolveServicesForRun', () => {
    const mockRunContext: ServiceRunContext = {
      runId: 'run-123',
      graphId: 'graph-456',
      timestamp: Date.now(),
    };

    it('should resolve global services directly', async () => {
      const services = {
        secrets: { type: 'secrets-service' },
        store: { type: 'store-service' },
      };
      
      const resolved = await resolveServicesForRun(services, mockRunContext);
      
      expect(resolved.secrets).toEqual({ type: 'secrets-service' });
      expect(resolved.store).toEqual({ type: 'store-service' });
    });

    it('should invoke per-run factory functions', async () => {
      const factory = (ctx: ServiceRunContext) => ({
        type: 'auth-service',
        runId: ctx.runId,
      });
      
      const services = {
        auth: defineService(factory, { scope: 'per-run' }),
      };
      
      const resolved = await resolveServicesForRun(services, mockRunContext);
      
      expect(resolved.auth).toEqual({
        type: 'auth-service',
        runId: 'run-123',
      });
    });

    it('should handle async factory functions', async () => {
      const factory = async (ctx: ServiceRunContext) => {
        await new Promise(resolve => setTimeout(resolve, 10));
        return { type: 'async-service', runId: ctx.runId };
      };
      
      const services = {
        async: defineService(factory, { scope: 'per-run' }),
      };
      
      const resolved = await resolveServicesForRun(services, mockRunContext);
      
      expect(resolved.async).toEqual({
        type: 'async-service',
        runId: 'run-123',
      });
    });

    it('should handle mix of global and per-run services', async () => {
      const factory = (ctx: ServiceRunContext) => ({
        runId: ctx.runId,
      });
      
      const services = {
        secrets: { type: 'global-secrets' },
        auth: defineService(factory, { scope: 'per-run' }),
      };
      
      const resolved = await resolveServicesForRun(services, mockRunContext);
      
      expect(resolved.secrets).toEqual({ type: 'global-secrets' });
      expect(resolved.auth).toEqual({ runId: 'run-123' });
    });

    it('should pass run context to factories', async () => {
      let capturedContext: ServiceRunContext | null = null;
      
      const factory = (ctx: ServiceRunContext) => {
        capturedContext = ctx;
        return { type: 'test' };
      };
      
      const services = {
        test: defineService(factory, { scope: 'per-run' }),
      };
      
      await resolveServicesForRun(services, mockRunContext);
      
      expect(capturedContext).toEqual(mockRunContext);
    });

    it('should handle plain factory functions', async () => {
      const factory = () => ({ type: 'plain-factory' });
      
      const services = {
        test: factory,
      };
      
      const resolved = await resolveServicesForRun(services, mockRunContext);
      
      expect(resolved.test).toEqual({ type: 'plain-factory' });
    });
  });

  describe('validateRequiredServices', () => {
    it('should pass when all required services are present', () => {
      const services = {
        secrets: { type: 'secrets' },
        store: { type: 'store' },
      };
      
      expect(() => {
        validateRequiredServices(services, ['secrets', 'store']);
      }).not.toThrow();
    });

    it('should throw when required service is missing', () => {
      const services = {
        secrets: { type: 'secrets' },
      };
      
      expect(() => {
        validateRequiredServices(services, ['secrets', 'store']);
      }).toThrow(/Missing required services: store/);
    });

    it('should throw when multiple required services are missing', () => {
      const services = {};
      
      expect(() => {
        validateRequiredServices(services, ['secrets', 'store', 'auth']);
      }).toThrow(/Missing required services: secrets, store, auth/);
    });

    it('should throw when required service is undefined', () => {
      const services = {
        secrets: undefined,
      };
      
      expect(() => {
        validateRequiredServices(services, ['secrets']);
      }).toThrow(/Missing required services: secrets/);
    });

    it('should throw when required service is null', () => {
      const services = {
        secrets: null,
      };
      
      expect(() => {
        validateRequiredServices(services, ['secrets']);
      }).toThrow(/Missing required services: secrets/);
    });

    it('should pass with empty required services list', () => {
      const services = {};
      
      expect(() => {
        validateRequiredServices(services, []);
      }).not.toThrow();
    });
  });

  describe('getServiceScope', () => {
    it('should return global for plain objects', () => {
      const service = { type: 'test' };
      expect(getServiceScope(service)).toBe('global');
    });

    it('should return per-run for factory functions', () => {
      const factory = () => ({ type: 'test' });
      expect(getServiceScope(factory)).toBe('per-run');
    });

    it('should return scope from service definition', () => {
      const def = defineService({ type: 'test' }, { scope: 'global' });
      expect(getServiceScope(def)).toBe('global');
    });

    it('should return per-run for factory in definition', () => {
      const factory = () => ({ type: 'test' });
      const def = defineService(factory, { scope: 'per-run' });
      expect(getServiceScope(def)).toBe('per-run');
    });
  });

  describe('isServiceRequired', () => {
    it('should return false for plain objects', () => {
      const service = { type: 'test' };
      expect(isServiceRequired(service)).toBe(false);
    });

    it('should return false for factory functions', () => {
      const factory = () => ({ type: 'test' });
      expect(isServiceRequired(factory)).toBe(false);
    });

    it('should return true for required service definition', () => {
      const def = defineService({ type: 'test' }, { required: true });
      expect(isServiceRequired(def)).toBe(true);
    });

    it('should return false for non-required service definition', () => {
      const def = defineService({ type: 'test' }, { required: false });
      expect(isServiceRequired(def)).toBe(false);
    });

    it('should return false when required is not specified', () => {
      const def = defineService({ type: 'test' });
      expect(isServiceRequired(def)).toBe(false);
    });
  });

  describe('defineService', () => {
    it('should create service definition with global scope for objects', () => {
      const service = { type: 'test' };
      const def = defineService(service);
      
      expect(def.instance).toBe(service);
      expect(def.scope).toBe('global');
    });

    it('should create service definition with per-run scope for factories', () => {
      const factory = () => ({ type: 'test' });
      const def = defineService(factory);
      
      expect(def.instance).toBe(factory);
      expect(def.scope).toBe('per-run');
    });

    it('should allow explicit scope override', () => {
      const service = { type: 'test' };
      const def = defineService(service, { scope: 'per-run' });
      
      expect(def.scope).toBe('per-run');
    });

    it('should include required flag', () => {
      const service = { type: 'test' };
      const def = defineService(service, { required: true });
      
      expect(def.required).toBe(true);
    });

    it('should include metadata', () => {
      const service = { type: 'test' };
      const metadata = { version: '1.0.0', author: 'test' };
      const def = defineService(service, { metadata });
      
      expect(def.metadata).toEqual(metadata);
    });

    it('should handle all options together', () => {
      const factory = () => ({ type: 'test' });
      const metadata = { version: '1.0.0' };
      const def = defineService(factory, {
        scope: 'per-run',
        required: true,
        metadata,
      });
      
      expect(def.instance).toBe(factory);
      expect(def.scope).toBe('per-run');
      expect(def.required).toBe(true);
      expect(def.metadata).toEqual(metadata);
    });
  });

  describe('Integration Tests', () => {
    it('should handle complete service injection workflow', async () => {
      // Plugin provides default services
      const pluginServices = {
        secrets: { type: 'env-secrets', resolve: () => 'secret' },
        store: { type: 'memory-store' },
      };
      
      // Runtime overrides secrets and adds auth factory
      const authFactory = (ctx: ServiceRunContext) => ({
        type: 'auth-service',
        userId: `user-${ctx.runId}`,
      });
      
      const runtimeServices = {
        secrets: { type: 'vault-secrets', resolve: () => 'vault-secret' },
        auth: authFactory,
      };
      
      // Merge services
      const mergeResult = mergeServices(pluginServices, runtimeServices);
      
      expect(mergeResult.services.secrets).toEqual({
        type: 'vault-secrets',
        resolve: expect.any(Function),
      });
      expect(mergeResult.services.store).toEqual({ type: 'memory-store' });
      expect(mergeResult.services.auth).toBe(authFactory);
      expect(mergeResult.overridden).toContain('secrets');
      
      // Resolve for run
      const runContext: ServiceRunContext = {
        runId: 'run-123',
        graphId: 'graph-456',
        timestamp: Date.now(),
      };
      
      const resolved = await resolveServicesForRun(mergeResult.services, runContext);
      
      expect(resolved.secrets).toEqual({
        type: 'vault-secrets',
        resolve: expect.any(Function),
      });
      expect(resolved.store).toEqual({ type: 'memory-store' });
      expect(resolved.auth).toEqual({
        type: 'auth-service',
        userId: 'user-run-123',
      });
      
      // Validate required services
      expect(() => {
        validateRequiredServices(resolved, ['secrets', 'store']);
      }).not.toThrow();
    });

    it('should handle service definitions with metadata', async () => {
      const pluginServices = {
        secrets: defineService(
          { type: 'plugin-secrets' },
          {
            scope: 'global',
            required: true,
            metadata: { version: '1.0.0', provider: 'plugin' },
          }
        ),
      };
      
      const runtimeServices = {
        auth: defineService(
          (ctx: ServiceRunContext) => ({ runId: ctx.runId }),
          {
            scope: 'per-run',
            required: false,
            metadata: { version: '2.0.0', provider: 'runtime' },
          }
        ),
      };
      
      const mergeResult = mergeServices(pluginServices, runtimeServices);
      
      // mergeServices extracts the instance from ServiceDefinition
      // So merged services contain raw instances/factories, not definitions
      expect(mergeResult.services['secrets']).toEqual({ type: 'plugin-secrets' });
      expect(isServiceFactory(mergeResult.services['auth'])).toBe(true);
      
      // Verify merge metadata
      expect(mergeResult.fromPlugins).toContain('secrets');
      expect(mergeResult.fromRuntime).toContain('auth');
      
      // Resolve services for a run
      const runContext: ServiceRunContext = {
        runId: 'run-789',
        graphId: 'graph-012',
        timestamp: Date.now(),
      };
      
      const resolved = await resolveServicesForRun(mergeResult.services, runContext);
      
      // Global service is used directly
      expect(resolved['secrets']).toEqual({ type: 'plugin-secrets' });
      // Per-run factory is invoked with run context
      expect(resolved['auth']).toEqual({ runId: 'run-789' });
    });
  });
});
