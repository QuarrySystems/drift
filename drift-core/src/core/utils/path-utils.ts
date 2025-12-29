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
 * Path Utilities
 * 
 * Helper functions for getting and setting nested object values.
 */

// ============================================================================
// Nested Value Access
// ============================================================================

/**
 * Get a nested value from an object using dot notation
 * 
 * @param obj - Object to get value from
 * @param path - Dot-separated path (e.g., 'user.profile.name')
 * @returns Value at path, or undefined if not found
 * 
 * @example
 * ```ts
 * const obj = { user: { profile: { name: 'Alice' } } };
 * getNestedValue(obj, 'user.profile.name'); // 'Alice'
 * ```
 */
export function getNestedValue(obj: any, path: string): any {
  if (!obj || !path) return undefined;
  
  const keys = path.split('.');
  let current = obj;
  
  for (const key of keys) {
    if (current == null || typeof current !== 'object') {
      return undefined;
    }
    current = current[key];
  }
  
  return current;
}

/**
 * Set a nested value in an object using dot notation (mutates object)
 * 
 * @param obj - Object to set value in
 * @param path - Dot-separated path (e.g., 'user.profile.name')
 * @param value - Value to set
 * 
 * @example
 * ```ts
 * const obj = {};
 * setNestedValue(obj, 'user.profile.name', 'Alice');
 * // obj is now { user: { profile: { name: 'Alice' } } }
 * ```
 */
export function setNestedValue(obj: any, path: string, value: any): void {
  if (!obj || !path) return;
  
  const keys = path.split('.');
  let current = obj;
  
  for (let i = 0; i < keys.length - 1; i++) {
    const key = keys[i];
    if (!(key in current) || typeof current[key] !== 'object') {
      current[key] = {};
    }
    current = current[key];
  }
  
  current[keys[keys.length - 1]] = value;
}
