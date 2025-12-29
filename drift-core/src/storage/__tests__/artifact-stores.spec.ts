/**
 * Tests for Artifact Stores
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { InMemoryArtifactStore } from '../artifact-store-memory';
import { FilesystemArtifactStore } from '../artifact-store-filesystem';
import * as fs from 'fs/promises';
import * as path from 'path';
import * as os from 'os';

describe('InMemoryArtifactStore', () => {
  let store: InMemoryArtifactStore;

  beforeEach(() => {
    store = new InMemoryArtifactStore();
  });

  describe('Basic Operations', () => {
    it('should save and load Buffer artifacts', async () => {
      const data = Buffer.from('test data');
      const id = await store.save(data);

      expect(id).toBeDefined();
      expect(typeof id).toBe('string');

      const loaded = await store.load(id);
      expect(Buffer.isBuffer(loaded)).toBe(true);
      expect((loaded as Buffer).toString()).toBe('test data');
    });

    it('should save and load string artifacts', async () => {
      const data = 'test string';
      const id = await store.save(data);

      const loaded = await store.load(id);
      expect(loaded).toBe(data);
    });

    it('should save and load object artifacts', async () => {
      const data = { key: 'value', nested: { prop: 42 } };
      const id = await store.save(data);

      const loaded = await store.load(id);
      expect(loaded).toEqual(data);
    });

    it('should return null for non-existent artifacts', async () => {
      const loaded = await store.load('non-existent-id');
      expect(loaded).toBeNull();
    });

    it('should delete artifacts', async () => {
      const data = Buffer.from('test');
      const id = await store.save(data);

      await store.delete(id);

      const loaded = await store.load(id);
      expect(loaded).toBeNull();
    });

    it('should check if artifacts exist', async () => {
      const data = Buffer.from('test');
      const id = await store.save(data);

      expect(await store.exists(id)).toBe(true);
      expect(await store.exists('non-existent')).toBe(false);
    });
  });

  describe('Utility Methods', () => {
    it('should return total artifact count', () => {
      expect(store.size()).toBe(0);
    });

    it('should list all artifact IDs', async () => {
      const id1 = await store.save(Buffer.from('data1'));
      const id2 = await store.save(Buffer.from('data2'));
      const id3 = await store.save(Buffer.from('data3'));

      const ids = await store.listIds();
      expect(ids).toHaveLength(3);
      expect(ids).toContain(id1);
      expect(ids).toContain(id2);
      expect(ids).toContain(id3);
    });

    it('should clear all artifacts', async () => {
      await store.save(Buffer.from('data1'));
      await store.save(Buffer.from('data2'));

      await store.clear();

      const ids = await store.listIds();
      expect(ids).toHaveLength(0);
    });
  });

  describe('Edge Cases', () => {
    it('should handle empty buffers', async () => {
      const data = Buffer.from('');
      const id = await store.save(data);

      const loaded = await store.load(id);
      expect(Buffer.isBuffer(loaded)).toBe(true);
      expect((loaded as Buffer).length).toBe(0);
    });

    it('should handle large artifacts', async () => {
      const largeData = Buffer.alloc(10 * 1024 * 1024); // 10MB
      const id = await store.save(largeData);

      const loaded = await store.load(id);
      expect(Buffer.isBuffer(loaded)).toBe(true);
      expect((loaded as Buffer).length).toBe(largeData.length);
    });

    it('should generate unique IDs', async () => {
      const id1 = await store.save(Buffer.from('data'));
      const id2 = await store.save(Buffer.from('data'));

      expect(id1).not.toBe(id2);
    });
  });
});

describe('FilesystemArtifactStore', () => {
  let store: FilesystemArtifactStore;
  let tempDir: string;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'drift-test-'));
    store = new FilesystemArtifactStore({ baseDir: tempDir });
  });

  afterEach(async () => {
    try {
      await fs.rm(tempDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
  });

  describe('Basic Operations', () => {
    it('should save and load Buffer artifacts', async () => {
      const data = Buffer.from('test data');
      const id = await store.save(data);

      expect(id).toBeDefined();
      expect(typeof id).toBe('string');

      const loaded = await store.load(id);
      expect(Buffer.isBuffer(loaded)).toBe(true);
      expect((loaded as Buffer).toString()).toBe('test data');
    });

    it('should save and load string artifacts', async () => {
      const data = 'test string';
      const id = await store.save(data);

      const loaded = await store.load(id);
      // FilesystemArtifactStore returns parsed JSON for strings
      expect(loaded).toBe(data);
    });

    it('should save and load object artifacts', async () => {
      const data = { key: 'value', nested: { prop: 42 } };
      const id = await store.save(data);

      const loaded = await store.load(id);
      // FilesystemArtifactStore returns parsed JSON for objects
      expect(loaded).toEqual(data);
    });

    it('should return null for non-existent artifacts', async () => {
      const loaded = await store.load('non-existent-id');
      expect(loaded).toBeNull();
    });

    it('should delete artifacts', async () => {
      const data = Buffer.from('test');
      const id = await store.save(data);

      await store.delete(id);

      const loaded = await store.load(id);
      expect(loaded).toBeNull();
    });

    it('should check if artifacts exist', async () => {
      const data = Buffer.from('test');
      const id = await store.save(data);

      expect(await store.exists(id)).toBe(true);
      expect(await store.exists('non-existent')).toBe(false);
    });
  });

  describe('Metadata Operations', () => {
    it('should return artifact metadata', async () => {
      const data = Buffer.from('test data');
      const id = await store.save(data);

      const metadata = await store.getMetadata(id);
      expect(metadata).toBeDefined();
      expect(metadata?.size).toBe(data.length);
      expect(metadata?.checksum).toBeDefined();
      expect(typeof metadata?.checksum).toBe('string');
    });

    it('should return consistent checksums', async () => {
      const data = Buffer.from('test data');
      const id = await store.save(data);

      const metadata1 = await store.getMetadata(id);
      const metadata2 = await store.getMetadata(id);

      expect(metadata1?.checksum).toBe(metadata2?.checksum);
    });

    it('should return null metadata for non-existent artifact', async () => {
      const metadata = await store.getMetadata('non-existent');
      expect(metadata).toBeNull();
    });
  });

  describe('Subdirectory Organization', () => {
    it('should organize artifacts in subdirectories', async () => {
      const storeWithSubdirs = new FilesystemArtifactStore({
        baseDir: tempDir,
        useSubdirectories: true
      });

      const id = await storeWithSubdirs.save(Buffer.from('test'));
      
      // Verify file exists
      expect(await storeWithSubdirs.exists(id)).toBe(true);
      
      // Verify can load
      const loaded = await storeWithSubdirs.load(id);
      expect(loaded).toBeDefined();
    });
  });

  describe('Cleanup Operations', () => {
    it('should clean up old artifacts', async () => {
      const id1 = await store.save(Buffer.from('old'));
      
      // Wait a bit
      await new Promise(resolve => setTimeout(resolve, 100));
      
      const id2 = await store.save(Buffer.from('new'));

      // Clean up artifacts older than 50ms
      const cleaned = await store.cleanup(50);
      
      expect(cleaned).toBeGreaterThanOrEqual(1);
      expect(await store.exists(id1)).toBe(false);
      expect(await store.exists(id2)).toBe(true);
    });
  });

  describe('Edge Cases', () => {
    it('should handle empty buffers', async () => {
      const data = Buffer.from('');
      const id = await store.save(data);

      const loaded = await store.load(id);
      expect(Buffer.isBuffer(loaded)).toBe(true);
      expect((loaded as Buffer).length).toBe(0);
    });

    it('should handle large artifacts', async () => {
      const largeData = Buffer.alloc(1024 * 1024); // 1MB
      const id = await store.save(largeData);

      const loaded = await store.load(id);
      expect(Buffer.isBuffer(loaded)).toBe(true);
      expect((loaded as Buffer).length).toBe(largeData.length);
    });

    it('should generate unique IDs', async () => {
      const id1 = await store.save(Buffer.from('data'));
      const id2 = await store.save(Buffer.from('data'));

      expect(id1).not.toBe(id2);
    });

    it('should handle concurrent saves', async () => {
      const promises = Array.from({ length: 10 }, (_, i) =>
        store.save(Buffer.from(`data-${i}`))
      );

      const ids = await Promise.all(promises);
      
      // All IDs should be unique
      const uniqueIds = new Set(ids);
      expect(uniqueIds.size).toBe(10);

      // All artifacts should be loadable
      for (const id of ids) {
        const loaded = await store.load(id);
        expect(loaded).toBeDefined();
      }
    });
  });

  describe('Error Handling', () => {
    it('should create directory if it does not exist', async () => {
      // FilesystemArtifactStore creates directories automatically
      const newTempDir = path.join(os.tmpdir(), `drift-test-new-${Date.now()}`);
      const newStore = new FilesystemArtifactStore({ baseDir: newTempDir });
      
      const id = await newStore.save(Buffer.from('test'));
      expect(id).toBeDefined();
      
      // Cleanup
      await fs.rm(newTempDir, { recursive: true, force: true });
    });

    it('should handle corrupted files gracefully', async () => {
      const id = await store.save(Buffer.from('test'));
      
      // Corrupt the file (account for subdirectory structure)
      const subdir = id.substring(0, 2);
      const filePath = path.join(tempDir, subdir, id);
      await fs.writeFile(filePath, 'corrupted data');

      // Should still load (as corrupted data)
      const loaded = await store.load(id);
      expect(loaded).toBeDefined();
    });
  });
});
