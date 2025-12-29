/**
 * MCG SQLite FTS5 Retrieval Adapter
 * 
 * SQLite-based retrieval using FTS5 for full-text search.
 * Ideal for local development, testing, and small-scale RAG applications.
 * 
 * @packageDocumentation
 */

import Database from 'better-sqlite3';
import type {
  RetrievalAdapter,
  Document,
  DocumentInput,
  Chunk,
  ChunkInput,
  ChunkMatch,
  SearchOptions,
  SourceType,
} from '@quarry-systems/drift-contracts';

// ============================================================================
// Configuration
// ============================================================================

/**
 * SQLite retrieval store configuration.
 */
export interface SQLiteRetrievalConfig {
  /** Path to SQLite database file (use ':memory:' for in-memory) */
  filename: string;
  
  /** Enable WAL mode for better concurrency (default: true) */
  walMode?: boolean;
}

// ============================================================================
// Schema Creation
// ============================================================================

const CREATE_TABLES_SQL = `
  -- Documents table
  CREATE TABLE IF NOT EXISTS rag_documents (
    id TEXT PRIMARY KEY,
    source_type TEXT NOT NULL,
    source_ref TEXT NOT NULL,
    title TEXT,
    metadata TEXT,
    content_hash TEXT,
    indexed_at INTEGER NOT NULL
  );
  
  CREATE INDEX IF NOT EXISTS rag_docs_source_idx ON rag_documents(source_type, source_ref);
  CREATE INDEX IF NOT EXISTS rag_docs_hash_idx ON rag_documents(content_hash);
  
  -- Chunks table
  CREATE TABLE IF NOT EXISTS rag_chunks (
    id TEXT PRIMARY KEY,
    doc_id TEXT NOT NULL REFERENCES rag_documents(id) ON DELETE CASCADE,
    sequence INTEGER NOT NULL,
    text TEXT NOT NULL,
    metadata TEXT,
    embedding BLOB
  );
  
  CREATE INDEX IF NOT EXISTS rag_chunks_doc_idx ON rag_chunks(doc_id, sequence);
  
  -- FTS5 virtual table for full-text search
  CREATE VIRTUAL TABLE IF NOT EXISTS rag_chunks_fts USING fts5(
    text,
    content='rag_chunks',
    content_rowid='rowid'
  );
`;

const CREATE_TRIGGERS_SQL = `
  -- Triggers to keep FTS in sync (only create if not exists)
  CREATE TRIGGER IF NOT EXISTS rag_chunks_ai AFTER INSERT ON rag_chunks BEGIN
    INSERT INTO rag_chunks_fts(rowid, text) VALUES (new.rowid, new.text);
  END;
  
  CREATE TRIGGER IF NOT EXISTS rag_chunks_ad AFTER DELETE ON rag_chunks BEGIN
    INSERT INTO rag_chunks_fts(rag_chunks_fts, rowid, text) VALUES('delete', old.rowid, old.text);
  END;
  
  CREATE TRIGGER IF NOT EXISTS rag_chunks_au AFTER UPDATE ON rag_chunks BEGIN
    INSERT INTO rag_chunks_fts(rag_chunks_fts, rowid, text) VALUES('delete', old.rowid, old.text);
    INSERT INTO rag_chunks_fts(rowid, text) VALUES (new.rowid, new.text);
  END;
`;

// ============================================================================
// SQLite Retrieval Implementation
// ============================================================================

/**
 * Create a SQLite FTS5 retrieval adapter.
 * 
 * @example
 * ```typescript
 * // In-memory for testing
 * const retrieval = createSQLiteRetrieval({ filename: ':memory:' });
 * 
 * // File-based for persistence
 * const retrieval = createSQLiteRetrieval({ filename: './data/rag.db' });
 * 
 * // Ingest a document
 * const doc = await retrieval.upsertDocument({
 *   id: 'doc-1',
 *   sourceType: 'url',
 *   sourceRef: 'https://example.com/page',
 *   title: 'Example',
 *   metadata: {}
 * });
 * 
 * // Index chunks
 * await retrieval.upsertChunks(doc.id, [
 *   { sequence: 0, text: 'First paragraph about AI...' },
 *   { sequence: 1, text: 'Second paragraph about ML...' }
 * ]);
 * 
 * // Search
 * const results = await retrieval.search('artificial intelligence', { topK: 5 });
 * ```
 */
export function createSQLiteRetrieval(config: SQLiteRetrievalConfig): RetrievalAdapter & { close(): void } {
  const sqlite = new Database(config.filename);
  
  // Enable WAL mode for better concurrency (default: true)
  if (config.walMode !== false) {
    sqlite.pragma('journal_mode = WAL');
  }
  
  // Enable foreign keys
  sqlite.pragma('foreign_keys = ON');
  
  // Create tables
  sqlite.exec(CREATE_TABLES_SQL);
  
  // Create triggers (separate to handle IF NOT EXISTS properly)
  try {
    sqlite.exec(CREATE_TRIGGERS_SQL);
  } catch {
    // Triggers may already exist, ignore
  }
  
  // Prepared statements
  const stmts = {
    upsertDoc: sqlite.prepare(`
      INSERT INTO rag_documents (id, source_type, source_ref, title, metadata, content_hash, indexed_at)
      VALUES (@id, @sourceType, @sourceRef, @title, @metadata, @contentHash, @indexedAt)
      ON CONFLICT(id) DO UPDATE SET
        source_type = @sourceType,
        source_ref = @sourceRef,
        title = @title,
        metadata = @metadata,
        content_hash = @contentHash,
        indexed_at = @indexedAt
    `),
    
    getDoc: sqlite.prepare(`
      SELECT id, source_type, source_ref, title, metadata, content_hash, indexed_at
      FROM rag_documents WHERE id = ?
    `),
    
    deleteDoc: sqlite.prepare(`DELETE FROM rag_documents WHERE id = ?`),
    
    deleteChunks: sqlite.prepare(`DELETE FROM rag_chunks WHERE doc_id = ?`),
    
    insertChunk: sqlite.prepare(`
      INSERT INTO rag_chunks (id, doc_id, sequence, text, metadata, embedding)
      VALUES (@id, @docId, @sequence, @text, @metadata, @embedding)
    `),
    
    getChunks: sqlite.prepare(`
      SELECT id, doc_id, sequence, text, metadata, embedding
      FROM rag_chunks WHERE doc_id = ? ORDER BY sequence
    `),
    
    listDocs: sqlite.prepare(`
      SELECT id, source_type, source_ref, title, metadata, content_hash, indexed_at
      FROM rag_documents
      ORDER BY indexed_at DESC
      LIMIT ? OFFSET ?
    `),
    
    listDocsByType: sqlite.prepare(`
      SELECT id, source_type, source_ref, title, metadata, content_hash, indexed_at
      FROM rag_documents
      WHERE source_type = ?
      ORDER BY indexed_at DESC
      LIMIT ? OFFSET ?
    `),
    
    searchFts: sqlite.prepare(`
      SELECT 
        c.id, c.doc_id, c.sequence, c.text, c.metadata, c.embedding,
        d.id as d_id, d.source_type, d.source_ref, d.title, 
        d.metadata as d_metadata, d.content_hash, d.indexed_at,
        bm25(rag_chunks_fts) as score,
        snippet(rag_chunks_fts, 0, '<mark>', '</mark>', '...', 32) as highlight
      FROM rag_chunks_fts fts
      JOIN rag_chunks c ON c.rowid = fts.rowid
      JOIN rag_documents d ON d.id = c.doc_id
      WHERE rag_chunks_fts MATCH ?
      ORDER BY score
      LIMIT ?
    `),
  };
  
  function mapRowToDoc(row: Record<string, unknown>): Document {
    return {
      id: row.id as string,
      sourceType: row.source_type as SourceType,
      sourceRef: row.source_ref as string,
      title: row.title as string | undefined,
      metadata: row.metadata ? JSON.parse(row.metadata as string) : {},
      contentHash: row.content_hash as string | undefined,
      indexedAt: row.indexed_at as number,
    };
  }
  
  function mapRowToChunk(row: Record<string, unknown>): Chunk {
    return {
      id: row.id as string,
      docId: row.doc_id as string,
      sequence: row.sequence as number,
      text: row.text as string,
      metadata: row.metadata ? JSON.parse(row.metadata as string) : undefined,
      embedding: row.embedding ? Array.from(new Float32Array((row.embedding as Buffer).buffer)) : undefined,
    };
  }
  
  return {
    name: 'sqlite-fts',
    
    async upsertDocument(doc: DocumentInput): Promise<Document> {
      const now = Date.now();
      
      stmts.upsertDoc.run({
        id: doc.id,
        sourceType: doc.sourceType,
        sourceRef: doc.sourceRef,
        title: doc.title ?? null,
        metadata: JSON.stringify(doc.metadata),
        contentHash: doc.contentHash ?? null,
        indexedAt: now,
      });
      
      return {
        ...doc,
        indexedAt: now,
      };
    },
    
    async upsertChunks(docId: string, chunks: ChunkInput[]): Promise<number> {
      // Delete existing chunks first
      stmts.deleteChunks.run(docId);
      
      // Insert new chunks
      const insertMany = sqlite.transaction((items: ChunkInput[]) => {
        for (const chunk of items) {
          const id = crypto.randomUUID();
          stmts.insertChunk.run({
            id,
            docId,
            sequence: chunk.sequence,
            text: chunk.text,
            metadata: chunk.metadata ? JSON.stringify(chunk.metadata) : null,
            embedding: chunk.embedding ? Buffer.from(new Float32Array(chunk.embedding).buffer) : null,
          });
        }
      });
      
      insertMany(chunks);
      return chunks.length;
    },
    
    async deleteDocument(docId: string): Promise<void> {
      stmts.deleteDoc.run(docId);
    },
    
    async search(query: string, options?: SearchOptions): Promise<ChunkMatch[]> {
      const topK = options?.topK ?? 10;
      
      // Escape special FTS5 characters and format query
      const ftsQuery = query
        .replace(/['"]/g, '')
        .split(/\s+/)
        .filter(Boolean)
        .map(term => `"${term}"`)
        .join(' OR ');
      
      if (!ftsQuery) {
        return [];
      }
      
      try {
        const rows = stmts.searchFts.all(ftsQuery, topK) as Record<string, unknown>[];
        
        const results: ChunkMatch[] = rows.map(row => ({
          chunk: mapRowToChunk(row),
          doc: {
            id: row.d_id as string,
            sourceType: row.source_type as SourceType,
            sourceRef: row.source_ref as string,
            title: row.title as string | undefined,
            metadata: row.d_metadata ? JSON.parse(row.d_metadata as string) : {},
            contentHash: row.content_hash as string | undefined,
            indexedAt: row.indexed_at as number,
          },
          score: Math.abs(row.score as number), // BM25 returns negative scores
          highlights: row.highlight ? [row.highlight as string] : undefined,
        }));
        
        // Apply filters
        let filtered = results;
        
        if (options?.sourceTypes?.length) {
          filtered = filtered.filter(r => options.sourceTypes!.includes(r.doc.sourceType));
        }
        
        if (options?.minScore !== undefined) {
          filtered = filtered.filter(r => r.score >= options.minScore!);
        }
        
        return filtered;
      } catch {
        // FTS query syntax error, return empty
        return [];
      }
    },
    
    async getDocument(docId: string): Promise<Document | null> {
      const row = stmts.getDoc.get(docId) as Record<string, unknown> | undefined;
      return row ? mapRowToDoc(row) : null;
    },
    
    async getChunks(docId: string): Promise<Chunk[]> {
      const rows = stmts.getChunks.all(docId) as Record<string, unknown>[];
      return rows.map(mapRowToChunk);
    },
    
    async listDocuments(options?: {
      sourceType?: SourceType;
      limit?: number;
      offset?: number;
    }): Promise<Document[]> {
      const limit = options?.limit ?? 100;
      const offset = options?.offset ?? 0;
      
      let rows: Record<string, unknown>[];
      if (options?.sourceType) {
        rows = stmts.listDocsByType.all(options.sourceType, limit, offset) as Record<string, unknown>[];
      } else {
        rows = stmts.listDocs.all(limit, offset) as Record<string, unknown>[];
      }
      
      return rows.map(mapRowToDoc);
    },
    
    close() {
      sqlite.close();
    },
  };
}

// ============================================================================
// Re-exports
// ============================================================================

export type {
  RetrievalAdapter,
  Document,
  DocumentInput,
  Chunk,
  ChunkInput,
  ChunkMatch,
  SearchOptions,
  SourceType,
} from '@quarry-systems/drift-contracts';
