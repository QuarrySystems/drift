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
 * Utility functions for the Manager system
 * 
 * This module contains pure utility functions used across the manager
 * and traverser implementations.
 */

import { propose } from "../core";
import { Env } from "./types";

/**
 * Default environment implementation using native JS functions
 */
export const defaultEnv: Env = {
  now: () => Date.now(),
  uid: () => Math.random().toString(36).slice(2) + Date.now().toString(36),
};

/**
 * Deep clone an object via JSON serialization
 * @param value - Value to clone
 * @returns Cloned value
 */
export function toPlain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value));
}

/**
 * Stable sort by priority (higher priority first)
 * Maintains original order for items with equal priority
 * 
 * @param items - Array of items with optional priority
 * @returns Sorted array
 */
export function stableSortByPriority<T extends { priority?: number }>(items: T[] = []): T[] {
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => {
      const priorityDiff = (b.item.priority ?? 0) - (a.item.priority ?? 0);
      return priorityDiff !== 0 ? priorityDiff : a.index - b.index;
    })
    .map(wrapper => wrapper.item);
}

/**
 * Push a unique value to an array at a nested path, maintaining a maximum length
 * 
 * @param ctx - Context object
 * @param path - Dot-notation path to array
 * @param value - Value to add
 * @param bound - Maximum array length
 * @returns Updated context
 */
export function pushUniqBounded<TCtx>(
  ctx: TCtx,
  path: string,
  value: string,
  bound: number
): TCtx {
  const parts = path.split('.');
  let root: any = ctx as any;
  
  // Navigate to parent object
  for (let i = 0; i < parts.length - 1; i++) {
    root[parts[i]] = root[parts[i]] ?? {};
    root = root[parts[i]];
  }
  
  const leafKey = parts[parts.length - 1];
  const arr: string[] = Array.isArray(root[leafKey]) ? [...root[leafKey]] : [];
  
  // Add value if not already present
  if (!arr.includes(value)) {
    arr.push(value);
  }
  
  // Trim to bound (keep most recent)
  const sliced = arr.length > bound ? arr.slice(arr.length - bound) : arr;
  
  return propose(ctx as any, {
    op: 'set',
    path,
    value: sliced,
    ts: Date.now(),
    by: 'traverser'
  }) as TCtx;
}

/**
 * Sleep for a specified duration
 * 
 * @param ms - Milliseconds to sleep
 * @returns Promise that resolves after the duration
 */
export function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Create a timeout promise that rejects after a duration
 * 
 * @param ms - Milliseconds before timeout
 * @param message - Error message
 * @returns Promise that rejects after timeout
 */
export function timeout(ms: number, message: string = 'Operation timed out'): Promise<never> {
  return new Promise((_, reject) => {
    setTimeout(() => reject(new Error(message)), ms);
  });
}

/**
 * Race a promise against a timeout
 * 
 * @param promise - Promise to execute
 * @param timeoutMs - Timeout in milliseconds
 * @param timeoutMessage - Error message for timeout
 * @returns Result of promise or timeout error
 */
export async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  timeoutMessage?: string
): Promise<T> {
  return Promise.race([
    promise,
    timeout(timeoutMs, timeoutMessage)
  ]);
}

/**
 * Safely get a nested property value
 * 
 * @param obj - Object to query
 * @param path - Dot-notation path
 * @returns Value at path or undefined
 */
export function getNestedValue(obj: any, path: string): any {
  return path.split('.').reduce((current, key) => current?.[key], obj);
}

/**
 * Safely set a nested property value
 * 
 * @param obj - Object to modify
 * @param path - Dot-notation path
 * @param value - Value to set
 */
export function setNestedValue(obj: any, path: string, value: any): void {
  const parts = path.split('.');
  let current = obj;
  
  for (let i = 0; i < parts.length - 1; i++) {
    if (!(parts[i] in current)) {
      current[parts[i]] = {};
    }
    current = current[parts[i]];
  }
  
  current[parts[parts.length - 1]] = value;
}

/**
 * Generate a unique idempotency key
 * 
 * @param runId - Run identifier
 * @param step - Step number
 * @param nodeId - Node identifier
 * @param phase - Execution phase
 * @returns Idempotency key
 */
export function generateIdempotencyKey(
  runId: string,
  step: number,
  nodeId: string,
  phase: string
): string {
  return `${runId}:${step}:${nodeId}:${phase}`;
}
