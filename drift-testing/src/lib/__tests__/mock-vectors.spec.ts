/**
 * Tests for Mock Vectors Service
 */

import { describe, it, expect } from 'vitest';
import { mockVectors } from '../mock-vectors';

describe('Mock Vectors Service', () => {
  describe('Basic Functionality', () => {
    it('should query vectors and return results', async () => {
      const mock = mockVectors()
        .queryReturns([0.1, 0.2, 0.3], [
          { id: 'doc-1', document: 'Test document', score: 0.95 },
          { id: 'doc-2', document: 'Another document', score: 0.87 }
        ]);

      const service = mock.build();
      const results = await service.query([0.1, 0.2, 0.3]);

      expect(results).toHaveLength(2);
      expect(results[0].id).toBe('doc-1');
      expect(results[0].score).toBe(0.95);
      expect(results[1].id).toBe('doc-2');
    });

    it('should return empty array when no results configured', async () => {
      const mock = mockVectors();
      const service = mock.build();

      const results = await service.query([0.1, 0.2, 0.3]);
      expect(results).toEqual([]);
    });

    it('should query with options', async () => {
      const mock = mockVectors()
        .queryReturns([0.1, 0.2], [
          { id: 'doc-1', document: 'Test', score: 0.9 }
        ], { topK: 5, threshold: 0.8 });

      const service = mock.build();
      const results = await service.query([0.1, 0.2], { topK: 5, threshold: 0.8 });

      expect(results).toHaveLength(1);
    });

    it('should insert vectors', async () => {
      const mock = mockVectors();
      const service = mock.build();

      const result = await service.insert('doc-1', [0.1, 0.2, 0.3], 'Test document');

      expect(result.id).toBe('doc-1');
      expect(result.success).toBe(true);
    });

    it('should insert vectors with metadata', async () => {
      const mock = mockVectors();
      const service = mock.build();

      const result = await service.insert(
        'doc-1',
        [0.1, 0.2, 0.3],
        'Test document',
        { source: 'test', page: 1 }
      );

      expect(result.success).toBe(true);
    });

    it('should delete vectors', async () => {
      const mock = mockVectors();
      const service = mock.build();

      // Insert first
      await service.insert('doc-1', [0.1, 0.2], 'Test');

      // Delete
      const deleted = await service.delete('doc-1');
      expect(deleted).toBe(true);
    });

    it('should return false when deleting non-existent vector', async () => {
      const mock = mockVectors();
      const service = mock.build();

      const deleted = await service.delete('nonexistent');
      expect(deleted).toBe(false);
    });

    it('should update vectors', async () => {
      const mock = mockVectors();
      const service = mock.build();

      // Insert first
      await service.insert('doc-1', [0.1, 0.2], 'Original');

      // Update
      const updated = await service.update('doc-1', [0.3, 0.4], 'Updated');
      expect(updated).toBe(true);
    });

    it('should return false when updating non-existent vector', async () => {
      const mock = mockVectors();
      const service = mock.build();

      const updated = await service.update('nonexistent', [0.1, 0.2], 'Test');
      expect(updated).toBe(false);
    });
  });

  describe('Fluent API', () => {
    it('should configure query results', async () => {
      const mock = mockVectors()
        .queryReturns([0.1, 0.2], [
          { id: '1', document: 'Result 1', score: 0.9 }
        ]);

      const service = mock.build();
      const results = await service.query([0.1, 0.2]);

      expect(results).toHaveLength(1);
      expect(results[0].document).toBe('Result 1');
    });

    it('should configure insert results', async () => {
      const mock = mockVectors()
        .insertReturns('doc-1', true);

      const service = mock.build();
      const result = await service.insert('doc-1', [0.1, 0.2], 'Test');

      expect(result.success).toBe(true);
    });

    it('should configure delete results', async () => {
      const mock = mockVectors()
        .deleteReturns('doc-1', true);

      const service = mock.build();
      const result = await service.delete('doc-1');

      expect(result).toBe(true);
    });

    it('should configure update results', async () => {
      const mock = mockVectors()
        .updateReturns('doc-1', true);

      const service = mock.build();
      const result = await service.update('doc-1', [0.1, 0.2], 'Updated');

      expect(result).toBe(true);
    });
  });

  describe('Error Simulation', () => {
    it('should throw configured error on query', async () => {
      const mock = mockVectors()
        .queryThrows(new Error('Vector search failed'));

      const service = mock.build();

      await expect(service.query([0.1, 0.2])).rejects.toThrow('Vector search failed');
    });

    it('should throw string error on query', async () => {
      const mock = mockVectors()
        .queryThrows('Database unavailable');

      const service = mock.build();

      await expect(service.query([0.1, 0.2])).rejects.toThrow('Database unavailable');
    });

    it('should throw error on insert', async () => {
      const mock = mockVectors()
        .insertThrows(new Error('Insert failed'));

      const service = mock.build();

      await expect(service.insert('doc-1', [0.1, 0.2], 'Test')).rejects.toThrow('Insert failed');
    });

    it('should throw error on delete', async () => {
      const mock = mockVectors()
        .deleteThrows(new Error('Delete failed'));

      const service = mock.build();

      await expect(service.delete('doc-1')).rejects.toThrow('Delete failed');
    });

    it('should throw error on update', async () => {
      const mock = mockVectors()
        .updateThrows(new Error('Update failed'));

      const service = mock.build();

      await expect(service.update('doc-1', [0.1, 0.2], 'Test')).rejects.toThrow('Update failed');
    });
  });

  describe('Delay Simulation', () => {
    it('should delay operations', async () => {
      const mock = mockVectors()
        .queryReturns([0.1, 0.2], [])
        .withDelay(100);

      const service = mock.build();
      
      const start = Date.now();
      await service.query([0.1, 0.2]);
      const duration = Date.now() - start;

      expect(duration).toBeGreaterThanOrEqual(90);
    });
  });

  describe('Call Tracking', () => {
    it('should track query calls', async () => {
      const mock = mockVectors()
        .queryReturns([0.1, 0.2], []);

      const service = mock.build();

      await service.query([0.1, 0.2]);
      await service.query([0.1, 0.2]);

      expect(mock.getQueryCallCount()).toBe(2);
    });

    it('should track insert calls', async () => {
      const mock = mockVectors();
      const service = mock.build();

      await service.insert('doc-1', [0.1, 0.2], 'Test 1');
      await service.insert('doc-2', [0.3, 0.4], 'Test 2');

      expect(mock.getInsertCallCount()).toBe(2);
    });

    it('should track delete calls', async () => {
      const mock = mockVectors();
      const service = mock.build();

      await service.delete('doc-1');

      expect(mock.getDeleteCallCount()).toBe(1);
    });

    it('should track update calls', async () => {
      const mock = mockVectors();
      const service = mock.build();

      await service.update('doc-1', [0.1, 0.2], 'Updated');

      expect(mock.getUpdateCallCount()).toBe(1);
    });

    it('should check if query was called with specific embedding', async () => {
      const mock = mockVectors()
        .queryReturns([0.1, 0.2, 0.3], []);

      const service = mock.build();

      await service.query([0.1, 0.2, 0.3]);

      expect(mock.wasQueryCalledWith([0.1, 0.2, 0.3])).toBe(true);
      expect(mock.wasQueryCalledWith([0.4, 0.5, 0.6])).toBe(false);
    });

    it('should check if insert was called with specific id', async () => {
      const mock = mockVectors();
      const service = mock.build();

      await service.insert('doc-1', [0.1, 0.2], 'Test');

      expect(mock.wasInsertCalledWith('doc-1')).toBe(true);
      expect(mock.wasInsertCalledWith('doc-2')).toBe(false);
    });

    it('should check if delete was called with specific id', async () => {
      const mock = mockVectors();
      const service = mock.build();

      await service.delete('doc-1');

      expect(mock.wasDeleteCalledWith('doc-1')).toBe(true);
      expect(mock.wasDeleteCalledWith('doc-2')).toBe(false);
    });

    it('should get all calls', async () => {
      const mock = mockVectors()
        .queryReturns([0.1, 0.2], []);

      const service = mock.build();

      await service.query([0.1, 0.2]);
      await service.insert('doc-1', [0.1, 0.2], 'Test');
      await service.delete('doc-1');

      const calls = mock.getCalls();
      expect(calls).toHaveLength(3);
      expect(calls[0].method).toBe('query');
      expect(calls[1].method).toBe('insert');
      expect(calls[2].method).toBe('delete');
    });
  });

  describe('Reset Functionality', () => {
    it('should reset call history', async () => {
      const mock = mockVectors()
        .queryReturns([0.1, 0.2], []);

      const service = mock.build();

      await service.query([0.1, 0.2]);
      expect(mock.getQueryCallCount()).toBe(1);

      mock.reset();
      expect(mock.getQueryCallCount()).toBe(0);
    });
  });

  describe('Integration Scenarios', () => {
    it('should support RAG workflow', async () => {
      const mock = mockVectors()
        .queryReturns([0.1, 0.2, 0.3], [
          {
            id: 'doc-1',
            document: 'TypeScript is a typed superset of JavaScript',
            score: 0.95,
            metadata: { source: 'docs', section: 'intro' }
          },
          {
            id: 'doc-2',
            document: 'TypeScript adds static types to JavaScript',
            score: 0.87,
            metadata: { source: 'tutorial', section: 'basics' }
          }
        ], { topK: 5, threshold: 0.8 });

      const service = mock.build();

      // Query for relevant documents
      const results = await service.query([0.1, 0.2, 0.3], { topK: 5, threshold: 0.8 });

      expect(results).toHaveLength(2);
      expect(results[0].score).toBeGreaterThan(results[1].score);
      expect(results[0].metadata).toHaveProperty('source', 'docs');
      expect(mock.getQueryCallCount()).toBe(1);
    });

    it('should support document indexing workflow', async () => {
      const mock = mockVectors();
      const service = mock.build();

      // Insert multiple documents
      await service.insert('doc-1', [0.1, 0.2, 0.3], 'Document 1', { page: 1 });
      await service.insert('doc-2', [0.4, 0.5, 0.6], 'Document 2', { page: 2 });
      await service.insert('doc-3', [0.7, 0.8, 0.9], 'Document 3', { page: 3 });

      expect(mock.getInsertCallCount()).toBe(3);

      // Update a document
      await service.update('doc-2', [0.45, 0.55, 0.65], 'Updated Document 2');
      expect(mock.getUpdateCallCount()).toBe(1);

      // Delete a document
      await service.delete('doc-1');
      expect(mock.getDeleteCallCount()).toBe(1);
    });

    it('should support semantic search with filtering', async () => {
      const mock = mockVectors()
        .queryReturns(
          [0.1, 0.2, 0.3],
          [
            {
              id: 'doc-1',
              document: 'TypeScript documentation',
              score: 0.92,
              metadata: { category: 'programming', language: 'typescript' }
            }
          ],
          { topK: 10, threshold: 0.7, filter: { category: 'programming' } }
        );

      const service = mock.build();

      const results = await service.query(
        [0.1, 0.2, 0.3],
        { topK: 10, threshold: 0.7, filter: { category: 'programming' } }
      );

      expect(results).toHaveLength(1);
      expect(results[0].metadata?.['category']).toBe('programming');
    });

    it('should handle empty search results', async () => {
      const mock = mockVectors()
        .queryReturns([0.1, 0.2, 0.3], []);

      const service = mock.build();

      const results = await service.query([0.1, 0.2, 0.3]);

      expect(results).toEqual([]);
      expect(mock.getQueryCallCount()).toBe(1);
    });
  });
});
