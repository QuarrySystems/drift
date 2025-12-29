/**
 * Tests for Service Validator
 */

import { describe, it, expect } from 'vitest';
import {
  validateService,
  hasCapability,
  checkVersionCompatibility,
  createServiceValidator,
} from '../service-validator';
import { SecretsContract } from '../contracts/secrets-contract';
import { HttpContract } from '../contracts/http-contract';
import type { ServiceContract } from '@quarry-systems/drift-contracts';

describe('Service Validator', () => {
  describe('validateService', () => {
    it('should validate a valid secrets service', () => {
      const validService = {
        resolve: async (key: string) => `secret-${key}`,
      };

      const result = validateService(SecretsContract, validService);

      expect(result.valid).toBe(true);
      expect(result.serviceName).toBe('secrets');
      expect(result.errors).toBeUndefined();
      expect(result.missingMethods).toBeUndefined();
    });

    it('should reject invalid secrets service', () => {
      const invalidService = {
        // Missing resolve method
        get: async () => 'value',
      };

      const result = validateService(SecretsContract, invalidService);

      expect(result.valid).toBe(false);
      expect(result.serviceName).toBe('secrets');
      expect(result.errors).toBeDefined();
      expect(result.missingMethods).toContain('resolve');
    });

    it('should validate a valid HTTP service', () => {
      const validService = {
        get: async (_url: string) => ({ data: 'response' }),
        post: async (_url: string, _body?: unknown) => ({ data: 'posted' }),
      };

      const result = validateService(HttpContract, validService);

      expect(result.valid).toBe(true);
      expect(result.serviceName).toBe('http');
    });

    it('should reject HTTP service missing required methods', () => {
      const invalidService = {
        get: async (_url: string) => ({ data: 'response' }),
        // Missing post method
      };

      const result = validateService(HttpContract, invalidService);

      expect(result.valid).toBe(false);
      expect(result.missingMethods).toContain('post');
    });

    it('should reject non-object instances', () => {
      const result = validateService(SecretsContract, null);

      expect(result.valid).toBe(false);
      expect(result.errors).toBeDefined();
    });

    it('should reject primitive values', () => {
      const result = validateService(SecretsContract, 'not an object');

      expect(result.valid).toBe(false);
    });
  });

  describe('hasCapability', () => {
    it('should detect streaming capability', () => {
      expect(hasCapability(HttpContract, 'streaming')).toBe(true);
      expect(hasCapability(SecretsContract, 'streaming')).toBe(false);
    });

    it('should detect batching capability', () => {
      expect(hasCapability(SecretsContract, 'batching')).toBe(true);
      expect(hasCapability(HttpContract, 'batching')).toBe(false);
    });

    it('should detect caching capability', () => {
      expect(hasCapability(SecretsContract, 'caching')).toBe(true);
      expect(hasCapability(HttpContract, 'caching')).toBe(true);
    });

    it('should return false for non-existent capability', () => {
      expect(hasCapability(SecretsContract, 'non-existent')).toBe(false);
    });

    it('should handle contract without capabilities', () => {
      const contract: ServiceContract = {
        name: 'test',
        version: '1.0.0',
        validate: (instance: unknown): instance is unknown => {
          return typeof instance === 'object' && instance !== null;
        },
      };

      expect(hasCapability(contract, 'streaming')).toBe(false);
    });
  });

  describe('checkVersionCompatibility', () => {
    describe('Exact version matching', () => {
      it('should match exact versions', () => {
        const result = checkVersionCompatibility('1.0.0', '1.0.0');

        expect(result.compatible).toBe(true);
        expect(result.required).toBe('1.0.0');
        expect(result.provided).toBe('1.0.0');
      });

      it('should reject different exact versions', () => {
        const result = checkVersionCompatibility('1.0.0', '1.0.1');

        expect(result.compatible).toBe(false);
        expect(result.reason).toBe('Version mismatch');
      });
    });

    describe('Caret (^) version matching', () => {
      it('should accept compatible minor versions', () => {
        const result = checkVersionCompatibility('^1.0.0', '1.2.0');

        expect(result.compatible).toBe(true);
      });

      it('should accept compatible patch versions', () => {
        const result = checkVersionCompatibility('^1.0.0', '1.0.5');

        expect(result.compatible).toBe(true);
      });

      it('should reject different major versions', () => {
        const result = checkVersionCompatibility('^1.0.0', '2.0.0');

        expect(result.compatible).toBe(false);
        expect(result.reason).toBe('Major version mismatch');
      });

      it('should reject older minor versions', () => {
        const result = checkVersionCompatibility('^1.5.0', '1.2.0');

        expect(result.compatible).toBe(false);
      });
    });

    describe('Tilde (~) version matching', () => {
      it('should accept compatible patch versions', () => {
        const result = checkVersionCompatibility('~1.0.0', '1.0.5');

        expect(result.compatible).toBe(true);
      });

      it('should reject different minor versions', () => {
        const result = checkVersionCompatibility('~1.0.0', '1.1.0');

        expect(result.compatible).toBe(false);
        expect(result.reason).toBe('Minor version mismatch');
      });

      it('should reject older patch versions', () => {
        const result = checkVersionCompatibility('~1.0.5', '1.0.2');

        expect(result.compatible).toBe(false);
      });
    });

    describe('Greater than or equal (>=) matching', () => {
      it('should accept newer versions', () => {
        const result = checkVersionCompatibility('>=1.0.0', '1.5.0');

        expect(result.compatible).toBe(true);
      });

      it('should accept equal versions', () => {
        const result = checkVersionCompatibility('>=1.0.0', '1.0.0');

        expect(result.compatible).toBe(true);
      });

      it('should reject older versions', () => {
        const result = checkVersionCompatibility('>=1.5.0', '1.2.0');

        expect(result.compatible).toBe(false);
        expect(result.reason).toBe('Version too old');
      });
    });

    describe('Greater than (>) matching', () => {
      it('should accept newer versions', () => {
        const result = checkVersionCompatibility('>1.0.0', '1.0.1');

        expect(result.compatible).toBe(true);
      });

      it('should reject equal versions', () => {
        const result = checkVersionCompatibility('>1.0.0', '1.0.0');

        expect(result.compatible).toBe(false);
      });

      it('should reject older versions', () => {
        const result = checkVersionCompatibility('>1.5.0', '1.2.0');

        expect(result.compatible).toBe(false);
      });
    });

    describe('Invalid version formats', () => {
      it('should handle invalid provided version', () => {
        const result = checkVersionCompatibility('1.0.0', 'invalid');

        expect(result.compatible).toBe(false);
        expect(result.reason).toBe('Invalid provided version format');
      });

      it('should handle invalid required version', () => {
        const result = checkVersionCompatibility('invalid', '1.0.0');

        expect(result.compatible).toBe(false);
        expect(result.reason).toBe('Invalid required version format');
      });
    });
  });

  describe('createServiceValidator', () => {
    it('should create a validator function', () => {
      const validator = createServiceValidator(SecretsContract);

      expect(typeof validator).toBe('function');
    });

    it('should validate using created validator', () => {
      const validator = createServiceValidator(SecretsContract);
      const validService = {
        resolve: async (key: string) => `secret-${key}`,
      };

      const result = validator(validService);

      expect(result.valid).toBe(true);
      expect(result.serviceName).toBe('secrets');
    });

    it('should reject invalid service using created validator', () => {
      const validator = createServiceValidator(SecretsContract);
      const invalidService = {};

      const result = validator(invalidService);

      expect(result.valid).toBe(false);
    });
  });

  describe('Custom Service Contracts', () => {
    it('should work with custom contracts', () => {
      interface CustomService {
        execute(): Promise<void>;
      }

      const customContract: ServiceContract<CustomService> = {
        name: 'custom',
        version: '2.0.0',
        requiredMethods: ['execute'],
        validate(instance: unknown): instance is CustomService {
          return (
            typeof instance === 'object' &&
            instance !== null &&
            'execute' in instance &&
            typeof (instance as Record<string, unknown>)['execute'] === 'function'
          );
        },
        capabilities: {
          async: true,
        },
      };

      const validService = {
        execute: async () => undefined,
      };

      const result = validateService(customContract, validService);

      expect(result.valid).toBe(true);
      expect(result.serviceName).toBe('custom');
    });
  });
});
