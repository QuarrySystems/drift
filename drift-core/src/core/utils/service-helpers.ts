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
 * Service Access Helpers
 * 
 * Utilities for safely accessing services from context.
 */

import type { Ctx } from '../types';

/**
 * Safely access services from context with validation.
 * 
 * Throws a helpful error if services are not available.
 * 
 * @param ctx - Current context
 * @returns Services object
 * @throws Error if services are not injected
 * 
 * @example
 * ```typescript
 * import { getServices } from '@quarry-systems/drift-core';
 * 
 * const action = async (ctx) => {
 *   const services = getServices(ctx);
 *   const apiKey = await services.secrets.resolve('env:API_KEY');
 *   return ctx;
 * };
 * ```
 */
export function getServices<S = unknown>(ctx: Ctx<unknown, unknown, S>): S {
  if (!ctx.services || (typeof ctx.services === 'object' && Object.keys(ctx.services).length === 0)) {
    throw new Error(
      'Services not found in context. ' +
      'Did you forget to inject them via initialContext or a plugin?\n\n' +
      'Example:\n' +
      '  manager.start({ initialContext: { services: { ... } } })\n' +
      'Or:\n' +
      '  graph.use({ services: { ... } })'
    );
  }
  
  return ctx.services;
}

/**
 * Check if services are available in context.
 * 
 * @param ctx - Current context
 * @returns True if services are available
 */
export function hasServices(ctx: Ctx): boolean {
  return !!(ctx.services && (typeof ctx.services !== 'object' || Object.keys(ctx.services).length > 0));
}

/**
 * Get a specific service from context with validation.
 * 
 * @param ctx - Current context
 * @param serviceName - Name of the service to retrieve
 * @returns The requested service
 * @throws Error if service is not available
 * 
 * @example
 * ```typescript
 * const secrets = getService(ctx, 'secrets');
 * const apiKey = await secrets.resolve('env:API_KEY');
 * ```
 */
export function getService<S extends Record<string, unknown> = Record<string, unknown>, K extends keyof S = keyof S>(
  ctx: Ctx<unknown, unknown, S>,
  serviceName: K
): S[K] {
  const services = getServices(ctx);
  
  if (!(serviceName in services)) {
    const availableServices = Object.keys(services).join(', ') || 'none';
    
    throw new Error(
      `Service '${String(serviceName)}' not found in context.\n` +
      `Available services: ${availableServices}`
    );
  }
  
  return services[serviceName];
}
