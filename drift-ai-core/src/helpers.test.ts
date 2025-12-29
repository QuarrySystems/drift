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
  chatCompletion,
  prompt,
  promptFromPath,
  withSystemPrompt,
  withMessages,
  withTemperature,
  withMaxTokens,
  withRetry,
  withTimeout,
  withStorePath,
  creative,
  balanced,
  precise,
  deterministic,
  withJsonResponse,
  withJsonSchema,
  withTools,
  tool,
  withApiKey,
  withApiKeyPath,
  withBaseUrl,
} from './helpers';

describe('helpers', () => {
  describe('chatCompletion', () => {
    it('should create basic config', () => {
      const config = chatCompletion({ model: 'gpt-4o', userPrompt: 'Hello' });
      
      expect(config.model).toBe('gpt-4o');
      expect(config.userPrompt).toBe('Hello');
    });

    it('should pass through all config options', () => {
      const config = chatCompletion({ 
        model: 'gpt-4o',
        temperature: 0.5,
        maxTokens: 100,
      });
      expect(config.model).toBe('gpt-4o');
      expect(config.temperature).toBe(0.5);
      expect(config.maxTokens).toBe(100);
    });

    it('should allow custom provider', () => {
      const config = chatCompletion({ model: 'claude-3', provider: 'anthropic' });
      expect(config.provider).toBe('anthropic');
    });
  });

  describe('prompt', () => {
    it('should create config with model and userPrompt', () => {
      const config = prompt('gpt-4o', 'What is 2+2?');
      
      expect(config.model).toBe('gpt-4o');
      expect(config.userPrompt).toBe('What is 2+2?');
    });

    it('should include systemPrompt if provided', () => {
      const config = prompt('gpt-4o', 'What is 2+2?', 'You are a math tutor.');
      
      expect(config.systemPrompt).toBe('You are a math tutor.');
    });
  });

  describe('promptFromPath', () => {
    it('should create config with userPromptPath', () => {
      const config = promptFromPath('gpt-4o', 'data.userInput');
      
      expect(config.model).toBe('gpt-4o');
      expect(config.userPromptPath).toBe('data.userInput');
    });
  });

  describe('withSystemPrompt', () => {
    it('should add systemPrompt to config', () => {
      const base = chatCompletion({ model: 'gpt-4o' });
      const config = withSystemPrompt(base, 'You are helpful.');
      
      expect(config.systemPrompt).toBe('You are helpful.');
      expect(config.model).toBe('gpt-4o');
    });
  });

  describe('withMessages', () => {
    it('should add messages to config', () => {
      const base = chatCompletion({ model: 'gpt-4o' });
      const messages = [{ role: 'user' as const, content: 'Hi' }];
      const config = withMessages(base, messages);
      
      expect(config.messages).toEqual(messages);
    });
  });

  describe('temperature presets', () => {
    it('creative should set temperature to 1.0', () => {
      const config = creative(chatCompletion({ model: 'gpt-4o' }));
      expect(config.temperature).toBe(1.0);
    });

    it('balanced should set temperature to 0.7', () => {
      const config = balanced(chatCompletion({ model: 'gpt-4o' }));
      expect(config.temperature).toBe(0.7);
    });

    it('precise should set temperature to 0.2', () => {
      const config = precise(chatCompletion({ model: 'gpt-4o' }));
      expect(config.temperature).toBe(0.2);
    });

    it('deterministic should set temperature to 0', () => {
      const config = deterministic(chatCompletion({ model: 'gpt-4o' }));
      expect(config.temperature).toBe(0);
    });
  });

  describe('withTemperature', () => {
    it('should set custom temperature', () => {
      const config = withTemperature(chatCompletion({ model: 'gpt-4o' }), 0.5);
      expect(config.temperature).toBe(0.5);
    });
  });

  describe('withMaxTokens', () => {
    it('should set maxTokens', () => {
      const config = withMaxTokens(chatCompletion({ model: 'gpt-4o' }), 1000);
      expect(config.maxTokens).toBe(1000);
    });
  });

  describe('withRetry', () => {
    it('should set retry options', () => {
      const config = withRetry(chatCompletion({ model: 'gpt-4o' }), 5, 2000);
      
      expect(config.retries).toBe(5);
      expect(config.retryDelayMs).toBe(2000);
    });
  });

  describe('withTimeout', () => {
    it('should set timeout', () => {
      const config = withTimeout(chatCompletion({ model: 'gpt-4o' }), 30000);
      expect(config.timeoutMs).toBe(30000);
    });
  });

  describe('withStorePath', () => {
    it('should set responseStorePath', () => {
      const config = withStorePath(chatCompletion({ model: 'gpt-4o' }), 'data.result');
      expect(config.responseStorePath).toBe('data.result');
    });
  });

  describe('withJsonResponse', () => {
    it('should set json response format', () => {
      const config = withJsonResponse(chatCompletion({ model: 'gpt-4o' }));
      expect(config.responseFormat).toEqual({ type: 'json' });
    });
  });

  describe('withJsonSchema', () => {
    it('should set json_schema response format (provider-agnostic)', () => {
      const schema = {
        type: 'object',
        properties: { name: { type: 'string' } },
        required: ['name'],
      };
      const config = withJsonSchema(chatCompletion({ model: 'gpt-4o' }), 'Person', schema);
      
      // Provider-agnostic format - no json_schema wrapper
      expect(config.responseFormat).toEqual({
        type: 'json_schema',
        name: 'Person',
        schema,
        strict: true,
      });
    });
  });

  describe('tool', () => {
    it('should create tool definition (provider-agnostic)', () => {
      const t = tool('get_weather', 'Get weather for a location', {
        type: 'object',
        properties: { location: { type: 'string' } },
        required: ['location'],
      });
      
      // Provider-agnostic shape - no type/function wrapper
      expect(t.name).toBe('get_weather');
      expect(t.description).toBe('Get weather for a location');
      expect(t.inputSchema).toEqual({
        type: 'object',
        properties: { location: { type: 'string' } },
        required: ['location'],
      });
      expect(t.strict).toBe(true);
    });
  });

  describe('withTools', () => {
    it('should add tools to config', () => {
      const tools = [tool('test', 'Test tool', { type: 'object' })];
      const config = withTools(chatCompletion({ model: 'gpt-4o' }), tools);
      
      expect(config.tools).toEqual(tools);
      expect(config.toolChoice).toBe('auto');
    });

    it('should allow custom toolChoice', () => {
      const tools = [tool('test', 'Test tool', { type: 'object' })];
      const config = withTools(chatCompletion({ model: 'gpt-4o' }), tools, 'required');
      
      expect(config.toolChoice).toBe('required');
    });
  });

  describe('API configuration', () => {
    it('withApiKey should set apiKey', () => {
      const config = withApiKey(chatCompletion({ model: 'gpt-4o' }), 'sk-test');
      expect(config.apiKey).toBe('sk-test');
    });

    it('withApiKeyPath should set apiKeyPath', () => {
      const config = withApiKeyPath(chatCompletion({ model: 'gpt-4o' }), 'global.key');
      expect(config.apiKeyPath).toBe('global.key');
    });

    it('withBaseUrl should set baseUrl', () => {
      const config = withBaseUrl(chatCompletion({ model: 'gpt-4o' }), 'https://api.example.com');
      expect(config.baseUrl).toBe('https://api.example.com');
    });
  });

  describe('chaining helpers', () => {
    it('should allow chaining multiple helpers', () => {
      const config = withRetry(
        withTimeout(
          withMaxTokens(
            precise(
              chatCompletion({
                model: 'gpt-4o',
                systemPrompt: 'You are helpful.',
                userPrompt: 'Hello',
              })
            ),
            500
          ),
          30000
        ),
        3,
        1000
      );
      
      expect(config.model).toBe('gpt-4o');
      expect(config.temperature).toBe(0.2);
      expect(config.maxTokens).toBe(500);
      expect(config.timeoutMs).toBe(30000);
      expect(config.retries).toBe(3);
    });
  });
});
