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
 * Utility functions for graph building
 */

/**
 * Get nested value from object using dot notation
 * @param obj - Object to traverse
 * @param path - Dot-notation path (e.g., 'data.user.email')
 * @returns Value at path or undefined
 * @example
 * ```ts
 * const value = getNestedValue(ctx, 'data.user.email')
 * ```
 */
export function getNestedValue(obj: any, path: string): any {
  return path.split('.').reduce((curr, key) => curr?.[key], obj);
}

/**
 * Set nested value in object using dot notation
 * @param obj - Object to modify
 * @param path - Dot-notation path (e.g., 'data.user.email')
 * @param value - Value to set
 * @example
 * ```ts
 * setNestedValue(ctx, 'data.user.email', 'user@example.com')
 * ```
 */
export function setNestedValue(obj: any, path: string, value: any): void {
  const keys = path.split('.');
  const lastKey = keys.pop()!;
  const target = keys.reduce((curr, key) => {
    if (!(key in curr)) curr[key] = {};
    return curr[key];
  }, obj);
  target[lastKey] = value;
}

/**
 * Generate a random ID
 * @returns Random alphanumeric ID
 */
export function randomId(): string {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

/**
 * Validate that a value exists in a map, throw if not
 * @param map - Map to check
 * @param id - Key to look up
 * @param kind - Type name for error message
 * @returns Value from map
 * @throws Error if key not found
 */
export function mustGet<T>(map: Map<string, T>, id: string, kind: string): T {
  const value = map.get(id);
  if (!value) throw new Error(`${kind} not found: ${id}`);
  return value;
}

/**
 * Deep clone an object (simple JSON-based implementation)
 * @param obj - Object to clone
 * @returns Cloned object
 */
export function deepClone<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj));
}

/**
 * Check if a value is a promise
 * @param value - Value to check
 * @returns True if value is a promise
 */
export function isPromise<T>(value: any): value is Promise<T> {
  return value && typeof value.then === 'function';
}
