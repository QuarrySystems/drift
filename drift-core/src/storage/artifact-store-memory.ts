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
 * In-Memory Artifact Store Implementation
 * 
 * Stores artifacts in memory using a Map.
 * Suitable for testing and development only - data is lost on process restart.
 */

import { randomUUID } from 'crypto';
import type { ArtifactStore } from '@quarry-systems/drift-contracts';

/**
 * In-memory artifact store implementation.
 * 
 * Artifacts are stored in a Map with UUIDs as keys.
 * Data is lost when the process exits.
 * 
 * @example
 * ```typescript
 * const store = new InMemoryArtifactStore();
 * 
 * // Store a buffer
 * const id = await store.save(Buffer.from('data'));
 * 
 * // Load it back
 * const data = await store.load(id);
 * 
 * // Clear all artifacts
 * store.clear();
 * ```
 */
export class InMemoryArtifactStore implements ArtifactStore {
  private readonly artifacts = new Map<string, Buffer | unknown>();

  /**
   * Save an artifact and return its unique identifier
   */
  async save(artifact: Buffer | NodeJS.ReadableStream | unknown): Promise<string> {
    const id = randomUUID();
    
    // Store as-is (no serialization needed for in-memory)
    this.artifacts.set(id, artifact);
    
    return id;
  }

  /**
   * Load an artifact by its identifier
   */
  async load(ref: string): Promise<Buffer | unknown | null> {
    return this.artifacts.get(ref) ?? null;
  }

  /**
   * Delete an artifact by its identifier
   */
  async delete(ref: string): Promise<void> {
    this.artifacts.delete(ref);
  }

  /**
   * Check if an artifact exists
   */
  async exists(ref: string): Promise<boolean> {
    return this.artifacts.has(ref);
  }

  /**
   * Get the number of stored artifacts
   */
  size(): number {
    return this.artifacts.size;
  }

  /**
   * Clear all artifacts (useful for testing)
   */
  clear(): void {
    this.artifacts.clear();
  }

  /**
   * Get all artifact IDs (useful for debugging)
   */
  listIds(): string[] {
    return Array.from(this.artifacts.keys());
  }
}
