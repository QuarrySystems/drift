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
 * Vector Adapter Contracts
 * 
 * Provider-agnostic interfaces for vector storage and similarity search.
 * Implementations: Chroma (local), pgvector (Postgres), Pinecone (managed), etc.
 * 
 * @packageDocumentation
 */

// ============================================================================
// Vector Types
// ============================================================================

/**
 * Vector item for upserting into vector store.
 */
export interface VectorItem {
  /** Unique identifier for this vector */
  id: string;
  
  /** Embedding vector (dimensionality depends on model) */
  vector: number[];
  
  /** Optional metadata for filtering and retrieval */
  metadata?: Record<string, unknown>;
  
  /** Optional document text (for display/context) */
  document?: string;
}

/**
 * Vector query options.
 */
export interface VectorQueryOptions {
  /** Query vector */
  vector: number[];
  
  /** Number of results to return */
  topK: number;
  
  /** Optional metadata filter (exact match) */
  filter?: Record<string, unknown>;
  
  /** Minimum similarity score threshold (0-1, higher is more similar) */
  minScore?: number;
}

/**
 * Vector query result.
 */
export interface VectorMatch {
  /** Item ID */
  id: string;
  
  /** Similarity score (0-1, higher is more similar) */
  score: number;
  
  /** Item metadata */
  metadata?: Record<string, unknown>;
  
  /** Document text if stored */
  document?: string;
  
  /** The vector itself (optional, for debugging) */
  vector?: number[];
}

// ============================================================================
// Vector Adapter Interface
// ============================================================================

/**
 * Provider-agnostic vector storage and search adapter.
 * 
 * Implementations:
 * - `mcg-vector-chroma` - Local-first, embeddable
 * - `mcg-vector-pgvector` - Postgres extension, production-ready
 * - `mcg-vector-pinecone` - Managed cloud service
 * - `mcg-vector-qdrant` - High-performance vector DB
 * 
 * @example
 * ```typescript
 * // Upsert vectors
 * await vectorStore.upsert([
 *   {
 *     id: 'doc-1-chunk-0',
 *     vector: [0.1, 0.2, ...],
 *     metadata: { docId: 'doc-1', sequence: 0 },
 *     document: 'First paragraph text...'
 *   }
 * ]);
 * 
 * // Query by vector
 * const matches = await vectorStore.query({
 *   vector: [0.15, 0.25, ...],
 *   topK: 5,
 *   filter: { docId: 'doc-1' }
 * });
 * ```
 */
export interface VectorAdapter {
  /** Adapter name (e.g., 'chroma', 'pgvector', 'pinecone') */
  name: string;
  
  /**
   * Upsert (insert or update) vector items.
   * If an item with the same ID exists, it will be updated.
   */
  upsert(items: VectorItem[]): Promise<void>;
  
  /**
   * Query for similar vectors.
   * Returns matches sorted by similarity (highest first).
   */
  query(options: VectorQueryOptions): Promise<VectorMatch[]>;
  
  /**
   * Delete vectors by ID.
   */
  delete(ids: string[]): Promise<void>;
  
  /**
   * Get a vector by ID.
   */
  get(id: string): Promise<VectorItem | null>;
  
  /**
   * Count total vectors in the store.
   */
  count(): Promise<number>;
}

// ============================================================================
// Collection Management (Optional)
// ============================================================================

/**
 * Extended vector adapter with collection/namespace support.
 * Not all implementations support this (e.g., single-collection stores).
 */
export interface VectorAdapterWithCollections extends VectorAdapter {
  /**
   * Create a new collection/namespace.
   */
  createCollection(name: string, options?: {
    dimension?: number;
    metadata?: Record<string, unknown>;
  }): Promise<void>;
  
  /**
   * Delete a collection and all its vectors.
   */
  deleteCollection(name: string): Promise<void>;
  
  /**
   * List all collections.
   */
  listCollections(): Promise<string[]>;
}
