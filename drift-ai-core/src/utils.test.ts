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
import {
  resolveTemplate,
  getNestedValue,
  setNestedValue,
  buildMessages,
  sleep,
  executeWithRetry,
  executeWithTimeout,
  resolveApiKey,
  safeJsonParse,
  extractJson,
} from './utils';

describe('utils', () => {
  describe('getNestedValue', () => {
    it('should get simple nested values', () => {
      const obj = { user: { name: 'Alice' } };
      expect(getNestedValue(obj, 'user.name')).toBe('Alice');
    });

    it('should get deeply nested values', () => {
      const obj = { a: { b: { c: 'deep' } } };
      expect(getNestedValue(obj, 'a.b.c')).toBe('deep');
    });

    it('should return undefined for missing paths', () => {
      const obj = { user: { name: 'Alice' } };
      expect(getNestedValue(obj, 'user.email')).toBeUndefined();
    });

    it('should handle null/undefined', () => {
      expect(getNestedValue(null, 'any')).toBeUndefined();
      expect(getNestedValue(undefined, 'any')).toBeUndefined();
    });
  });

  describe('setNestedValue', () => {
    it('should set simple nested values', () => {
      const obj: any = {};
      setNestedValue(obj, 'user.name', 'Alice');
      expect(obj.user.name).toBe('Alice');
    });

    it('should create intermediate objects', () => {
      const obj: any = {};
      setNestedValue(obj, 'a.b.c', 'value');
      expect(obj.a.b.c).toBe('value');
    });

    it('should overwrite existing values', () => {
      const obj = { user: { name: 'Alice' } };
      setNestedValue(obj, 'user.name', 'Bob');
      expect(obj.user.name).toBe('Bob');
    });
  });

  describe('resolveTemplate', () => {
    it('should resolve simple templates', () => {
      const ctx = { data: { name: 'Alice' } } as any;
      expect(resolveTemplate('Hello ${data.name}', ctx)).toBe('Hello Alice');
    });

    it('should resolve multiple variables', () => {
      const ctx = { data: { first: 'Alice', last: 'Smith' } } as any;
      expect(resolveTemplate('${data.first} ${data.last}', ctx)).toBe('Alice Smith');
    });

    it('should handle missing values', () => {
      const ctx = { data: {} } as any;
      expect(resolveTemplate('Hello ${data.name}', ctx)).toBe('Hello ');
    });

    it('should return original string without templates', () => {
      const ctx = { data: {} } as any;
      expect(resolveTemplate('No templates here', ctx)).toBe('No templates here');
    });
  });

  describe('buildMessages', () => {
    it('should build messages with systemPrompt and userPrompt', () => {
      const config = {
        model: 'gpt-4o',
        systemPrompt: 'You are helpful.',
        userPrompt: 'Hello!',
      };
      const ctx = { data: {} } as any;
      
      const messages = buildMessages(config, ctx);
      
      expect(messages).toHaveLength(2);
      expect(messages[0]).toEqual({ role: 'system', content: 'You are helpful.' });
      expect(messages[1]).toEqual({ role: 'user', content: 'Hello!' });
    });

    it('should resolve templates in prompts', () => {
      const config = {
        model: 'gpt-4o',
        systemPrompt: 'Help ${data.userName}.',
        userPrompt: 'Query: ${data.query}',
      };
      const ctx = { data: { userName: 'Alice', query: 'test' } } as any;
      
      const messages = buildMessages(config, ctx);
      
      expect(messages[0].content).toBe('Help Alice.');
      expect(messages[1].content).toBe('Query: test');
    });

    it('should get userPrompt from path', () => {
      const config = {
        model: 'gpt-4o',
        userPromptPath: 'data.input',
      };
      const ctx = { data: { input: 'User input here' } } as any;
      
      const messages = buildMessages(config, ctx);
      
      expect(messages).toHaveLength(1);
      expect(messages[0]).toEqual({ role: 'user', content: 'User input here' });
    });

    it('should include explicit messages', () => {
      const config = {
        model: 'gpt-4o',
        messages: [
          { role: 'user' as const, content: 'First message' },
          { role: 'assistant' as const, content: 'Response' },
        ],
        userPrompt: 'Follow up',
      };
      const ctx = { data: {} } as any;
      
      const messages = buildMessages(config, ctx);
      
      expect(messages).toHaveLength(3);
      expect(messages[2].content).toBe('Follow up');
    });
  });

  describe('sleep', () => {
    it('should delay for specified time', async () => {
      const start = Date.now();
      await sleep(50);
      const elapsed = Date.now() - start;
      expect(elapsed).toBeGreaterThanOrEqual(45);
    });
  });

  describe('executeWithRetry', () => {
    it('should return result on success', async () => {
      const fn = async () => 'success';
      const { result, attempts } = await executeWithRetry(fn);
      
      expect(result).toBe('success');
      expect(attempts).toBe(1);
    });

    it('should retry on failure', async () => {
      let callCount = 0;
      const fn = async () => {
        callCount++;
        if (callCount < 3) throw new Error('fail');
        return 'success';
      };
      
      const { result, attempts } = await executeWithRetry(fn, { retries: 3, retryDelayMs: 10 });
      
      expect(result).toBe('success');
      expect(attempts).toBe(3);
    });

    it('should throw after max retries', async () => {
      const fn = async () => { throw new Error('always fails'); };
      
      await expect(executeWithRetry(fn, { retries: 2, retryDelayMs: 10 }))
        .rejects.toThrow('always fails');
    });

    it('should respect shouldRetry predicate', async () => {
      let callCount = 0;
      const fn = async () => {
        callCount++;
        throw new Error('fail');
      };
      
      await expect(executeWithRetry(fn, {
        retries: 5,
        retryDelayMs: 10,
        shouldRetry: () => false,
      })).rejects.toThrow();
      
      expect(callCount).toBe(1);
    });
  });

  describe('executeWithTimeout', () => {
    it('should return result before timeout', async () => {
      const promise = Promise.resolve('fast');
      const result = await executeWithTimeout(promise, 1000);
      expect(result).toBe('fast');
    });

    it('should throw on timeout', async () => {
      const promise = new Promise(resolve => setTimeout(() => resolve('slow'), 200));
      
      await expect(executeWithTimeout(promise, 50, 'Timed out'))
        .rejects.toThrow('Timed out');
    });
  });

  describe('resolveApiKey', () => {
    it('should return direct apiKey', () => {
      const config = { apiKey: 'sk-test' };
      const ctx = { data: {} } as any;
      
      expect(resolveApiKey(config, ctx)).toBe('sk-test');
    });

    it('should resolve apiKey from context path', () => {
      const config = { apiKeyPath: 'global.openaiKey' };
      const ctx = { global: { openaiKey: 'sk-from-ctx' }, data: {} } as any;
      
      expect(resolveApiKey(config, ctx)).toBe('sk-from-ctx');
    });

    it('should fall back to environment variable', () => {
      const originalEnv = process.env.TEST_API_KEY;
      process.env.TEST_API_KEY = 'sk-from-env';
      
      const config = {};
      const ctx = { data: {} } as any;
      
      expect(resolveApiKey(config, ctx, 'TEST_API_KEY')).toBe('sk-from-env');
      
      if (originalEnv) {
        process.env.TEST_API_KEY = originalEnv;
      } else {
        delete process.env.TEST_API_KEY;
      }
    });
  });

  describe('safeJsonParse', () => {
    it('should parse valid JSON', () => {
      expect(safeJsonParse('{"a": 1}')).toEqual({ a: 1 });
      expect(safeJsonParse('[1, 2, 3]')).toEqual([1, 2, 3]);
    });

    it('should return undefined for invalid JSON', () => {
      expect(safeJsonParse('not json')).toBeUndefined();
      expect(safeJsonParse('{invalid}')).toBeUndefined();
    });
  });

  describe('extractJson', () => {
    it('should extract direct JSON', () => {
      expect(extractJson('{"key": "value"}')).toEqual({ key: 'value' });
    });

    it('should extract JSON from markdown code block', () => {
      const text = 'Here is the result:\n```json\n{"key": "value"}\n```';
      expect(extractJson(text)).toEqual({ key: 'value' });
    });

    it('should extract JSON object from text', () => {
      const text = 'The answer is {"result": 42} as expected.';
      expect(extractJson(text)).toEqual({ result: 42 });
    });

    it('should return undefined for no JSON', () => {
      expect(extractJson('No JSON here')).toBeUndefined();
    });
  });
});
