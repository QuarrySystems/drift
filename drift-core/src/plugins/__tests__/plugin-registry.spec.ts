/**
 * Tests for Plugin Registry
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { PluginRegistry } from '../plugin-registry';
import type { Plugin, PluginMetadata } from '@quarry-systems/drift-contracts';

describe('PluginRegistry', () => {
  let registry: PluginRegistry;

  beforeEach(() => {
    registry = new PluginRegistry('0.3.0');
  });

  describe('Plugin Registration', () => {
    it('should register a valid plugin', () => {
      const plugin: Plugin = {
        name: 'test-plugin',
        version: '1.0.0',
        services: {
          testService: { value: 'test' }
        }
      };

      registry.register(plugin, { compatibleWith: '^0.3.0' });

      expect(registry.has('test-plugin')).toBe(true);
      expect(registry.get('test-plugin')).toBe(plugin);
    });

    it('should throw error for invalid plugin name', () => {
      const plugin: Plugin = {
        name: 'Test_Plugin',  // Invalid: uppercase and underscore
        version: '1.0.0'
      };

      expect(() => {
        registry.register(plugin, { compatibleWith: '^0.3.0' });
      }).toThrow(/Plugin name must contain only lowercase/);
    });

    it('should throw error for duplicate plugin', () => {
      const plugin: Plugin = {
        name: 'test-plugin',
        version: '1.0.0'
      };

      registry.register(plugin, { compatibleWith: '^0.3.0' });

      expect(() => {
        registry.register(plugin, { compatibleWith: '^0.3.0' });
      }).toThrow(/already registered/);
    });

    it('should throw error for incompatible version', () => {
      const plugin: Plugin = {
        name: 'test-plugin',
        version: '1.0.0'
      };

      expect(() => {
        registry.register(plugin, { compatibleWith: '^1.0.0' });
      }).toThrow(/requires MCG/);
    });

    it('should register plugin with nodes', () => {
      const plugin: Plugin = {
        name: 'node-plugin',
        version: '1.0.0',
        nodes: {
          llm: async (node, ctx) => ctx,
          embedding: async (node, ctx) => ctx
        }
      };

      registry.register(plugin, { compatibleWith: '^0.3.0' });

      const metadata = registry.getMetadata('node-plugin');
      expect(metadata?.provides.nodes).toEqual(['llm', 'embedding']);
    });

    it('should register plugin with services', () => {
      const plugin: Plugin = {
        name: 'service-plugin',
        version: '1.0.0',
        services: {
          secrets: { resolve: () => 'secret' },
          store: { save: () => Promise.resolve() }
        }
      };

      registry.register(plugin, { compatibleWith: '^0.3.0' });

      const metadata = registry.getMetadata('service-plugin');
      expect(metadata?.provides.services).toEqual(['secrets', 'store']);
    });
  });

  describe('Plugin Retrieval', () => {
    beforeEach(() => {
      const plugin: Plugin = {
        name: 'test-plugin',
        version: '1.0.0',
        description: 'Test plugin',
        services: { test: {} }
      };

      registry.register(plugin, {
        compatibleWith: '^0.3.0',
        author: 'Test Author',
        keywords: ['test', 'example']
      });
    });

    it('should get plugin by name', () => {
      const plugin = registry.get('test-plugin');
      expect(plugin).toBeDefined();
      expect(plugin?.name).toBe('test-plugin');
    });

    it('should return undefined for non-existent plugin', () => {
      const plugin = registry.get('non-existent');
      expect(plugin).toBeUndefined();
    });

    it('should get plugin metadata', () => {
      const metadata = registry.getMetadata('test-plugin');
      expect(metadata).toBeDefined();
      expect(metadata?.name).toBe('test-plugin');
      expect(metadata?.version).toBe('1.0.0');
      expect(metadata?.author).toBe('Test Author');
    });

    it('should check if plugin exists', () => {
      expect(registry.has('test-plugin')).toBe(true);
      expect(registry.has('non-existent')).toBe(false);
    });

    it('should list all plugins', () => {
      const list = registry.list();
      expect(list).toHaveLength(1);
      expect(list[0].name).toBe('test-plugin');
    });

    it('should list all plugin names', () => {
      const names = registry.listNames();
      expect(names).toEqual(['test-plugin']);
    });

    it('should get all plugins', () => {
      const plugins = registry.getAll();
      expect(plugins).toHaveLength(1);
      expect(plugins[0].name).toBe('test-plugin');
    });

    it('should get plugin count', () => {
      expect(registry.count()).toBe(1);
    });
  });

  describe('Plugin Unregistration', () => {
    it('should unregister a plugin', () => {
      const plugin: Plugin = {
        name: 'test-plugin',
        version: '1.0.0'
      };

      registry.register(plugin, { compatibleWith: '^0.3.0' });
      expect(registry.has('test-plugin')).toBe(true);

      const result = registry.unregister('test-plugin');
      expect(result).toBe(true);
      expect(registry.has('test-plugin')).toBe(false);
    });

    it('should return false when unregistering non-existent plugin', () => {
      const result = registry.unregister('non-existent');
      expect(result).toBe(false);
    });

    it('should clear all plugins', () => {
      const plugin1: Plugin = { name: 'plugin-1', version: '1.0.0' };
      const plugin2: Plugin = { name: 'plugin-2', version: '1.0.0' };

      registry.register(plugin1, { compatibleWith: '^0.3.0' });
      registry.register(plugin2, { compatibleWith: '^0.3.0' });

      expect(registry.count()).toBe(2);

      registry.clear();
      expect(registry.count()).toBe(0);
    });
  });

  describe('Plugin Validation', () => {
    it('should validate plugin with all required fields', () => {
      const plugin: Plugin = {
        name: 'valid-plugin',
        version: '1.0.0',
        services: { test: {} }
      };

      const result = registry.validate(plugin);
      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should fail validation for missing name', () => {
      const plugin = {
        version: '1.0.0'
      } as Plugin;

      const result = registry.validate(plugin);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('Plugin name is required and must be a string');
    });

    it('should fail validation for invalid name format', () => {
      const plugin: Plugin = {
        name: 'Invalid_Name',
        version: '1.0.0'
      };

      const result = registry.validate(plugin);
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('lowercase'))).toBe(true);
    });

    it('should warn for non-semver version', () => {
      const plugin: Plugin = {
        name: 'test-plugin',
        version: 'latest'
      };

      const result = registry.validate(plugin);
      expect(result.warnings.some(w => w.includes('semantic versioning'))).toBe(true);
    });

    it('should fail validation for invalid services type', () => {
      const plugin: Plugin = {
        name: 'test-plugin',
        version: '1.0.0',
        services: [] as any
      };

      const result = registry.validate(plugin);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('Plugin services must be an object');
    });

    it('should fail validation for invalid node handler', () => {
      const plugin: Plugin = {
        name: 'test-plugin',
        version: '1.0.0',
        nodes: {
          llm: 'not-a-function' as any
        }
      };

      const result = registry.validate(plugin);
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('must be a function'))).toBe(true);
    });

    it('should warn for plugin with no contributions', () => {
      const plugin: Plugin = {
        name: 'empty-plugin',
        version: '1.0.0'
      };

      const result = registry.validate(plugin);
      expect(result.warnings.some(w => w.includes('provides no'))).toBe(true);
    });

    it('should fail validation for invalid lifecycle hook', () => {
      const plugin: Plugin = {
        name: 'test-plugin',
        version: '1.0.0',
        onInit: 'not-a-function' as any
      };

      const result = registry.validate(plugin);
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('onInit'))).toBe(true);
    });
  });

  describe('Plugin Search', () => {
    beforeEach(() => {
      const plugins: Array<{ plugin: Plugin; metadata: Partial<PluginMetadata> }> = [
        {
          plugin: {
            name: 'llm-plugin',
            version: '1.0.0',
            nodes: { llm: async (n, c) => c }
          },
          metadata: {
            compatibleWith: '^0.3.0',
            description: 'LLM integration plugin',
            keywords: ['llm', 'ai', 'openai']
          }
        },
        {
          plugin: {
            name: 'vector-plugin',
            version: '1.0.0',
            services: { vectors: {} }
          },
          metadata: {
            compatibleWith: '^0.3.0',
            description: 'Vector database plugin',
            keywords: ['vectors', 'embeddings', 'search']
          }
        },
        {
          plugin: {
            name: 'secrets-plugin',
            version: '1.0.0',
            services: { secrets: {} }
          },
          metadata: {
            compatibleWith: '^0.3.0',
            description: 'Secrets management',
            keywords: ['secrets', 'vault']
          }
        }
      ];

      for (const { plugin, metadata } of plugins) {
        registry.register(plugin, metadata);
      }
    });

    it('should find plugins by keyword', () => {
      const results = registry.findByKeyword('llm');
      expect(results).toHaveLength(1);
      expect(results[0].name).toBe('llm-plugin');
    });

    it('should find plugins by keyword in description', () => {
      const results = registry.findByKeyword('vector');
      expect(results).toHaveLength(1);
      expect(results[0].name).toBe('vector-plugin');
    });

    it('should find plugins by keyword in name', () => {
      const results = registry.findByKeyword('secrets');
      expect(results).toHaveLength(1);
      expect(results[0].name).toBe('secrets-plugin');
    });

    it('should return empty array for non-matching keyword', () => {
      const results = registry.findByKeyword('nonexistent');
      expect(results).toHaveLength(0);
    });

    it('should find plugins by service', () => {
      const results = registry.findByService('secrets');
      expect(results).toHaveLength(1);
      expect(results[0].name).toBe('secrets-plugin');
    });

    it('should find plugins by node type', () => {
      const results = registry.findByNodeType('llm');
      expect(results).toHaveLength(1);
      expect(results[0].name).toBe('llm-plugin');
    });

    it('should return empty array for non-existent service', () => {
      const results = registry.findByService('nonexistent');
      expect(results).toHaveLength(0);
    });

    it('should return empty array for non-existent node type', () => {
      const results = registry.findByNodeType('nonexistent');
      expect(results).toHaveLength(0);
    });
  });

  describe('Metadata Extraction', () => {
    it('should extract metadata from plugin with nodes and services', () => {
      const plugin: Plugin = {
        name: 'full-plugin',
        version: '2.0.0',
        description: 'Full featured plugin',
        nodes: {
          llm: async (n, c) => c,
          embedding: async (n, c) => c
        },
        services: {
          secrets: {},
          store: {}
        }
      };

      registry.register(plugin, {
        compatibleWith: '^0.3.0',
        author: 'Test Author',
        repository: 'https://github.com/test/plugin',
        license: 'MIT',
        keywords: ['test']
      });

      const metadata = registry.getMetadata('full-plugin');
      expect(metadata).toBeDefined();
      expect(metadata?.provides.nodes).toEqual(['llm', 'embedding']);
      expect(metadata?.provides.services).toEqual(['secrets', 'store']);
      expect(metadata?.author).toBe('Test Author');
      expect(metadata?.repository).toBe('https://github.com/test/plugin');
      expect(metadata?.license).toBe('MIT');
    });

    it('should use default version if not provided', () => {
      const plugin: Plugin = {
        name: 'no-version-plugin'
      };

      registry.register(plugin, { compatibleWith: '^0.3.0' });

      const metadata = registry.getMetadata('no-version-plugin');
      expect(metadata?.version).toBe('0.0.0');
    });

    it('should use default compatibleWith if not provided', () => {
      const plugin: Plugin = {
        name: 'test-plugin',
        version: '1.0.0'
      };

      registry.register(plugin);

      const metadata = registry.getMetadata('test-plugin');
      expect(metadata?.compatibleWith).toBe('^0.3.0');
    });
  });

  describe('Version Compatibility', () => {
    it('should accept compatible versions', () => {
      const plugin: Plugin = {
        name: 'test-plugin',
        version: '1.0.0'
      };

      expect(() => {
        registry.register(plugin, { compatibleWith: '^0.3.0' });
      }).not.toThrow();
    });

    it('should reject incompatible versions', () => {
      const plugin: Plugin = {
        name: 'test-plugin',
        version: '1.0.0'
      };

      expect(() => {
        registry.register(plugin, { compatibleWith: '^1.0.0' });
      }).toThrow(/requires MCG/);
    });

    it('should accept exact version match', () => {
      const plugin: Plugin = {
        name: 'test-plugin',
        version: '1.0.0'
      };

      expect(() => {
        registry.register(plugin, { compatibleWith: '0.3.0' });
      }).not.toThrow();
    });

    it('should accept range versions', () => {
      const plugin: Plugin = {
        name: 'test-plugin',
        version: '1.0.0'
      };

      expect(() => {
        registry.register(plugin, { compatibleWith: '>=0.2.0' });
      }).not.toThrow();
    });
  });

  describe('Multiple Plugins', () => {
    it('should handle multiple plugins', () => {
      const plugins: Plugin[] = [
        { name: 'plugin-1', version: '1.0.0' },
        { name: 'plugin-2', version: '2.0.0' },
        { name: 'plugin-3', version: '3.0.0' }
      ];

      for (const plugin of plugins) {
        registry.register(plugin, { compatibleWith: '^0.3.0' });
      }

      expect(registry.count()).toBe(3);
      expect(registry.listNames()).toEqual(['plugin-1', 'plugin-2', 'plugin-3']);
    });

    it('should maintain separate metadata for each plugin', () => {
      const plugin1: Plugin = {
        name: 'plugin-1',
        version: '1.0.0',
        services: { service1: {} }
      };

      const plugin2: Plugin = {
        name: 'plugin-2',
        version: '2.0.0',
        nodes: { node1: async (n, c) => c }
      };

      registry.register(plugin1, { compatibleWith: '^0.3.0', author: 'Author 1' });
      registry.register(plugin2, { compatibleWith: '^0.3.0', author: 'Author 2' });

      const meta1 = registry.getMetadata('plugin-1');
      const meta2 = registry.getMetadata('plugin-2');

      expect(meta1?.author).toBe('Author 1');
      expect(meta2?.author).toBe('Author 2');
      expect(meta1?.provides.services).toEqual(['service1']);
      expect(meta2?.provides.nodes).toEqual(['node1']);
    });
  });
});
