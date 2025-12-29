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

import { describe, it, expect } from 'vitest';
import { propose, commit } from './context-helpers';
import { Ctx, Patch, Event } from '../types';

function createBaseContext(overrides: Partial<Ctx> = {}): Ctx {
  return {
    global: {},
    injected: {},
    data: {},
    node: {},
    now: new Date(),
    version: 0,
    journal: [],
    events: [] as Event[],
    idempotency: {},
    ...overrides,
  } as Ctx;
}

function p(op: Patch['op'], path: string, value?: unknown): Patch {
  return { op, path, value, ts: Date.now(), by: 'test' };
}

describe('context-helpers', () => {
  describe('propose', () => {
    it('should add a patch to the journal', () => {
      const ctx = createBaseContext();
      const testPatch = p('set', 'data.value', 42);
      
      const result = propose(ctx, testPatch);
      
      expect(result.journal).toHaveLength(1);
      expect(result.journal[0].op).toBe('set');
      expect(result.journal[0].path).toBe('data.value');
      expect(result.journal[0].value).toBe(42);
    });

    it('should not mutate the original context', () => {
      const ctx = createBaseContext();
      const testPatch = p('set', 'data.value', 42);
      
      propose(ctx, testPatch);
      
      expect(ctx.journal).toHaveLength(0);
    });

    it('should append multiple patches', () => {
      let ctx = createBaseContext();
      
      ctx = propose(ctx, p('set', 'data.a', 1));
      ctx = propose(ctx, p('set', 'data.b', 2));
      ctx = propose(ctx, p('set', 'data.c', 3));
      
      expect(ctx.journal).toHaveLength(3);
    });
  });

  describe('commit', () => {
    it('should apply set patches', () => {
      let ctx = createBaseContext();
      ctx = propose(ctx, p('set', 'data.value', 42));
      
      const result = commit(ctx, 'test');
      
      expect(result.data.value).toBe(42);
      expect(result.journal).toHaveLength(0);
      expect(result.version).toBe(1);
    });

    it('should apply nested set patches', () => {
      let ctx = createBaseContext();
      ctx = propose(ctx, p('set', 'data.user.name', 'Alice'));
      
      const result = commit(ctx, 'test');
      
      expect((result.data as any).user.name).toBe('Alice');
    });

    it('should apply del patches', () => {
      let ctx = createBaseContext({ data: { toDelete: 'value', toKeep: 'kept' } });
      ctx = propose(ctx, p('del', 'data.toDelete'));
      
      const result = commit(ctx, 'test');
      
      expect(result.data.toDelete).toBeUndefined();
      expect(result.data.toKeep).toBe('kept');
    });

    it('should apply inc patches', () => {
      let ctx = createBaseContext({ data: { count: 10 } });
      ctx = propose(ctx, p('inc', 'data.count', 5));
      
      const result = commit(ctx, 'test');
      
      expect(result.data.count).toBe(15);
    });

    it('should apply inc patches to non-existent values', () => {
      let ctx = createBaseContext();
      ctx = propose(ctx, p('inc', 'data.newCount', 1));
      
      const result = commit(ctx, 'test');
      
      expect(result.data.newCount).toBe(1);
    });

    it('should apply push-uniq patches', () => {
      let ctx = createBaseContext({ data: { tags: ['a', 'b'] } });
      ctx = propose(ctx, p('push-uniq', 'data.tags', 'c'));
      
      const result = commit(ctx, 'test');
      
      expect(result.data.tags).toEqual(['a', 'b', 'c']);
    });

    it('should not duplicate values with push-uniq', () => {
      let ctx = createBaseContext({ data: { tags: ['a', 'b'] } });
      ctx = propose(ctx, p('push-uniq', 'data.tags', 'a'));
      
      const result = commit(ctx, 'test');
      
      expect(result.data.tags).toEqual(['a', 'b']);
    });

    it('should create array for push-uniq on non-array', () => {
      let ctx = createBaseContext();
      ctx = propose(ctx, p('push-uniq', 'data.newArray', 'first'));
      
      const result = commit(ctx, 'test');
      
      expect(result.data.newArray).toEqual(['first']);
    });

    it('should apply multiple patches in order', () => {
      let ctx = createBaseContext();
      ctx = propose(ctx, p('set', 'data.count', 0));
      ctx = propose(ctx, p('inc', 'data.count', 5));
      ctx = propose(ctx, p('inc', 'data.count', 3));
      
      const result = commit(ctx, 'test');
      
      expect(result.data.count).toBe(8);
    });

    it('should increment version on commit', () => {
      let ctx = createBaseContext({ version: 5 });
      ctx = propose(ctx, p('set', 'data.value', 1));
      
      const result = commit(ctx, 'test');
      
      expect(result.version).toBe(6);
    });

    it('should clear journal after commit', () => {
      let ctx = createBaseContext();
      ctx = propose(ctx, p('set', 'data.a', 1));
      ctx = propose(ctx, p('set', 'data.b', 2));
      
      const result = commit(ctx, 'test');
      
      expect(result.journal).toHaveLength(0);
    });
  });
});
