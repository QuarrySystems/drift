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
 * Mock Vectors Service
 * 
 * Mock implementation of vector database service for testing.
 */

import { MockService, MockBuilder } from './mock-base';

/**
 * Vector search result
 */
export interface VectorSearchResult {
  id: string;
  document: string;
  score: number;
  metadata?: Record<string, unknown>;
}

/**
 * Vector query options
 */
export interface VectorQueryOptions {
  topK?: number;
  threshold?: number;
  filter?: Record<string, unknown>;
}

/**
 * Vector insert result
 */
export interface VectorInsertResult {
  id: string;
  success: boolean;
}

/**
 * Vectors service interface
 */
export interface VectorsService {
  query(embedding: number[], options?: VectorQueryOptions): Promise<VectorSearchResult[]>;
  insert(id: string, embedding: number[], document: string, metadata?: Record<string, unknown>): Promise<VectorInsertResult>;
  delete(id: string): Promise<boolean>;
  update(id: string, embedding: number[], document: string, metadata?: Record<string, unknown>): Promise<boolean>;
}

/**
 * Mock vectors service implementation
 */
class MockVectorsService extends MockService implements VectorsService {
  private vectors = new Map<string, { embedding: number[]; document: string; metadata?: Record<string, unknown> }>();
  private queryResults = new Map<string, VectorSearchResult[]>();

  async query(embedding: number[], options?: VectorQueryOptions): Promise<VectorSearchResult[]> {
    const key = JSON.stringify({ embedding, options });
    const defaultResults = this.queryResults.get(key) || [];
    return this.executeMock('query', [embedding, options], defaultResults);
  }

  async insert(id: string, embedding: number[], document: string, metadata?: Record<string, unknown>): Promise<VectorInsertResult> {
    this.vectors.set(id, { embedding, document, metadata });
    return this.executeMock('insert', [id, embedding, document, metadata], { id, success: true });
  }

  async delete(id: string): Promise<boolean> {
    const existed = this.vectors.has(id);
    this.vectors.delete(id);
    return this.executeMock('delete', [id], existed);
  }

  async update(id: string, embedding: number[], document: string, metadata?: Record<string, unknown>): Promise<boolean> {
    const existed = this.vectors.has(id);
    if (existed) {
      this.vectors.set(id, { embedding, document, metadata });
    }
    return this.executeMock('update', [id, embedding, document, metadata], existed);
  }

  setQueryResult(embedding: number[], options: VectorQueryOptions | undefined, results: VectorSearchResult[]): void {
    const key = JSON.stringify({ embedding, options });
    this.queryResults.set(key, results);
  }
}

/**
 * Fluent builder for mock vectors service
 */
export class MockVectorsBuilder extends MockBuilder<VectorsService> {
  private mockVectorsService: MockVectorsService;

  constructor() {
    const mockService = new MockVectorsService();
    super(mockService, mockService);
    this.mockVectorsService = mockService;
  }

  /**
   * Configure query() to return specific results
   */
  queryReturns(embedding: number[], results: VectorSearchResult[], options?: VectorQueryOptions): this {
    this.mockVectorsService.setQueryResult(embedding, options, results);
    return this;
  }

  /**
   * Configure query() to throw an error
   */
  queryThrows(error: Error | string): this {
    this.setBehavior('query', { throws: error });
    return this;
  }

  /**
   * Configure insert() to return a specific result
   */
  insertReturns(id: string, success = true): this {
    this.setBehavior('insert', { returns: { id, success }, times: 1 });
    return this;
  }

  /**
   * Configure insert() to throw an error
   */
  insertThrows(error: Error | string): this {
    this.setBehavior('insert', { throws: error });
    return this;
  }

  /**
   * Configure delete() to return a specific value
   */
  deleteReturns(id: string, existed: boolean): this {
    this.setBehavior('delete', { returns: existed, times: 1 });
    return this;
  }

  /**
   * Configure delete() to throw an error
   */
  deleteThrows(error: Error | string): this {
    this.setBehavior('delete', { throws: error });
    return this;
  }

  /**
   * Configure update() to return a specific value
   */
  updateReturns(id: string, existed: boolean): this {
    this.setBehavior('update', { returns: existed, times: 1 });
    return this;
  }

  /**
   * Configure update() to throw an error
   */
  updateThrows(error: Error | string): this {
    this.setBehavior('update', { throws: error });
    return this;
  }

  /**
   * Configure operations to delay
   */
  withDelay(ms: number): this {
    this.setBehavior('query', { delay: ms });
    this.setBehavior('insert', { delay: ms });
    this.setBehavior('delete', { delay: ms });
    this.setBehavior('update', { delay: ms });
    return this;
  }

  /**
   * Get call count for query()
   */
  getQueryCallCount(): number {
    return this.mockService.getCallCount('query');
  }

  /**
   * Get call count for insert()
   */
  getInsertCallCount(): number {
    return this.mockService.getCallCount('insert');
  }

  /**
   * Get call count for delete()
   */
  getDeleteCallCount(): number {
    return this.mockService.getCallCount('delete');
  }

  /**
   * Get call count for update()
   */
  getUpdateCallCount(): number {
    return this.mockService.getCallCount('update');
  }

  /**
   * Check if query() was called with specific embedding
   */
  wasQueryCalledWith(embedding: number[]): boolean {
    return this.getCallsFor('query').some(call => 
      JSON.stringify(call.args[0]) === JSON.stringify(embedding)
    );
  }

  /**
   * Check if insert() was called with specific id
   */
  wasInsertCalledWith(id: string): boolean {
    return this.getCallsFor('insert').some(call => call.args[0] === id);
  }

  /**
   * Check if delete() was called with specific id
   */
  wasDeleteCalledWith(id: string): boolean {
    return this.mockService.wasCalledWith('delete', id);
  }
}

/**
 * Create a mock vectors service
 * 
 * @returns Mock vectors builder
 * 
 * @example
 * ```typescript
 * const vectors = mockVectors()
 *   .queryReturns([0.1, 0.2, 0.3], [
 *     { id: '1', document: 'Test document', score: 0.95 }
 *   ])
 *   .insertReturns('doc-1', true);
 * 
 * // Use in manager
 * const manager = createManager(graph, {
 *   services: { vectors: vectors.build() }
 * });
 * 
 * // Assert calls
 * expect(vectors.wasQueryCalledWith([0.1, 0.2, 0.3])).toBe(true);
 * expect(vectors.getQueryCallCount()).toBe(1);
 * ```
 */
export function mockVectors(): MockVectorsBuilder {
  return new MockVectorsBuilder();
}
