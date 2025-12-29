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
 * HTTP Service Contract
 * 
 * Example service contract for HTTP client service.
 */

import type { ServiceContract } from '@quarry-systems/drift-contracts';

/**
 * HTTP service interface
 */
export interface HttpService {
  get(url: string, options?: Record<string, unknown>): Promise<unknown>;
  post(url: string, body?: unknown, options?: Record<string, unknown>): Promise<unknown>;
  put?(url: string, body?: unknown, options?: Record<string, unknown>): Promise<unknown>;
  delete?(url: string, options?: Record<string, unknown>): Promise<unknown>;
}

/**
 * HTTP service contract
 */
export const HttpContract: ServiceContract<HttpService> = {
  name: 'http',
  version: '1.0.0',
  description: 'Service for making HTTP requests',
  
  requiredMethods: ['get', 'post'],
  optionalMethods: ['put', 'delete', 'patch', 'head'],
  
  validate(instance: unknown): instance is HttpService {
    if (typeof instance !== 'object' || instance === null) {
      return false;
    }
    
    const obj = instance as Record<string, unknown>;
    
    return (
      'get' in obj && typeof obj['get'] === 'function' &&
      'post' in obj && typeof obj['post'] === 'function'
    );
  },
  
  capabilities: {
    streaming: true,
    batching: false,
    caching: true,
    async: true,
  },
};
