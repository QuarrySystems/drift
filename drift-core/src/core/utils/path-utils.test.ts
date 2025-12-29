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
import { getNestedValue, setNestedValue } from './path-utils';

describe('path-utils', () => {
  describe('getNestedValue', () => {
    it('should get a simple nested value', () => {
      const obj = { user: { name: 'Alice' } };
      expect(getNestedValue(obj, 'user.name')).toBe('Alice');
    });

    it('should get deeply nested values', () => {
      const obj = { a: { b: { c: { d: 'deep' } } } };
      expect(getNestedValue(obj, 'a.b.c.d')).toBe('deep');
    });

    it('should return undefined for non-existent paths', () => {
      const obj = { user: { name: 'Alice' } };
      expect(getNestedValue(obj, 'user.email')).toBeUndefined();
      expect(getNestedValue(obj, 'nonexistent.path')).toBeUndefined();
    });

    it('should return undefined for null/undefined objects', () => {
      expect(getNestedValue(null, 'any.path')).toBeUndefined();
      expect(getNestedValue(undefined, 'any.path')).toBeUndefined();
    });

    it('should return undefined for empty path', () => {
      const obj = { user: 'test' };
      expect(getNestedValue(obj, '')).toBeUndefined();
    });

    it('should handle arrays in path', () => {
      const obj = { users: [{ name: 'Alice' }, { name: 'Bob' }] };
      expect(getNestedValue(obj, 'users.0.name')).toBe('Alice');
      expect(getNestedValue(obj, 'users.1.name')).toBe('Bob');
    });

    it('should return primitive values at root level', () => {
      const obj = { count: 42, active: true, label: 'test' };
      expect(getNestedValue(obj, 'count')).toBe(42);
      expect(getNestedValue(obj, 'active')).toBe(true);
      expect(getNestedValue(obj, 'label')).toBe('test');
    });
  });

  describe('setNestedValue', () => {
    it('should set a simple nested value', () => {
      const obj: any = {};
      setNestedValue(obj, 'user.name', 'Alice');
      expect(obj.user.name).toBe('Alice');
    });

    it('should set deeply nested values', () => {
      const obj: any = {};
      setNestedValue(obj, 'a.b.c.d', 'deep');
      expect(obj.a.b.c.d).toBe('deep');
    });

    it('should overwrite existing values', () => {
      const obj = { user: { name: 'Alice' } };
      setNestedValue(obj, 'user.name', 'Bob');
      expect(obj.user.name).toBe('Bob');
    });

    it('should create intermediate objects', () => {
      const obj: any = { existing: 'value' };
      setNestedValue(obj, 'new.nested.path', 'created');
      expect(obj.new.nested.path).toBe('created');
      expect(obj.existing).toBe('value');
    });

    it('should handle null/undefined objects gracefully', () => {
      expect(() => setNestedValue(null, 'any.path', 'value')).not.toThrow();
      expect(() => setNestedValue(undefined, 'any.path', 'value')).not.toThrow();
    });

    it('should handle empty path gracefully', () => {
      const obj = { user: 'test' };
      expect(() => setNestedValue(obj, '', 'value')).not.toThrow();
    });

    it('should set values of different types', () => {
      const obj: any = {};
      setNestedValue(obj, 'number', 42);
      setNestedValue(obj, 'boolean', true);
      setNestedValue(obj, 'array', [1, 2, 3]);
      setNestedValue(obj, 'object', { nested: 'value' });
      
      expect(obj.number).toBe(42);
      expect(obj.boolean).toBe(true);
      expect(obj.array).toEqual([1, 2, 3]);
      expect(obj.object).toEqual({ nested: 'value' });
    });
  });
});
