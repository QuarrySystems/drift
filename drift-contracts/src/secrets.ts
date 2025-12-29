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
 * Secrets Adapter Contract
 * 
 * Defines the interface for secrets adapters that resolve
 * secret references from various sources.
 * 
 * @packageDocumentation
 */

// ============================================================================
// Secret Reference Types
// ============================================================================

/**
 * Secret reference format.
 * 
 * Supported formats:
 * - `env:VARIABLE_NAME` - Environment variable
 * - `ssm:/path/to/secret` - AWS SSM Parameter Store
 * - `vault:secret/path#key` - HashiCorp Vault
 * - `literal:value` - Literal value (for testing only)
 * 
 * @example
 * ```typescript
 * const apiKey = await secrets.resolve('env:OPENAI_API_KEY');
 * const dbPassword = await secrets.resolve('ssm:/prod/db/password');
 * ```
 */
export type SecretRef = string;

// ============================================================================
// Secrets Adapter Interface
// ============================================================================

/**
 * Secrets adapter interface.
 * 
 * Resolves secret references to their values from various sources
 * (environment variables, AWS SSM, Vault, etc.).
 * 
 * @example
 * ```typescript
 * const secrets = createSecretsAdapter()
 *   .use(envSecretsAdapter())
 *   .use(ssmSecretsAdapter());
 * 
 * const apiKey = await secrets.resolve('env:API_KEY');
 * ```
 */
export interface SecretsAdapter {
  /** Adapter name (e.g., 'env', 'ssm', 'vault') */
  name: string;
  
  /**
   * Resolve a secret reference to its value.
   * 
   * @param ref - Secret reference string
   * @returns Secret value or undefined if not found
   */
  resolve(ref: SecretRef): Promise<string | undefined>;
  
  /**
   * Resolve multiple secrets at once (for efficiency).
   * 
   * Implementations should batch requests where possible
   * (e.g., SSM GetParameters instead of multiple GetParameter).
   * 
   * @param refs - Array of secret references
   * @returns Map of ref -> value (undefined if not found)
   */
  resolveMany(refs: SecretRef[]): Promise<Map<SecretRef, string | undefined>>;
  
  /**
   * Check if this adapter can handle a reference type.
   * 
   * @param ref - Secret reference string
   * @returns true if this adapter handles this reference type
   */
  canResolve(ref: SecretRef): boolean;
}

/**
 * Composite secrets adapter that chains multiple adapters.
 * 
 * References are routed to the first adapter that can handle them.
 * 
 * @example
 * ```typescript
 * const secrets = createSecretsAdapter()
 *   .use(envSecretsAdapter())      // handles env:*
 *   .use(ssmSecretsAdapter())      // handles ssm:*
 *   .use(literalSecretsAdapter()); // handles literal:*
 * ```
 */
export interface CompositeSecretsAdapter extends SecretsAdapter {
  /**
   * Add an adapter to the chain.
   * 
   * @param adapter - Adapter to add
   * @returns this (for chaining)
   */
  use(adapter: SecretsAdapter): this;
}
