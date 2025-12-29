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
 * Secrets Service Contract
 * 
 * Example service contract for the secrets service.
 */

import type { ServiceContract } from '@quarry-systems/drift-contracts';

/**
 * Secrets service interface
 */
export interface SecretsService {
  resolve(key: string): Promise<string | null>;
}

/**
 * Secrets service contract
 */
export const SecretsContract: ServiceContract<SecretsService> = {
  name: 'secrets',
  version: '1.0.0',
  description: 'Service for resolving secret values from secure storage',
  
  requiredMethods: ['resolve'],
  
  validate(instance: unknown): instance is SecretsService {
    return (
      typeof instance === 'object' &&
      instance !== null &&
      'resolve' in instance &&
      typeof (instance as Record<string, unknown>)['resolve'] === 'function'
    );
  },
  
  capabilities: {
    streaming: false,
    batching: true,
    caching: true,
    async: true,
  },
};
