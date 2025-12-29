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
 * Context Helper Functions
 * 
 * Utilities for immutable context updates using the patch system.
 */

import { Ctx, Patch } from '../types';

// ============================================================================
// Context Update Helpers
// ============================================================================

/**
 * Propose a patch to the context (adds to journal)
 * 
 * @param ctx - Current context
 * @param p - Patch to propose
 * @returns New context with patch added to journal
 */
export function propose<TCtx extends Ctx>(ctx: TCtx, p: Patch): TCtx {
  return {
    ...ctx,
    journal: [...ctx.journal, p],
  };
}

/**
 * Commit all pending patches in the journal
 * 
 * @param ctx - Current context with pending patches
 * @param by - Who is committing the changes
 * @returns New context with patches applied and journal cleared
 */
export function commit<TCtx extends Ctx>(ctx: TCtx, by: string): TCtx {
  let next = {
    ...ctx,
    data: { ...ctx.data },
    node: { ...ctx.node },
  } as any;

  for (const p of ctx.journal) {
    if (p.op === 'set') setPath(next, p.path, p.value);
    else if (p.op === 'del') delPath(next, p.path);
    else if (p.op === 'inc') incPath(next, p.path, Number(p.value) || 1);
    else if (p.op === 'push-uniq') pushUniqPath(next, p.path, p.value);
  }

  return {
    ...next,
    version: ctx.version + 1,
    journal: [],
  };
}

// ============================================================================
// Internal Path Utilities
// ============================================================================

function setPath(obj: any, path: string, value: unknown) {
  const keys = path.split('.');
  let cur = obj;
  while (keys.length > 1) {
    const k = keys.shift()!;
    if (!(k in cur)) cur[k] = {};
    cur = cur[k];
  }
  cur[keys[0]] = value;
}

function delPath(obj: any, path: string) {
  const keys = path.split('.');
  let cur = obj;
  while (keys.length > 1) {
    const k = keys.shift()!;
    if (!(k in cur)) return;
    cur = cur[k];
  }
  delete cur[keys[0]];
}

function incPath(obj: any, path: string, delta: number) {
  const keys = path.split('.');
  let cur = obj;
  while (keys.length > 1) {
    const k = keys.shift()!;
    if (!(k in cur)) cur[k] = {};
    cur = cur[k];
  }
  const leaf = keys[0];
  cur[leaf] = (Number(cur[leaf]) || 0) + delta;
}

function pushUniqPath(obj: any, path: string, value: unknown) {
  const keys = path.split('.');
  let cur = obj;
  while (keys.length > 1) {
    const k = keys.shift()!;
    if (!(k in cur)) cur[k] = {};
    cur = cur[k];
  }
  const leaf = keys[0];
  if (!Array.isArray(cur[leaf])) cur[leaf] = [];
  if (!cur[leaf].includes(value)) cur[leaf].push(value);
}
