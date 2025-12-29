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
 * MCG Secrets Adapter
 * 
 * Provides secrets resolution from environment variables and literal values.
 * For AWS SSM support, use @quarry-systems/mcg-secrets-ssm.
 * 
 * @packageDocumentation
 */

import type {
  SecretsAdapter,
  CompositeSecretsAdapter,
  SecretRef,
} from '@quarry-systems/drift-contracts';

// ============================================================================
// Environment Variables Adapter
// ============================================================================

/**
 * Environment variable secrets adapter.
 * 
 * Resolves references in the format `env:VARIABLE_NAME`.
 * 
 * @example
 * ```typescript
 * const secrets = envSecretsAdapter();
 * const apiKey = await secrets.resolve('env:OPENAI_API_KEY');
 * ```
 */
export function envSecretsAdapter(): SecretsAdapter {
  return {
    name: 'env',
    
    canResolve(ref: SecretRef): boolean {
      return ref.startsWith('env:');
    },
    
    async resolve(ref: SecretRef): Promise<string | undefined> {
      if (!this.canResolve(ref)) return undefined;
      const varName = ref.slice(4); // Remove 'env:'
      return process.env[varName];
    },
    
    async resolveMany(refs: SecretRef[]): Promise<Map<SecretRef, string | undefined>> {
      const results = new Map<SecretRef, string | undefined>();
      for (const ref of refs) {
        if (this.canResolve(ref)) {
          results.set(ref, await this.resolve(ref));
        }
      }
      return results;
    },
  };
}

// ============================================================================
// Literal Adapter (for testing)
// ============================================================================

/**
 * Literal secrets adapter.
 * 
 * Resolves references in the format `literal:value`.
 * Useful for testing without real secrets.
 * 
 * @example
 * ```typescript
 * const secrets = literalSecretsAdapter();
 * const value = await secrets.resolve('literal:my-test-value');
 * // Returns: 'my-test-value'
 * ```
 */
export function literalSecretsAdapter(): SecretsAdapter {
  return {
    name: 'literal',
    
    canResolve(ref: SecretRef): boolean {
      return ref.startsWith('literal:');
    },
    
    async resolve(ref: SecretRef): Promise<string | undefined> {
      if (!this.canResolve(ref)) return undefined;
      return ref.slice(8); // Remove 'literal:'
    },
    
    async resolveMany(refs: SecretRef[]): Promise<Map<SecretRef, string | undefined>> {
      const results = new Map<SecretRef, string | undefined>();
      for (const ref of refs) {
        if (this.canResolve(ref)) {
          results.set(ref, await this.resolve(ref));
        }
      }
      return results;
    },
  };
}

// ============================================================================
// Composite Adapter
// ============================================================================

/**
 * Create a composite secrets adapter that chains multiple adapters.
 * 
 * References are routed to the first adapter that can handle them.
 * 
 * @example
 * ```typescript
 * const secrets = createSecretsAdapter()
 *   .use(envSecretsAdapter())
 *   .use(literalSecretsAdapter());
 * 
 * // Routes to env adapter
 * await secrets.resolve('env:API_KEY');
 * 
 * // Routes to literal adapter
 * await secrets.resolve('literal:test-value');
 * ```
 */
export function createSecretsAdapter(): CompositeSecretsAdapter {
  const adapters: SecretsAdapter[] = [];
  
  return {
    name: 'composite',
    
    use(adapter: SecretsAdapter): CompositeSecretsAdapter {
      adapters.push(adapter);
      return this;
    },
    
    canResolve(ref: SecretRef): boolean {
      return adapters.some(a => a.canResolve(ref));
    },
    
    async resolve(ref: SecretRef): Promise<string | undefined> {
      for (const adapter of adapters) {
        if (adapter.canResolve(ref)) {
          return adapter.resolve(ref);
        }
      }
      return undefined;
    },
    
    async resolveMany(refs: SecretRef[]): Promise<Map<SecretRef, string | undefined>> {
      const results = new Map<SecretRef, string | undefined>();
      const remaining = new Set(refs);
      
      for (const adapter of adapters) {
        const canHandle = Array.from(remaining).filter(r => adapter.canResolve(r));
        if (canHandle.length > 0) {
          const adapterResults = await adapter.resolveMany(canHandle);
          for (const [ref, value] of adapterResults) {
            results.set(ref, value);
            remaining.delete(ref);
          }
        }
      }
      
      return results;
    },
  };
}

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Resolve a secret, throwing if not found.
 * 
 * @param adapter - Secrets adapter to use
 * @param ref - Secret reference
 * @returns Secret value
 * @throws Error if secret not found
 * 
 * @example
 * ```typescript
 * const apiKey = await resolveRequired(secrets, 'env:API_KEY');
 * ```
 */
export async function resolveRequired(
  adapter: SecretsAdapter,
  ref: SecretRef
): Promise<string> {
  const value = await adapter.resolve(ref);
  if (value === undefined) {
    throw new Error(`Secret not found: ${ref}`);
  }
  return value;
}

/**
 * Create a default secrets adapter with env and literal support.
 * 
 * @example
 * ```typescript
 * const secrets = defaultSecretsAdapter();
 * ```
 */
export function defaultSecretsAdapter(): CompositeSecretsAdapter {
  return createSecretsAdapter()
    .use(envSecretsAdapter())
    .use(literalSecretsAdapter());
}

// ============================================================================
// Re-exports
// ============================================================================

export type {
  SecretsAdapter,
  CompositeSecretsAdapter,
  SecretRef,
} from '@quarry-systems/drift-contracts';
