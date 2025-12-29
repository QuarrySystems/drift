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

/**
 * Retrieval Adapter Contracts
 * 
 * Provider-agnostic interfaces for document indexing and retrieval.
 * Supports multiple source types (URLs, files, SQL, APIs) with a unified model.
 * 
 * @packageDocumentation
 */

// ============================================================================
// Source Types
// ============================================================================

/**
 * Source type for document provenance and citation.
 */
export type SourceType = 'url' | 'file' | 'sql' | 'api' | 'manual';

// ============================================================================
// Document Model
// ============================================================================

/**
 * Document - the parent container for chunks.
 * Represents a single source (web page, file, database record, etc.)
 */
export interface Document {
  /** Unique document identifier */
  id: string;
  
  /** Type of source this document came from */
  sourceType: SourceType;
  
  /** 
   * Reference to the original source.
   * Examples: URL, file path, "table:recordId", API endpoint
   */
  sourceRef: string;
  
  /** Optional document title */
  title?: string;
  
  /** 
   * Flexible metadata for source-specific info.
   * Examples: { url, author, table, recordId, crawledAt }
   */
  metadata: Record<string, unknown>;
  
  /** Content hash for deduplication and refresh detection */
  contentHash?: string;
  
  /** Timestamp when document was indexed (ms since epoch) */
  indexedAt: number;
}

/**
 * Input for creating/updating a document (without indexedAt).
 */
export type DocumentInput = Omit<Document, 'indexedAt'>;

// ============================================================================
// Chunk Model
// ============================================================================

/**
 * Chunk - the retrieval unit.
 * A segment of a document that can be independently searched and retrieved.
 */
export interface Chunk {
  /** Unique chunk identifier */
  id: string;
  
  /** Parent document ID */
  docId: string;
  
  /** Order within the document (0-indexed) */
  sequence: number;
  
  /** The actual text content */
  text: string;
  
  /** 
   * Optional chunk-specific metadata.
   * Examples: { startChar, endChar, field, heading, pageNumber }
   */
  metadata?: Record<string, unknown>;
  
  /** Optional embedding vector (for hybrid search) */
  embedding?: number[];
}

/**
 * Input for creating chunks (without id, docId assigned separately).
 */
export type ChunkInput = Omit<Chunk, 'id' | 'docId'>;

// ============================================================================
// Search Results
// ============================================================================

/**
 * A chunk match from a search query.
 */
export interface ChunkMatch {
  /** The matched chunk */
  chunk: Chunk;
  
  /** The parent document */
  doc: Document;
  
  /** Relevance score (higher is better, scale depends on implementation) */
  score: number;
  
  /** Optional highlighted snippets showing match context */
  highlights?: string[];
}

/**
 * Search options for retrieval queries.
 */
export interface SearchOptions {
  /** Maximum number of results to return (default: 10) */
  topK?: number;
  
  /** Filter by source types */
  sourceTypes?: SourceType[];
  
  /** Minimum score threshold */
  minScore?: number;
  
  /** Filter by document metadata (exact match) */
  metadataFilter?: Record<string, unknown>;
}

// ============================================================================
// Retrieval Adapter Interface
// ============================================================================

/**
 * Provider-agnostic retrieval adapter interface.
 * 
 * Implementations can use different backends:
 * - SQLite FTS5 (local, simple)
 * - PostgreSQL + pgvector (production, scalable)
 * - Pinecone, Weaviate, etc. (managed vector DBs)
 * 
 * @example
 * ```typescript
 * // Ingest a document
 * const doc = await retrieval.upsertDocument({
 *   id: 'doc-123',
 *   sourceType: 'url',
 *   sourceRef: 'https://example.com/page',
 *   title: 'Example Page',
 *   metadata: { crawledAt: Date.now() }
 * });
 * 
 * // Index chunks
 * await retrieval.upsertChunks(doc.id, [
 *   { sequence: 0, text: 'First paragraph...' },
 *   { sequence: 1, text: 'Second paragraph...' }
 * ]);
 * 
 * // Search
 * const matches = await retrieval.search('example query', { topK: 5 });
 * ```
 */
export interface RetrievalAdapter {
  /** Adapter name (e.g., 'sqlite-fts', 'pgvector', 'pinecone') */
  name: string;
  
  // -------------------------------------------------------------------------
  // Ingest Operations
  // -------------------------------------------------------------------------
  
  /**
   * Create or update a document.
   * If a document with the same ID exists, it will be updated.
   */
  upsertDocument(doc: DocumentInput): Promise<Document>;
  
  /**
   * Create or replace all chunks for a document.
   * Existing chunks for this document are deleted first.
   * 
   * @returns Number of chunks indexed
   */
  upsertChunks(docId: string, chunks: ChunkInput[]): Promise<number>;
  
  /**
   * Delete a document and all its chunks.
   */
  deleteDocument(docId: string): Promise<void>;
  
  // -------------------------------------------------------------------------
  // Search Operations
  // -------------------------------------------------------------------------
  
  /**
   * Search for chunks matching the query.
   * 
   * @param query - Search query (interpreted by implementation: keywords, semantic, hybrid)
   * @param options - Search options (topK, filters, etc.)
   * @returns Matched chunks with scores, sorted by relevance
   */
  search(query: string, options?: SearchOptions): Promise<ChunkMatch[]>;
  
  // -------------------------------------------------------------------------
  // Lookup Operations
  // -------------------------------------------------------------------------
  
  /**
   * Get a document by ID.
   */
  getDocument(docId: string): Promise<Document | null>;
  
  /**
   * Get all chunks for a document, ordered by sequence.
   */
  getChunks(docId: string): Promise<Chunk[]>;
  
  /**
   * List documents with optional filtering.
   */
  listDocuments(options?: {
    sourceType?: SourceType;
    limit?: number;
    offset?: number;
  }): Promise<Document[]>;
}

// ============================================================================
// Chunking Utilities (for node implementations)
// ============================================================================

/**
 * Configuration for text chunking.
 */
export interface ChunkingConfig {
  /** Target chunk size in characters */
  chunkSize: number;
  
  /** Overlap between chunks in characters */
  chunkOverlap: number;
  
  /** Separators to split on, in order of preference */
  separators?: string[];
}

/**
 * Default chunking configuration.
 */
export const DEFAULT_CHUNKING_CONFIG: ChunkingConfig = {
  chunkSize: 1000,
  chunkOverlap: 200,
  separators: ['\n\n', '\n', '. ', ' '],
};
