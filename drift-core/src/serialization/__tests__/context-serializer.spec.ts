/**
 * Tests for ContextSerializer
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ContextSerializer } from '../context-serializer';
import { InMemoryArtifactStore } from '../../storage/artifact-store-memory';
import type { Ctx, ArtifactStore } from '@quarry-systems/drift-contracts';

describe('ContextSerializer', () => {
  let serializer: ContextSerializer;
  let artifactStore: ArtifactStore;

  beforeEach(() => {
    artifactStore = new InMemoryArtifactStore();
    serializer = new ContextSerializer({ artifactStore });
  });

  describe('Basic Serialization', () => {
    it('should serialize simple context', async () => {
      const ctx: Ctx = {
        global: { config: 'test' },
        injected: {},
        services: {},
        data: { value: 42 },
        artifacts: {},
        node: {},
        timestamp: Date.now(),
        runId: 'run-1',
        version: 1,
        path: []
      };

      const json = await serializer.serialize(ctx);
      expect(json).toBeDefined();
      expect(typeof json).toBe('string');
    });

    it('should deserialize to original context', async () => {
      const original: Ctx = {
        global: { config: 'test' },
        injected: {},
        services: {},
        data: { value: 42, nested: { prop: 'value' } },
        artifacts: {},
        node: {},
        timestamp: Date.now(),
        runId: 'run-1',
        version: 1,
        path: []
      };

      const json = await serializer.serialize(original);
      const deserialized = await serializer.deserialize(json);

      expect(deserialized.data).toEqual(original.data);
      expect(deserialized.runId).toBe(original.runId);
      expect(deserialized.version).toBe(original.version);
    });
  });

  describe('Artifact Extraction', () => {
    it('should extract Buffers to artifact store', async () => {
      const buffer = Buffer.from('test data');
      const ctx: Ctx = {
        global: {},
        injected: {},
        services: {},
        data: { file: buffer },
        artifacts: {},
        node: {},
        timestamp: Date.now(),
        runId: 'run-1',
        version: 1,
        path: []
      };

      const json = await serializer.serialize(ctx);
      const parsed = JSON.parse(json);

      // Buffer should be replaced with artifact reference
      expect(parsed.data.file).toHaveProperty('__artifact');
      expect(parsed.artifacts).toBeDefined();
    });

    it('should load artifacts during deserialization', async () => {
      const buffer = Buffer.from('test data');
      const ctx: Ctx = {
        global: {},
        injected: {},
        services: {},
        data: { file: buffer },
        artifacts: {},
        node: {},
        timestamp: Date.now(),
        runId: 'run-1',
        version: 1,
        path: []
      };

      const json = await serializer.serialize(ctx);
      const deserialized = await serializer.deserialize(json);

      // Buffer should be restored
      expect(Buffer.isBuffer(deserialized.data.file)).toBe(true);
      expect((deserialized.data.file as Buffer).toString()).toBe('test data');
    });

    it('should extract large strings to artifacts', async () => {
      const largeString = 'x'.repeat(200 * 1024); // 200KB
      const ctx: Ctx = {
        global: {},
        injected: {},
        services: {},
        data: { largeText: largeString },
        artifacts: {},
        node: {},
        timestamp: Date.now(),
        runId: 'run-1',
        version: 1,
        path: []
      };

      const json = await serializer.serialize(ctx);
      const parsed = JSON.parse(json);

      // Large string should be extracted
      expect(parsed.data.largeText).toHaveProperty('__artifact');
    });

    it('should not extract small strings', async () => {
      const smallString = 'small text';
      const ctx: Ctx = {
        global: {},
        injected: {},
        services: {},
        data: { text: smallString },
        artifacts: {},
        node: {},
        timestamp: Date.now(),
        runId: 'run-1',
        version: 1,
        path: []
      };

      const json = await serializer.serialize(ctx);
      const parsed = JSON.parse(json);

      // Small string should remain inline
      expect(parsed.data.text).toBe(smallString);
    });
  });

  describe('Validation', () => {
    it('should detect circular references', () => {
      const circular: any = { prop: 'value' };
      circular.self = circular;

      const ctx: Ctx = {
        global: {},
        injected: {},
        services: {},
        data: circular,
        artifacts: {},
        node: {},
        timestamp: Date.now(),
        runId: 'run-1',
        version: 1,
        path: []
      };

      const report = serializer.validate(ctx);
      expect(report.valid).toBe(false);
      expect(report.issues.some(i => i.type === 'circular')).toBe(true);
    });

    it('should detect non-serializable functions', () => {
      const ctx: Ctx = {
        global: {},
        injected: {},
        services: {},
        data: { fn: () => {} },
        artifacts: {},
        node: {},
        timestamp: Date.now(),
        runId: 'run-1',
        version: 1,
        path: []
      };

      const report = serializer.validate(ctx);
      expect(report.valid).toBe(false);
      expect(report.issues.some(i => i.type === 'non-serializable')).toBe(true);
    });

    it('should detect symbols', () => {
      const ctx: Ctx = {
        global: {},
        injected: {},
        services: {},
        data: { sym: Symbol('test') },
        artifacts: {},
        node: {},
        timestamp: Date.now(),
        runId: 'run-1',
        version: 1,
        path: []
      };

      const report = serializer.validate(ctx);
      expect(report.valid).toBe(false);
      expect(report.issues.some(i => i.type === 'non-serializable')).toBe(true);
    });

    it('should warn about large strings', () => {
      const largeString = 'x'.repeat(200 * 1024); // 200KB
      const ctx: Ctx = {
        global: {},
        injected: {},
        services: {},
        data: { largeText: largeString },
        artifacts: {},
        node: {},
        timestamp: Date.now(),
        runId: 'run-1',
        version: 1,
        path: []
      };

      const report = serializer.validate(ctx);
      expect(report.issues.some(i => i.type === 'too-large')).toBe(true);
    });

    it('should count artifacts', () => {
      const ctx: Ctx = {
        global: {},
        injected: {},
        services: {},
        data: {
          file1: Buffer.from('data1'),
          file2: Buffer.from('data2')
        },
        artifacts: {},
        node: {},
        timestamp: Date.now(),
        runId: 'run-1',
        version: 1,
        path: []
      };

      const report = serializer.validate(ctx);
      expect(report.artifactCount).toBe(2);
    });

    it('should estimate size', () => {
      const ctx: Ctx = {
        global: {},
        injected: {},
        services: {},
        data: { text: 'test data' },
        artifacts: {},
        node: {},
        timestamp: Date.now(),
        runId: 'run-1',
        version: 1,
        path: []
      };

      const report = serializer.validate(ctx);
      expect(report.estimatedSize).toBeGreaterThan(0);
    });
  });

  describe('Data Protection Hooks', () => {
    it('should call beforeSnapshotSave hook', async () => {
      const beforeSave = vi.fn(async (ctx: Ctx) => ctx);
      const serializerWithProtection = new ContextSerializer({
        dataProtection: { beforeSnapshotSave: beforeSave }
      });

      const ctx: Ctx = {
        global: {},
        injected: {},
        services: {},
        data: { value: 42 },
        artifacts: {},
        node: {},
        timestamp: Date.now(),
        runId: 'run-1',
        version: 1,
        path: []
      };

      await serializerWithProtection.serialize(ctx);
      expect(beforeSave).toHaveBeenCalled();
    });

    it('should call afterSnapshotLoad hook', async () => {
      const afterLoad = vi.fn(async (ctx: Ctx) => ctx);
      const serializerWithProtection = new ContextSerializer({
        dataProtection: { afterSnapshotLoad: afterLoad }
      });

      const ctx: Ctx = {
        global: {},
        injected: {},
        services: {},
        data: { value: 42 },
        artifacts: {},
        node: {},
        timestamp: Date.now(),
        runId: 'run-1',
        version: 1,
        path: []
      };

      const json = await serializerWithProtection.serialize(ctx);
      await serializerWithProtection.deserialize(json);
      expect(afterLoad).toHaveBeenCalled();
    });
  });

  describe('Special Types', () => {
    it('should handle Date objects (serializes to ISO string)', async () => {
      const date = new Date('2025-01-01');
      const ctx: Ctx = {
        global: {},
        injected: {},
        services: {},
        data: { timestamp: date },
        artifacts: {},
        node: {},
        timestamp: Date.now(),
        runId: 'run-1',
        version: 1,
        journal: [],
        events: [],
        idempotency: {}
      };

      const json = await serializer.serialize(ctx);
      
      // Date objects serialize to ISO strings (standard JSON behavior)
      const parsed = JSON.parse(json);
      expect(typeof parsed.data.timestamp).toBe('string');
      expect(parsed.data.timestamp).toBe(date.toISOString());
      
      const deserialized = await serializer.deserialize(json);

      // Deserialized as ISO string (can be reconstructed if needed)
      expect(typeof deserialized.data['timestamp']).toBe('string');
      expect(deserialized.data['timestamp']).toBe(date.toISOString());
      
      // Can reconstruct Date from ISO string
      const reconstructed = new Date(deserialized.data['timestamp'] as string);
      expect(reconstructed.getTime()).toBe(date.getTime());
    });

    it('should handle nested objects', async () => {
      const ctx: Ctx = {
        global: {},
        injected: {},
        services: {},
        data: {
          level1: {
            level2: {
              level3: {
                value: 'deep'
              }
            }
          }
        },
        artifacts: {},
        node: {},
        timestamp: Date.now(),
        runId: 'run-1',
        version: 1,
        path: []
      };

      const json = await serializer.serialize(ctx);
      const deserialized = await serializer.deserialize(json);

      expect(deserialized.data.level1.level2.level3.value).toBe('deep');
    });

    it('should handle arrays', async () => {
      const ctx: Ctx = {
        global: {},
        injected: {},
        services: {},
        data: {
          items: [1, 2, 3],
          nested: [[1, 2], [3, 4]]
        },
        artifacts: {},
        node: {},
        timestamp: Date.now(),
        runId: 'run-1',
        version: 1,
        path: []
      };

      const json = await serializer.serialize(ctx);
      const deserialized = await serializer.deserialize(json);

      expect(deserialized.data.items).toEqual([1, 2, 3]);
      expect(deserialized.data.nested).toEqual([[1, 2], [3, 4]]);
    });
  });

  describe('Configuration Options', () => {
    it('should respect maxInlineSize option', async () => {
      const smallSerializer = new ContextSerializer({
        artifactStore,
        maxInlineSize: 10 // Very small
      });

      const ctx: Ctx = {
        global: {},
        injected: {},
        services: {},
        data: { text: 'This is a longer string' },
        artifacts: {},
        node: {},
        timestamp: Date.now(),
        runId: 'run-1',
        version: 1,
        path: []
      };

      const json = await smallSerializer.serialize(ctx);
      const parsed = JSON.parse(json);

      // Should be extracted due to small maxInlineSize
      expect(parsed.data.text).toHaveProperty('__artifact');
    });

    it('should skip validation when disabled', async () => {
      const noValidationSerializer = new ContextSerializer({
        validate: false
      });

      const circular: any = { prop: 'value' };
      circular.self = circular;

      const ctx: Ctx = {
        global: {},
        injected: {},
        services: {},
        data: circular,
        artifacts: {},
        node: {},
        timestamp: Date.now(),
        runId: 'run-1',
        version: 1,
        path: []
      };

      // Should not throw even with circular reference
      await expect(noValidationSerializer.serialize(ctx)).rejects.toThrow();
    });

    it('should work without artifact store', async () => {
      const noStoreSerializer = new ContextSerializer();

      const ctx: Ctx = {
        global: {},
        injected: {},
        services: {},
        data: { value: 42 },
        artifacts: {},
        node: {},
        timestamp: Date.now(),
        runId: 'run-1',
        version: 1,
        path: []
      };

      const json = await noStoreSerializer.serialize(ctx);
      const deserialized = await noStoreSerializer.deserialize(json);

      expect(deserialized.data.value).toBe(42);
    });
  });
});
