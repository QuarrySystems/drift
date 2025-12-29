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
 * Mock Secrets Service
 * 
 * Mock implementation of secrets service for testing.
 */

import { MockService, MockBuilder } from './mock-base';

/**
 * Secrets service interface
 */
export interface SecretsService {
  resolve(key: string): Promise<string>;
  resolveMany(keys: string[]): Promise<Record<string, string>>;
}

/**
 * Mock secrets service implementation
 */
class MockSecretsService extends MockService implements SecretsService {
  private secrets: Record<string, string> = {};

  constructor(initialSecrets: Record<string, string> = {}) {
    super();
    this.secrets = { ...initialSecrets };
  }

  async resolve(key: string): Promise<string> {
    return this.executeMock('resolve', [key], this.secrets[key] || '');
  }

  async resolveMany(keys: string[]): Promise<Record<string, string>> {
    const result: Record<string, string> = {};
    for (const key of keys) {
      result[key] = this.secrets[key] || '';
    }
    return this.executeMock('resolveMany', [keys], result);
  }

  setSecret(key: string, value: string): void {
    this.secrets[key] = value;
  }

  setSecrets(secrets: Record<string, string>): void {
    this.secrets = { ...this.secrets, ...secrets };
  }
}

/**
 * Fluent builder for mock secrets service
 */
export class MockSecretsBuilder extends MockBuilder<SecretsService> {
  private mockSecretsService: MockSecretsService;

  constructor(initialSecrets: Record<string, string> = {}) {
    const mockService = new MockSecretsService(initialSecrets);
    super(mockService, mockService);
    this.mockSecretsService = mockService;
  }

  /**
   * Set a secret value
   */
  withSecret(key: string, value: string): this {
    this.mockSecretsService.setSecret(key, value);
    return this;
  }

  /**
   * Set multiple secret values
   */
  withSecrets(secrets: Record<string, string>): this {
    this.mockSecretsService.setSecrets(secrets);
    return this;
  }

  /**
   * Configure resolve() to return a specific value
   */
  resolveReturns(key: string, value: string): this {
    this.mockSecretsService.setSecret(key, value);
    return this;
  }

  /**
   * Configure resolve() to throw an error
   */
  resolveThrows(error: Error | string): this {
    this.setBehavior('resolve', { throws: error });
    return this;
  }

  /**
   * Configure resolve() to delay
   */
  resolveDelays(ms: number): this {
    this.setBehavior('resolve', { delay: ms });
    return this;
  }

  /**
   * Configure resolveMany() to return specific values
   */
  resolveManyReturns(values: Record<string, string>): this {
    this.mockSecretsService.setSecrets(values);
    return this;
  }

  /**
   * Configure resolveMany() to throw an error
   */
  resolveManyThrows(error: Error | string): this {
    this.setBehavior('resolveMany', { throws: error });
    return this;
  }

  /**
   * Get call count for resolve()
   */
  getResolveCallCount(): number {
    return this.mockService.getCallCount('resolve');
  }

  /**
   * Get call count for resolveMany()
   */
  getResolveManyCallCount(): number {
    return this.mockService.getCallCount('resolveMany');
  }

  /**
   * Check if resolve() was called with a specific key
   */
  wasResolveCalledWith(key: string): boolean {
    return this.mockService.wasCalledWith('resolve', key);
  }
}

/**
 * Create a mock secrets service
 * 
 * @param initialSecrets - Initial secret values
 * @returns Mock secrets builder
 * 
 * @example
 * ```typescript
 * const secrets = mockSecrets({
 *   'API_KEY': 'test-key',
 *   'DB_PASSWORD': 'test-password'
 * });
 * 
 * // Use in manager
 * const manager = createManager(graph, {
 *   services: { secrets: secrets.build() }
 * });
 * 
 * // Assert calls
 * expect(secrets.wasResolveCalledWith('API_KEY')).toBe(true);
 * ```
 */
export function mockSecrets(initialSecrets: Record<string, string> = {}): MockSecretsBuilder {
  return new MockSecretsBuilder(initialSecrets);
}
