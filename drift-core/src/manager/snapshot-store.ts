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
 * Snapshot Store Implementations
 * 
 * This module provides storage implementations for run snapshots.
 * Includes in-memory store and base interfaces for custom implementations.
 */

import { SnapshotStore, RunSnapshot, UUID } from "./types";

/**
 * In-memory snapshot store
 * Suitable for development and testing, not for production
 */
export class InMemorySnapshotStore<TCtx> implements SnapshotStore<TCtx> {
  private current = new Map<UUID, RunSnapshot<TCtx>>();
  private logs = new Map<UUID, RunSnapshot<TCtx>[]>();

  /**
   * Save current snapshot (overwrites previous)
   */
  async saveCurrent(snap: RunSnapshot<TCtx>): Promise<void> {
    this.current.set(snap.runId, snap);
  }

  /**
   * Append snapshot to history
   */
  async appendHistory(snap: RunSnapshot<TCtx>): Promise<void> {
    const arr = this.logs.get(snap.runId) ?? [];
    arr.push(snap);
    this.logs.set(snap.runId, arr);
  }

  /**
   * Load current snapshot for a run
   */
  async load(runId: UUID): Promise<RunSnapshot<TCtx> | null> {
    return this.current.get(runId) ?? null;
  }

  /**
   * Get snapshot history for a run
   */
  async history(runId: UUID, limit: number = 50): Promise<RunSnapshot<TCtx>[]> {
    const arr = this.logs.get(runId) ?? [];
    return arr.slice(Math.max(0, arr.length - limit));
  }

  /**
   * Clear all data (useful for testing)
   */
  clear(): void {
    this.current.clear();
    this.logs.clear();
  }

  /**
   * Get all run IDs
   */
  getAllRunIds(): UUID[] {
    return Array.from(this.current.keys());
  }

  /**
   * Delete a specific run
   */
  delete(runId: UUID): void {
    this.current.delete(runId);
    this.logs.delete(runId);
  }
}

/**
 * Base class for custom snapshot store implementations
 * Provides common functionality and validation
 */
export abstract class BaseSnapshotStore<TCtx> implements SnapshotStore<TCtx> {
  /**
   * Validate snapshot before saving
   */
  protected validateSnapshot(snap: RunSnapshot<TCtx>): void {
    if (!snap.runId) {
      throw new Error('Snapshot must have a runId');
    }
    if (!snap.graphId) {
      throw new Error('Snapshot must have a graphId');
    }
    if (typeof snap.step !== 'number') {
      throw new Error('Snapshot must have a valid step number');
    }
    if (!snap.ctx) {
      throw new Error('Snapshot must have a context');
    }
  }

  abstract saveCurrent(snap: RunSnapshot<TCtx>): Promise<void> | void;
  abstract load(runId: UUID): Promise<RunSnapshot<TCtx> | null> | RunSnapshot<TCtx> | null;
  abstract history(runId: UUID, limit?: number): Promise<RunSnapshot<TCtx>[]> | RunSnapshot<TCtx>[];
  
  appendHistory?(snap: RunSnapshot<TCtx>): Promise<void> | void;
}

/**
 * Null snapshot store (no persistence)
 * Useful when snapshot storage is not needed
 */
export class NullSnapshotStore<TCtx> implements SnapshotStore<TCtx> {
  async saveCurrent(_snap: RunSnapshot<TCtx>): Promise<void> {
    // No-op
  }

  async load(_runId: UUID): Promise<RunSnapshot<TCtx> | null> {
    return null;
  }

  async history(_runId: UUID, _limit?: number): Promise<RunSnapshot<TCtx>[]> {
    return [];
  }
}

/**
 * Composite snapshot store
 * Writes to multiple stores, reads from primary
 */
export class CompositeSnapshotStore<TCtx> implements SnapshotStore<TCtx> {
  constructor(
    private primary: SnapshotStore<TCtx>,
    private secondaries: SnapshotStore<TCtx>[] = []
  ) {}

  async saveCurrent(snap: RunSnapshot<TCtx>): Promise<void> {
    await this.primary.saveCurrent(snap);
    await Promise.all(
      this.secondaries.map(store => store.saveCurrent(snap))
    );
  }

  async appendHistory(snap: RunSnapshot<TCtx>): Promise<void> {
    if (this.primary.appendHistory) {
      await this.primary.appendHistory(snap);
    }
    await Promise.all(
      this.secondaries
        .filter(store => store.appendHistory)
        .map(store => store.appendHistory!(snap))
    );
  }

  async load(runId: UUID): Promise<RunSnapshot<TCtx> | null> {
    return this.primary.load(runId);
  }

  async history(runId: UUID, limit?: number): Promise<RunSnapshot<TCtx>[]> {
    return this.primary.history(runId, limit);
  }
}
