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
 * Context Serializer
 * 
 * Handles serialization and deserialization of context with artifact support.
 * Extracts non-JSON-safe data (Buffers, Streams) to external artifact store.
 */

import type { Ctx, ArtifactStore, DataProtectionPolicy } from '@quarry-systems/drift-contracts';

export interface SerializationReport {
  /** Whether context is serializable */
  valid: boolean;
  
  /** Issues found during validation */
  issues: SerializationIssue[];
  
  /** Estimated size in bytes */
  estimatedSize?: number;
  
  /** Number of artifacts that would be extracted */
  artifactCount?: number;
}

export interface SerializationIssue {
  /** Path to the problematic value */
  path: string;
  
  /** Type of issue */
  type: 'circular' | 'non-serializable' | 'too-large' | 'sensitive';
  
  /** Description of the issue */
  message: string;
  
  /** Severity level */
  severity: 'error' | 'warning';
}

export interface ContextSerializerOptions {
  /** Artifact store for non-JSON data */
  artifactStore?: ArtifactStore;
  
  /** Data protection policy for encryption/redaction */
  dataProtection?: DataProtectionPolicy;
  
  /** Maximum size for inline values (bytes) */
  maxInlineSize?: number;
  
  /** Whether to extract Buffers to artifacts */
  extractBuffers?: boolean;
  
  /** Whether to validate before serialization */
  validate?: boolean;
}

/**
 * Context serializer with artifact extraction and data protection.
 * 
 * @example
 * ```typescript
 * const serializer = new ContextSerializer({
 *   artifactStore: new FilesystemArtifactStore(),
 *   maxInlineSize: 1024 * 100 // 100KB
 * });
 * 
 * // Serialize context
 * const json = await serializer.serialize(ctx);
 * 
 * // Deserialize context
 * const ctx = await serializer.deserialize(json);
 * ```
 */
export class ContextSerializer<TCtx extends Ctx = Ctx> {
  private readonly artifactStore?: ArtifactStore;
  private readonly dataProtection?: DataProtectionPolicy;
  private readonly maxInlineSize: number;
  private readonly extractBuffers: boolean;
  private readonly validateBeforeSerialize: boolean;

  constructor(options: ContextSerializerOptions = {}) {
    this.artifactStore = options.artifactStore;
    this.dataProtection = options.dataProtection;
    this.maxInlineSize = options.maxInlineSize ?? 1024 * 100; // 100KB default
    this.extractBuffers = options.extractBuffers ?? true;
    this.validateBeforeSerialize = options.validate ?? true;
  }

  /**
   * Serialize context to JSON string.
   * Extracts large/non-JSON data to artifact store.
   * Applies data protection hooks if configured.
   */
  async serialize(ctx: TCtx): Promise<string> {
    // Validate if enabled
    if (this.validateBeforeSerialize) {
      const report = this.validate(ctx);
      if (!report.valid) {
        const errors = report.issues.filter(i => i.severity === 'error');
        throw new Error(`Context serialization failed: ${errors.map(e => e.message).join(', ')}`);
      }
    }

    // Clone context to avoid mutations
    let serializable = this.deepClone(ctx);

    // Extract artifacts if store is available
    if (this.artifactStore && this.extractBuffers) {
      serializable = await this.extractArtifacts(serializable);
    }

    // Apply data protection hooks (encryption/redaction)
    if (this.dataProtection?.beforeSnapshotSave) {
      serializable = await this.dataProtection.beforeSnapshotSave(serializable);
    }

    // Serialize to JSON
    return JSON.stringify(serializable, this.replacer.bind(this), 2);
  }

  /**
   * Deserialize context from JSON string.
   * Loads artifacts from artifact store.
   * Applies data protection hooks if configured.
   */
  async deserialize(json: string): Promise<TCtx> {
    // Parse JSON
    let ctx = JSON.parse(json, this.reviver.bind(this)) as TCtx;

    // Apply data protection hooks (decryption)
    if (this.dataProtection?.afterSnapshotLoad) {
      ctx = await this.dataProtection.afterSnapshotLoad(ctx as Ctx) as TCtx;
    }

    // Load artifacts if store is available
    if (this.artifactStore && ctx.artifacts) {
      ctx = await this.loadArtifacts(ctx);
    }

    return ctx;
  }

  /**
   * Validate context for serialization issues.
   * Checks for circular references, non-serializable values, etc.
   */
  validate(ctx: TCtx): SerializationReport {
    const issues: SerializationIssue[] = [];
    const seen = new WeakSet();
    let estimatedSize = 0;
    let artifactCount = 0;

    const checkValue = (value: unknown, path: string): void => {
      if (value === null || value === undefined) {
        return;
      }

      // Check for circular references
      if (typeof value === 'object') {
        if (seen.has(value as object)) {
          issues.push({
            path,
            type: 'circular',
            message: `Circular reference detected at ${path}`,
            severity: 'error'
          });
          return;
        }
        seen.add(value as object);
      }

      // Check for non-serializable types
      if (typeof value === 'function') {
        issues.push({
          path,
          type: 'non-serializable',
          message: `Function found at ${path} (not serializable)`,
          severity: 'error'
        });
        return;
      }

      if (typeof value === 'symbol') {
        issues.push({
          path,
          type: 'non-serializable',
          message: `Symbol found at ${path} (not serializable)`,
          severity: 'error'
        });
        return;
      }

      // Check for Buffers (should be extracted to artifacts)
      if (Buffer.isBuffer(value)) {
        artifactCount++;
        if (!this.artifactStore) {
          issues.push({
            path,
            type: 'non-serializable',
            message: `Buffer found at ${path} but no artifact store configured`,
            severity: 'warning'
          });
        }
        return;
      }

      // Check for large strings
      if (typeof value === 'string') {
        const size = Buffer.byteLength(value, 'utf8');
        estimatedSize += size;
        
        if (size > this.maxInlineSize) {
          issues.push({
            path,
            type: 'too-large',
            message: `Large string at ${path} (${size} bytes, consider extracting to artifact)`,
            severity: 'warning'
          });
        }
        return;
      }

      // Recursively check objects and arrays
      if (typeof value === 'object') {
        if (Array.isArray(value)) {
          value.forEach((item, index) => checkValue(item, `${path}[${index}]`));
        } else {
          Object.entries(value).forEach(([key, val]) => checkValue(val, `${path}.${key}`));
        }
      }
    };

    checkValue(ctx, 'ctx');

    return {
      valid: issues.filter(i => i.severity === 'error').length === 0,
      issues,
      estimatedSize,
      artifactCount
    };
  }

  /**
   * Extract large/non-JSON values to artifact store
   */
  private async extractArtifacts(ctx: TCtx): Promise<TCtx> {
    if (!this.artifactStore) return ctx;

    const artifacts: Record<string, string> = { ...ctx.artifacts };
    
    const processValue = async (value: unknown, path: string): Promise<unknown> => {
      if (value === null || value === undefined) {
        return value;
      }

      // Extract Buffers
      if (Buffer.isBuffer(value) && this.artifactStore) {
        const artifactId = await this.artifactStore.save(value);
        artifacts[path] = artifactId;
        return { __artifact: artifactId };
      }

      // Extract large strings
      if (typeof value === 'string' && Buffer.byteLength(value, 'utf8') > this.maxInlineSize && this.artifactStore) {
        const artifactId = await this.artifactStore.save(Buffer.from(value, 'utf8'));
        artifacts[path] = artifactId;
        return { __artifact: artifactId };
      }

      // Preserve Date objects (will be handled by replacer during JSON.stringify)
      if (value instanceof Date) {
        return value;
      }

      // Recursively process objects and arrays
      if (typeof value === 'object') {
        if (Array.isArray(value)) {
          return Promise.all(value.map((item, index) => processValue(item, `${path}[${index}]`)));
        } else {
          const processed: Record<string, unknown> = {};
          for (const [key, val] of Object.entries(value)) {
            processed[key] = await processValue(val, `${path}.${key}`);
          }
          return processed;
        }
      }

      return value;
    };

    const processed = await processValue(ctx, 'ctx');
    return { ...(processed as object), artifacts } as TCtx;
  }

  /**
   * Load artifacts from artifact store
   */
  private async loadArtifacts(ctx: TCtx): Promise<TCtx> {
    if (!this.artifactStore) return ctx;

    const loadValue = async (value: unknown): Promise<unknown> => {
      if (value === null || value === undefined) {
        return value;
      }

      // Check for artifact references
      if (typeof value === 'object' && !Array.isArray(value) && '__artifact' in value && this.artifactStore) {
        const artifactId = (value as { __artifact: string }).__artifact;
        return await this.artifactStore.load(artifactId);
      }

      // Recursively load from objects and arrays
      if (typeof value === 'object') {
        if (Array.isArray(value)) {
          return Promise.all(value.map(loadValue));
        } else {
          const loaded: Record<string, unknown> = {};
          for (const [key, val] of Object.entries(value)) {
            loaded[key] = await loadValue(val);
          }
          return loaded;
        }
      }

      return value;
    };

    return await loadValue(ctx) as TCtx;
  }

  /**
   * Deep clone an object
   */
  private deepClone(obj: unknown): unknown {
    if (obj === null || typeof obj !== 'object') {
      return obj;
    }

    if (Array.isArray(obj)) {
      return obj.map(item => this.deepClone(item));
    }

    if (Buffer.isBuffer(obj)) {
      return Buffer.from(obj);
    }

    // Preserve Date objects
    if (obj instanceof Date) {
      return new Date(obj);
    }

    const cloned: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(obj)) {
      cloned[key] = this.deepClone(value);
    }
    return cloned;
  }

  /**
   * JSON replacer function
   */
  private replacer(key: string, value: unknown): unknown {
    // Handle special types
    if (Buffer.isBuffer(value)) {
      return { __buffer: value.toString('base64') };
    }

    if (value instanceof Date) {
      return { __date: value.toISOString() };
    }

    return value;
  }

  /**
   * JSON reviver function
   */
  private reviver(key: string, value: unknown): unknown {
    // Restore special types
    if (typeof value === 'object' && value !== null) {
      if ('__buffer' in value) {
        return Buffer.from((value as { __buffer: string }).__buffer, 'base64');
      }

      if ('__date' in value) {
        return new Date((value as { __date: string }).__date);
      }
    }

    return value;
  }
}
