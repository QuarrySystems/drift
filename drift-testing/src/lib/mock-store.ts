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
 * Mock Store Service
 * 
 * Mock implementation of key-value store service for testing.
 */

import { MockService, MockBuilder } from './mock-base';

/**
 * Store service interface
 */
export interface StoreService {
  get<T = unknown>(key: string): Promise<T | null>;
  set<T = unknown>(key: string, value: T): Promise<void>;
  delete(key: string): Promise<boolean>;
  has(key: string): Promise<boolean>;
  clear(): Promise<void>;
  keys(): Promise<string[]>;
}

/**
 * Mock store service implementation
 */
class MockStoreService extends MockService implements StoreService {
  private store = new Map<string, unknown>();

  constructor(initialData: Record<string, unknown> = {}) {
    super();
    for (const [key, value] of Object.entries(initialData)) {
      this.store.set(key, value);
    }
  }

  async get<T = unknown>(key: string): Promise<T | null> {
    const value = this.store.get(key);
    return this.executeMock('get', [key], value !== undefined ? (value as T) : null);
  }

  async set<T = unknown>(key: string, value: T): Promise<void> {
    this.store.set(key, value);
    return this.executeMock('set', [key, value], undefined);
  }

  async delete(key: string): Promise<boolean> {
    const existed = this.store.has(key);
    this.store.delete(key);
    return this.executeMock('delete', [key], existed);
  }

  async has(key: string): Promise<boolean> {
    return this.executeMock('has', [key], this.store.has(key));
  }

  async clear(): Promise<void> {
    this.store.clear();
    return this.executeMock('clear', [], undefined);
  }

  async keys(): Promise<string[]> {
    return this.executeMock('keys', [], Array.from(this.store.keys()));
  }

  setData(key: string, value: unknown): void {
    this.store.set(key, value);
  }

  setMultiple(data: Record<string, unknown>): void {
    for (const [key, value] of Object.entries(data)) {
      this.store.set(key, value);
    }
  }
}

/**
 * Fluent builder for mock store service
 */
export class MockStoreBuilder extends MockBuilder<StoreService> {
  private mockStoreService: MockStoreService;

  constructor(initialData: Record<string, unknown> = {}) {
    const mockService = new MockStoreService(initialData);
    super(mockService, mockService);
    this.mockStoreService = mockService;
  }

  /**
   * Set initial data
   */
  withData(key: string, value: unknown): this {
    this.mockStoreService.setData(key, value);
    return this;
  }

  /**
   * Set multiple initial data entries
   */
  withMultiple(data: Record<string, unknown>): this {
    this.mockStoreService.setMultiple(data);
    return this;
  }

  /**
   * Configure get() to return a specific value
   */
  getReturns<T = unknown>(key: string, value: T | null): this {
    this.mockStoreService.setData(key, value);
    return this;
  }

  /**
   * Configure get() to throw an error
   */
  getThrows(error: Error | string): this {
    this.setBehavior('get', { throws: error });
    return this;
  }

  /**
   * Configure set() to throw an error
   */
  setThrows(error: Error | string): this {
    this.setBehavior('set', { throws: error });
    return this;
  }

  /**
   * Configure delete() to return a specific value
   */
  deleteReturns(key: string, existed: boolean): this {
    if (!existed) {
      this.mockStoreService.setData(key, undefined);
    }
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
   * Configure has() to return a specific value
   */
  hasReturns(key: string, exists: boolean): this {
    if (exists) {
      this.mockStoreService.setData(key, 'placeholder');
    }
    return this;
  }

  /**
   * Configure operation to delay
   */
  withDelay(ms: number): this {
    this.setBehavior('get', { delay: ms });
    this.setBehavior('set', { delay: ms });
    this.setBehavior('delete', { delay: ms });
    this.setBehavior('has', { delay: ms });
    return this;
  }

  /**
   * Get call count for get()
   */
  getGetCallCount(): number {
    return this.mockService.getCallCount('get');
  }

  /**
   * Get call count for set()
   */
  getSetCallCount(): number {
    return this.mockService.getCallCount('set');
  }

  /**
   * Get call count for delete()
   */
  getDeleteCallCount(): number {
    return this.mockService.getCallCount('delete');
  }

  /**
   * Check if get() was called with a specific key
   */
  wasGetCalledWith(key: string): boolean {
    return this.mockService.wasCalledWith('get', key);
  }

  /**
   * Check if set() was called with a specific key
   */
  wasSetCalledWith(key: string, value?: unknown): boolean {
    if (value !== undefined) {
      return this.mockService.wasCalledWith('set', key, value);
    }
    return this.getCallsFor('set').some(call => call.args[0] === key);
  }

  /**
   * Check if delete() was called with a specific key
   */
  wasDeleteCalledWith(key: string): boolean {
    return this.mockService.wasCalledWith('delete', key);
  }
}

/**
 * Create a mock store service
 * 
 * @param initialData - Initial key-value data
 * @returns Mock store builder
 * 
 * @example
 * ```typescript
 * const store = mockStore({
 *   'user:123': { name: 'Test User' },
 *   'config': { theme: 'dark' }
 * });
 * 
 * // Use in manager
 * const manager = createManager(graph, {
 *   services: { store: store.build() }
 * });
 * 
 * // Assert calls
 * expect(store.wasGetCalledWith('user:123')).toBe(true);
 * expect(store.getGetCallCount()).toBe(1);
 * ```
 */
export function mockStore(initialData: Record<string, unknown> = {}): MockStoreBuilder {
  return new MockStoreBuilder(initialData);
}
