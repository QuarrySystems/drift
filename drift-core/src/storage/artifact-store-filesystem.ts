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
 * Filesystem Artifact Store Implementation
 * 
 * Stores artifacts as files in a directory structure.
 * Suitable for local development and single-machine deployments.
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import { createHash, randomUUID } from 'crypto';
import type { ArtifactStore } from '@quarry-systems/drift-contracts';

export interface FilesystemArtifactStoreOptions {
  /**
   * Base directory for artifact storage
   * @default './artifacts'
   */
  baseDir?: string;
  
  /**
   * Whether to organize artifacts in subdirectories by first 2 chars of ID
   * Improves filesystem performance with many artifacts
   * @default true
   */
  useSubdirectories?: boolean;
  
  /**
   * Whether to compress artifacts (gzip)
   * @default false
   */
  compress?: boolean;
}

/**
 * Filesystem-based artifact store implementation.
 * 
 * Artifacts are stored as files with UUIDs as filenames.
 * Optionally organized into subdirectories for better filesystem performance.
 * 
 * @example
 * ```typescript
 * const store = new FilesystemArtifactStore({
 *   baseDir: './data/artifacts',
 *   useSubdirectories: true
 * });
 * 
 * // Store a buffer
 * const id = await store.save(Buffer.from('data'));
 * 
 * // Load it back
 * const data = await store.load(id);
 * ```
 */
export class FilesystemArtifactStore implements ArtifactStore {
  private readonly baseDir: string;
  private readonly useSubdirectories: boolean;
  private readonly compress: boolean;
  private initialized = false;

  constructor(options: FilesystemArtifactStoreOptions = {}) {
    this.baseDir = options.baseDir ?? './artifacts';
    this.useSubdirectories = options.useSubdirectories ?? true;
    this.compress = options.compress ?? false;
  }

  /**
   * Ensure base directory exists
   */
  private async ensureInitialized(): Promise<void> {
    if (this.initialized) return;
    
    await fs.mkdir(this.baseDir, { recursive: true });
    this.initialized = true;
  }

  /**
   * Get file path for an artifact ID
   */
  private getFilePath(id: string): string {
    if (this.useSubdirectories) {
      // Use first 2 chars as subdirectory (e.g., 'ab/abcd1234...')
      const subdir = id.substring(0, 2);
      return path.join(this.baseDir, subdir, id);
    }
    return path.join(this.baseDir, id);
  }

  /**
   * Ensure subdirectory exists for an artifact ID
   */
  private async ensureSubdirectory(id: string): Promise<void> {
    if (!this.useSubdirectories) return;
    
    const subdir = id.substring(0, 2);
    const subdirPath = path.join(this.baseDir, subdir);
    await fs.mkdir(subdirPath, { recursive: true });
  }

  /**
   * Serialize artifact to buffer
   */
  private async serializeArtifact(artifact: unknown): Promise<Buffer> {
    if (Buffer.isBuffer(artifact)) {
      return artifact;
    }
    
    // For streams, we'd need to consume them - not implemented yet
    // For now, serialize as JSON
    const json = JSON.stringify(artifact);
    return Buffer.from(json, 'utf-8');
  }

  /**
   * Save an artifact and return its unique identifier
   */
  async save(artifact: Buffer | NodeJS.ReadableStream | unknown): Promise<string> {
    await this.ensureInitialized();
    
    const id = randomUUID();
    await this.ensureSubdirectory(id);
    
    const filePath = this.getFilePath(id);
    const buffer = await this.serializeArtifact(artifact);
    
    // TODO: Add compression support if this.compress is true
    await fs.writeFile(filePath, buffer);
    
    return id;
  }

  /**
   * Load an artifact by its identifier
   */
  async load(ref: string): Promise<Buffer | unknown | null> {
    await this.ensureInitialized();
    
    const filePath = this.getFilePath(ref);
    
    try {
      const buffer = await fs.readFile(filePath);
      
      // TODO: Add decompression support if this.compress is true
      
      // Try to parse as JSON, if it fails return raw buffer
      try {
        const json = buffer.toString('utf-8');
        return JSON.parse(json);
      } catch {
        return buffer;
      }
    } catch (error) {
      if (error instanceof Error && 'code' in error && (error as NodeJS.ErrnoException).code === 'ENOENT') {
        return null;
      }
      throw error;
    }
  }

  /**
   * Delete an artifact by its identifier
   */
  async delete(ref: string): Promise<void> {
    await this.ensureInitialized();
    
    const filePath = this.getFilePath(ref);
    
    try {
      await fs.unlink(filePath);
    } catch (error) {
      if (error instanceof Error && 'code' in error && (error as NodeJS.ErrnoException).code === 'ENOENT') {
        // Already deleted, ignore
        return;
      }
      throw error;
    }
  }

  /**
   * Check if an artifact exists
   */
  async exists(ref: string): Promise<boolean> {
    await this.ensureInitialized();
    
    const filePath = this.getFilePath(ref);
    
    try {
      await fs.access(filePath);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Get artifact metadata (size, checksum)
   */
  async getMetadata(ref: string): Promise<{ size: number; checksum: string } | null> {
    await this.ensureInitialized();
    
    const filePath = this.getFilePath(ref);
    
    try {
      const stats = await fs.stat(filePath);
      const buffer = await fs.readFile(filePath);
      const checksum = createHash('sha256').update(buffer).digest('hex');
      
      return {
        size: stats.size,
        checksum
      };
    } catch (error) {
      if (error instanceof Error && 'code' in error && (error as NodeJS.ErrnoException).code === 'ENOENT') {
        return null;
      }
      throw error;
    }
  }

  /**
   * Clean up old artifacts (for maintenance)
   */
  async cleanup(olderThanMs: number): Promise<number> {
    await this.ensureInitialized();
    
    let deleted = 0;
    const cutoffTime = Date.now() - olderThanMs;
    
    const processDir = async (dirPath: string): Promise<void> => {
      const entries = await fs.readdir(dirPath, { withFileTypes: true });
      
      for (const entry of entries) {
        const fullPath = path.join(dirPath, entry.name);
        
        if (entry.isDirectory()) {
          await processDir(fullPath);
        } else if (entry.isFile()) {
          const stats = await fs.stat(fullPath);
          if (stats.mtimeMs < cutoffTime) {
            await fs.unlink(fullPath);
            deleted++;
          }
        }
      }
    };
    
    await processDir(this.baseDir);
    return deleted;
  }
}
