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

import { Ctx } from "./types";

// event-bus.ts
type Handler<T> = { id: string; cb: (e: T, ctx: any) => Promise<void> | void; priority: number; once: boolean };

export class EventBus<TEvent extends { type: string }, G = unknown, I = unknown> {
  private map = new Map<string, Array<{
    id: string;
    cb: (e: TEvent, ctx: Ctx<G, I>) => void | Promise<void>;
    priority: number;
    once: boolean;
  }>>();

  on(type: TEvent['type'], cb: Handler<TEvent>['cb'], opts?: { id?: string; priority?: number; once?: boolean }) {
    const arr = this.map.get(type) ?? [];
    arr.push({ id: opts?.id ?? cryptoRandom(), cb, priority: opts?.priority ?? 0, once: !!opts?.once });
    arr.sort((a,b)=> (a.priority - b.priority));
    this.map.set(type, arr);
    return arr[arr.length - 1].id;
  }

  once(type: TEvent['type'], cb: Handler<TEvent>['cb'], opts?: { id?: string; priority?: number }) {
    return this.on(type, cb, { ...opts, once: true });
  }

  off(type: TEvent['type'], id: string) {
    const arr = this.map.get(type) ?? [];
    this.map.set(type, arr.filter(h => h.id !== id));
  }

  async emit(e: TEvent, ctx: any) {
    const arr = [...(this.map.get(e.type) ?? [])];
    for (const h of arr) {
      await h.cb(e, ctx);
      if (h.once) this.off(e.type, h.id);
    }
  }
}

const cryptoRandom = () => Math.random().toString(36).slice(2) + Date.now().toString(36);
