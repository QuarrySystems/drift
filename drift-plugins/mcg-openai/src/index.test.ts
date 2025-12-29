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

import { describe, it, expect, vi } from 'vitest';
import {
  gpt4o,
  gpt4oMini,
  gpt4Turbo,
  gpt35Turbo,
  openaiChat,
  embeddingSmall,
  embeddingLarge,
} from './index';

describe('mcg-openai helpers', () => {
  describe('gpt4o', () => {
    it('should create GPT-4o config', () => {
      const config = gpt4o();
      
      expect(config.provider).toBe('openai');
      expect(config.model).toBe('gpt-4o');
    });

    it('should merge options', () => {
      const config = gpt4o({
        systemPrompt: 'You are helpful.',
        temperature: 0.5,
      });
      
      expect(config.model).toBe('gpt-4o');
      expect(config.systemPrompt).toBe('You are helpful.');
      expect(config.temperature).toBe(0.5);
    });
  });

  describe('gpt4oMini', () => {
    it('should create GPT-4o-mini config', () => {
      const config = gpt4oMini();
      
      expect(config.provider).toBe('openai');
      expect(config.model).toBe('gpt-4o-mini');
    });

    it('should merge options', () => {
      const config = gpt4oMini({
        userPrompt: 'Hello!',
        maxTokens: 100,
      });
      
      expect(config.userPrompt).toBe('Hello!');
      expect(config.maxTokens).toBe(100);
    });
  });

  describe('gpt4Turbo', () => {
    it('should create GPT-4-turbo config', () => {
      const config = gpt4Turbo();
      
      expect(config.provider).toBe('openai');
      expect(config.model).toBe('gpt-4-turbo');
    });
  });

  describe('gpt35Turbo', () => {
    it('should create GPT-3.5-turbo config', () => {
      const config = gpt35Turbo();
      
      expect(config.provider).toBe('openai');
      expect(config.model).toBe('gpt-3.5-turbo');
    });
  });

  describe('openaiChat', () => {
    it('should create config with custom model', () => {
      const config = openaiChat('gpt-4o-2024-08-06');
      
      expect(config.provider).toBe('openai');
      expect(config.model).toBe('gpt-4o-2024-08-06');
    });

    it('should merge options', () => {
      const config = openaiChat('gpt-4o-2024-08-06', {
        temperature: 0.8,
      });
      
      expect(config.temperature).toBe(0.8);
    });
  });

  describe('embeddingSmall', () => {
    it('should create text-embedding-3-small config', () => {
      const config = embeddingSmall();
      
      expect(config.model).toBe('text-embedding-3-small');
    });

    it('should allow custom dimensions', () => {
      const config = embeddingSmall({ dimensions: 512 });
      
      expect(config.dimensions).toBe(512);
    });
  });

  describe('embeddingLarge', () => {
    it('should create text-embedding-3-large config', () => {
      const config = embeddingLarge();
      
      expect(config.model).toBe('text-embedding-3-large');
    });

    it('should allow custom dimensions', () => {
      const config = embeddingLarge({ dimensions: 1024 });
      
      expect(config.dimensions).toBe(1024);
    });
  });

  describe('integration with core helpers', () => {
    it('should work with withJsonSchema from core', async () => {
      const { withJsonSchema } = await import('@quarry-systems/drift-ai-core');
      
      const config = withJsonSchema(
        gpt4oMini({ userPrompt: 'Extract info' }),
        'UserInfo',
        {
          type: 'object',
          properties: { name: { type: 'string' } },
          required: ['name'],
        }
      );
      
      expect(config.model).toBe('gpt-4o-mini');
      // Provider-agnostic format - no json_schema wrapper
      expect(config.responseFormat).toEqual({
        type: 'json_schema',
        name: 'UserInfo',
        schema: {
          type: 'object',
          properties: { name: { type: 'string' } },
          required: ['name'],
        },
        strict: true,
      });
    });

    it('should work with temperature presets from core', async () => {
      const { creative, precise } = await import('@quarry-systems/drift-ai-core');
      
      const creativeConfig = creative(gpt4o());
      const preciseConfig = precise(gpt4o());
      
      expect(creativeConfig.temperature).toBe(1.0);
      expect(preciseConfig.temperature).toBe(0.2);
    });
  });
});
