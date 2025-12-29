import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createSQLiteRetrieval } from './index';
import type { RetrievalAdapter } from '@quarry-systems/drift-contracts';

describe('mcg-retrieval-sqlite', () => {
  let retrieval: RetrievalAdapter & { close(): void };
  
  beforeEach(() => {
    retrieval = createSQLiteRetrieval({ filename: ':memory:' });
  });
  
  afterEach(() => {
    retrieval.close();
  });
  
  describe('upsertDocument', () => {
    it('should create a document', async () => {
      const doc = await retrieval.upsertDocument({
        id: 'doc-1',
        sourceType: 'url',
        sourceRef: 'https://example.com/page',
        title: 'Example Page',
        metadata: { author: 'Test' },
      });
      
      expect(doc.id).toBe('doc-1');
      expect(doc.sourceType).toBe('url');
      expect(doc.sourceRef).toBe('https://example.com/page');
      expect(doc.title).toBe('Example Page');
      expect(doc.metadata).toEqual({ author: 'Test' });
      expect(doc.indexedAt).toBeGreaterThan(0);
    });
    
    it('should update existing document', async () => {
      await retrieval.upsertDocument({
        id: 'doc-1',
        sourceType: 'url',
        sourceRef: 'https://example.com/v1',
        metadata: {},
      });
      
      const updated = await retrieval.upsertDocument({
        id: 'doc-1',
        sourceType: 'url',
        sourceRef: 'https://example.com/v2',
        title: 'Updated',
        metadata: { version: 2 },
      });
      
      expect(updated.sourceRef).toBe('https://example.com/v2');
      expect(updated.title).toBe('Updated');
    });
  });
  
  describe('upsertChunks', () => {
    it('should index chunks for a document', async () => {
      await retrieval.upsertDocument({
        id: 'doc-1',
        sourceType: 'file',
        sourceRef: '/docs/readme.md',
        metadata: {},
      });
      
      const count = await retrieval.upsertChunks('doc-1', [
        { sequence: 0, text: 'First paragraph about AI and machine learning.' },
        { sequence: 1, text: 'Second paragraph about neural networks.' },
        { sequence: 2, text: 'Third paragraph about deep learning.' },
      ]);
      
      expect(count).toBe(3);
    });
    
    it('should replace existing chunks', async () => {
      await retrieval.upsertDocument({
        id: 'doc-1',
        sourceType: 'file',
        sourceRef: '/docs/readme.md',
        metadata: {},
      });
      
      await retrieval.upsertChunks('doc-1', [
        { sequence: 0, text: 'Old content' },
      ]);
      
      await retrieval.upsertChunks('doc-1', [
        { sequence: 0, text: 'New content' },
        { sequence: 1, text: 'More new content' },
      ]);
      
      const chunks = await retrieval.getChunks('doc-1');
      expect(chunks).toHaveLength(2);
      expect(chunks[0].text).toBe('New content');
    });
  });
  
  describe('search', () => {
    beforeEach(async () => {
      await retrieval.upsertDocument({
        id: 'doc-ai',
        sourceType: 'url',
        sourceRef: 'https://example.com/ai',
        title: 'AI Guide',
        metadata: {},
      });
      
      await retrieval.upsertChunks('doc-ai', [
        { sequence: 0, text: 'Artificial intelligence is transforming industries.' },
        { sequence: 1, text: 'Machine learning is a subset of AI.' },
      ]);
      
      await retrieval.upsertDocument({
        id: 'doc-web',
        sourceType: 'url',
        sourceRef: 'https://example.com/web',
        title: 'Web Dev',
        metadata: {},
      });
      
      await retrieval.upsertChunks('doc-web', [
        { sequence: 0, text: 'JavaScript is essential for web development.' },
        { sequence: 1, text: 'React and Vue are popular frameworks.' },
      ]);
    });
    
    it('should find matching chunks', async () => {
      const results = await retrieval.search('artificial intelligence');
      
      expect(results.length).toBeGreaterThan(0);
      expect(results[0].chunk.text).toContain('Artificial intelligence');
      expect(results[0].doc.id).toBe('doc-ai');
      expect(results[0].score).toBeGreaterThan(0);
    });
    
    it('should respect topK limit', async () => {
      const results = await retrieval.search('is', { topK: 2 });
      expect(results.length).toBeLessThanOrEqual(2);
    });
    
    it('should filter by sourceType', async () => {
      // Add a file source
      await retrieval.upsertDocument({
        id: 'doc-file',
        sourceType: 'file',
        sourceRef: '/local/ai.txt',
        metadata: {},
      });
      await retrieval.upsertChunks('doc-file', [
        { sequence: 0, text: 'Local file about artificial intelligence.' },
      ]);
      
      const results = await retrieval.search('artificial', { sourceTypes: ['file'] });
      
      expect(results.every(r => r.doc.sourceType === 'file')).toBe(true);
    });
    
    it('should return empty for no matches', async () => {
      const results = await retrieval.search('xyznonexistent');
      expect(results).toHaveLength(0);
    });
    
    it('should include highlights', async () => {
      const results = await retrieval.search('machine learning');
      
      const match = results.find(r => r.chunk.text.includes('Machine learning'));
      expect(match?.highlights).toBeDefined();
    });
  });
  
  describe('getDocument', () => {
    it('should return document by id', async () => {
      await retrieval.upsertDocument({
        id: 'doc-1',
        sourceType: 'sql',
        sourceRef: 'users:123',
        metadata: { table: 'users' },
      });
      
      const doc = await retrieval.getDocument('doc-1');
      
      expect(doc).not.toBeNull();
      expect(doc!.sourceType).toBe('sql');
      expect(doc!.metadata).toEqual({ table: 'users' });
    });
    
    it('should return null for non-existent document', async () => {
      const doc = await retrieval.getDocument('non-existent');
      expect(doc).toBeNull();
    });
  });
  
  describe('getChunks', () => {
    it('should return chunks in sequence order', async () => {
      await retrieval.upsertDocument({
        id: 'doc-1',
        sourceType: 'file',
        sourceRef: '/test.md',
        metadata: {},
      });
      
      await retrieval.upsertChunks('doc-1', [
        { sequence: 2, text: 'Third' },
        { sequence: 0, text: 'First' },
        { sequence: 1, text: 'Second' },
      ]);
      
      const chunks = await retrieval.getChunks('doc-1');
      
      expect(chunks[0].text).toBe('First');
      expect(chunks[1].text).toBe('Second');
      expect(chunks[2].text).toBe('Third');
    });
  });
  
  describe('deleteDocument', () => {
    it('should delete document and its chunks', async () => {
      await retrieval.upsertDocument({
        id: 'doc-1',
        sourceType: 'url',
        sourceRef: 'https://example.com',
        metadata: {},
      });
      
      await retrieval.upsertChunks('doc-1', [
        { sequence: 0, text: 'Some content' },
      ]);
      
      await retrieval.deleteDocument('doc-1');
      
      expect(await retrieval.getDocument('doc-1')).toBeNull();
      expect(await retrieval.getChunks('doc-1')).toHaveLength(0);
    });
  });
  
  describe('listDocuments', () => {
    beforeEach(async () => {
      await retrieval.upsertDocument({ id: 'doc-1', sourceType: 'url', sourceRef: 'a', metadata: {} });
      await retrieval.upsertDocument({ id: 'doc-2', sourceType: 'file', sourceRef: 'b', metadata: {} });
      await retrieval.upsertDocument({ id: 'doc-3', sourceType: 'url', sourceRef: 'c', metadata: {} });
    });
    
    it('should list all documents', async () => {
      const docs = await retrieval.listDocuments();
      expect(docs).toHaveLength(3);
    });
    
    it('should filter by sourceType', async () => {
      const docs = await retrieval.listDocuments({ sourceType: 'url' });
      expect(docs).toHaveLength(2);
      expect(docs.every(d => d.sourceType === 'url')).toBe(true);
    });
    
    it('should support limit and offset', async () => {
      const page1 = await retrieval.listDocuments({ limit: 2 });
      expect(page1).toHaveLength(2);
      
      const page2 = await retrieval.listDocuments({ limit: 2, offset: 2 });
      expect(page2).toHaveLength(1);
    });
  });
});
