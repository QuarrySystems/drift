/**
 * MCG Secrets SSM Adapter
 * 
 * AWS SSM Parameter Store secrets adapter for MCG.
 * Requires @aws-sdk/client-ssm as a peer dependency.
 * 
 * @packageDocumentation
 */

import {
  SSMClient,
  GetParameterCommand,
  GetParametersCommand,
} from '@aws-sdk/client-ssm';
import type { SecretsAdapter, SecretRef } from '@quarry-systems/drift-contracts';

// ============================================================================
// Configuration
// ============================================================================

/**
 * SSM adapter configuration
 */
export interface SSMSecretsConfig {
  /** AWS region (defaults to AWS_REGION env var or us-east-1) */
  region?: string;
  
  /** Cache TTL in milliseconds (default: 5 minutes, 0 to disable) */
  cacheTtlMs?: number;
}

// ============================================================================
// Cache
// ============================================================================

interface CacheEntry {
  value: string | undefined;
  expiresAt: number;
}

// ============================================================================
// SSM Adapter
// ============================================================================

/**
 * AWS SSM Parameter Store secrets adapter.
 * 
 * Resolves references in the format `ssm:/path/to/parameter`.
 * Includes an in-memory cache to reduce SSM API calls.
 * 
 * @example
 * ```typescript
 * import { ssmSecretsAdapter } from '@quarry-systems/mcg-secrets-ssm';
 * import { createSecretsAdapter } from '@quarry-systems/mcg-secrets';
 * 
 * const secrets = createSecretsAdapter()
 *   .use(ssmSecretsAdapter({ region: 'us-west-2' }));
 * 
 * const dbPassword = await secrets.resolve('ssm:/prod/db/password');
 * ```
 */
export function ssmSecretsAdapter(config: SSMSecretsConfig = {}): SecretsAdapter {
  const region = config.region ?? process.env.AWS_REGION ?? 'us-east-1';
  const cacheTtlMs = config.cacheTtlMs ?? 5 * 60 * 1000; // 5 minutes default
  
  const client = new SSMClient({ region });
  const cache = new Map<string, CacheEntry>();
  
  function getCached(path: string): string | undefined | null {
    const entry = cache.get(path);
    if (!entry) return null; // not in cache
    if (Date.now() > entry.expiresAt) {
      cache.delete(path);
      return null; // expired
    }
    return entry.value;
  }
  
  function setCache(path: string, value: string | undefined): void {
    if (cacheTtlMs <= 0) return;
    cache.set(path, {
      value,
      expiresAt: Date.now() + cacheTtlMs,
    });
  }
  
  return {
    name: 'ssm',
    
    canResolve(ref: SecretRef): boolean {
      return ref.startsWith('ssm:');
    },
    
    async resolve(ref: SecretRef): Promise<string | undefined> {
      if (!this.canResolve(ref)) return undefined;
      
      const path = ref.slice(4); // Remove 'ssm:'
      
      // Check cache first
      const cached = getCached(path);
      if (cached !== null) return cached;
      
      try {
        const response = await client.send(new GetParameterCommand({
          Name: path,
          WithDecryption: true,
        }));
        
        const value = response.Parameter?.Value;
        setCache(path, value);
        return value;
      } catch (err: unknown) {
        if (err instanceof Error && err.name === 'ParameterNotFound') {
          setCache(path, undefined);
          return undefined;
        }
        throw err;
      }
    },
    
    async resolveMany(refs: SecretRef[]): Promise<Map<SecretRef, string | undefined>> {
      const results = new Map<SecretRef, string | undefined>();
      const ssmRefs = refs.filter(r => this.canResolve(r));
      
      if (ssmRefs.length === 0) return results;
      
      // Check cache and collect uncached paths
      const uncachedRefs: SecretRef[] = [];
      const uncachedPaths: string[] = [];
      
      for (const ref of ssmRefs) {
        const path = ref.slice(4);
        const cached = getCached(path);
        if (cached !== null) {
          results.set(ref, cached);
        } else {
          uncachedRefs.push(ref);
          uncachedPaths.push(path);
        }
      }
      
      if (uncachedPaths.length === 0) return results;
      
      // SSM GetParameters has a limit of 10 parameters per call
      const BATCH_SIZE = 10;
      
      for (let i = 0; i < uncachedPaths.length; i += BATCH_SIZE) {
        const batchPaths = uncachedPaths.slice(i, i + BATCH_SIZE);
        const batchRefs = uncachedRefs.slice(i, i + BATCH_SIZE);
        
        try {
          const response = await client.send(new GetParametersCommand({
            Names: batchPaths,
            WithDecryption: true,
          }));
          
          // Map found parameters
          const foundPaths = new Set<string>();
          for (const param of response.Parameters ?? []) {
            if (param.Name) {
              foundPaths.add(param.Name);
              const ref = `ssm:${param.Name}`;
              results.set(ref, param.Value);
              setCache(param.Name, param.Value);
            }
          }
          
          // Mark not found as undefined
          for (let j = 0; j < batchPaths.length; j++) {
            const path = batchPaths[j];
            if (!foundPaths.has(path)) {
              results.set(batchRefs[j], undefined);
              setCache(path, undefined);
            }
          }
        } catch (err: unknown) {
          // On error, mark all in batch as undefined
          for (const ref of batchRefs) {
            results.set(ref, undefined);
          }
          throw err;
        }
      }
      
      return results;
    },
  };
}

/**
 * Clear the SSM cache (useful for testing)
 */
export function clearSSMCache(adapter: SecretsAdapter): void {
  // This is a no-op for the public interface
  // The cache is internal to each adapter instance
  // Users should create a new adapter if they need a fresh cache
}

// ============================================================================
// Re-exports
// ============================================================================

export type { SecretsAdapter, SecretRef } from '@quarry-systems/drift-contracts';
