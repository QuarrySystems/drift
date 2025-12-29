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
 * Service Injector
 * 
 * Handles runtime service injection with merge rules and scoping.
 */

import type {
  ServiceRegistry,
  ServiceDefinition,
  ServiceFactory,
  ServiceRunContext,
  ServiceMergeStrategy,
  ServiceMergeResult,
} from '@quarry-systems/drift-contracts';

/**
 * Check if a value is a service factory function
 */
export function isServiceFactory(value: unknown): value is ServiceFactory {
  return typeof value === 'function';
}

/**
 * Check if a value is a service definition
 */
export function isServiceDefinition(value: unknown): value is ServiceDefinition {
  return (
    typeof value === 'object' &&
    value !== null &&
    'instance' in value
  );
}

/**
 * Normalize a service registry entry to a service definition
 */
export function normalizeServiceEntry(value: unknown): ServiceDefinition {
  if (isServiceDefinition(value)) {
    return value;
  }
  
  if (isServiceFactory(value)) {
    return {
      instance: value,
      scope: 'per-run',
    };
  }
  
  return {
    instance: value,
    scope: 'global',
  };
}

/**
 * Merge plugin services with runtime services
 * 
 * @param pluginServices - Services from plugins
 * @param runtimeServices - Services from runtime injection
 * @param strategy - Merge strategy (default: 'runtime-overrides')
 * @returns Merged service result
 */
export function mergeServices(
  pluginServices: Record<string, unknown>,
  runtimeServices: ServiceRegistry = {},
  strategy: ServiceMergeStrategy = 'runtime-overrides'
): ServiceMergeResult {
  const merged: Record<string, unknown> = {};
  const overridden: string[] = [];
  const fromPlugins: string[] = [];
  const fromRuntime: string[] = [];
  const conflicts: string[] = [];

  // Normalize runtime services
  const normalizedRuntime = new Map<string, ServiceDefinition>();
  for (const [name, value] of Object.entries(runtimeServices)) {
    normalizedRuntime.set(name, normalizeServiceEntry(value));
  }

  // Process plugin services
  for (const [name, service] of Object.entries(pluginServices)) {
    if (normalizedRuntime.has(name)) {
      // Conflict detected
      if (strategy === 'error-on-conflict') {
        conflicts.push(name);
      } else if (strategy === 'runtime-overrides') {
        // Runtime service wins - use the instance from the definition
        const runtimeDef = normalizedRuntime.get(name);
        if (runtimeDef) {
          merged[name] = runtimeDef.instance;
          overridden.push(name);
          fromRuntime.push(name);
        }
      } else if (strategy === 'plugin-overrides') {
        // Plugin service wins - extract instance if it's a definition
        const pluginDef = normalizeServiceEntry(service);
        merged[name] = pluginDef.instance;
        fromPlugins.push(name);
      }
    } else {
      // No conflict, use plugin service - extract instance if it's a definition
      const pluginDef = normalizeServiceEntry(service);
      merged[name] = pluginDef.instance;
      fromPlugins.push(name);
    }
  }

  // Add runtime services that don't conflict
  for (const [name, def] of normalizedRuntime.entries()) {
    if (!pluginServices[name]) {
      merged[name] = def.instance;
      fromRuntime.push(name);
    }
  }

  return {
    services: merged,
    overridden,
    fromPlugins,
    fromRuntime,
    conflicts: conflicts.length > 0 ? conflicts : undefined,
  };
}

/**
 * Resolve services for a specific run
 * 
 * Creates instances for per-run scoped services using factories.
 * 
 * @param services - Service registry (may contain factories)
 * @param runContext - Context for the current run
 * @returns Resolved services with all factories invoked
 */
export async function resolveServicesForRun(
  services: ServiceRegistry,
  runContext: ServiceRunContext
): Promise<Record<string, unknown>> {
  const resolved: Record<string, unknown> = {};

  for (const [name, value] of Object.entries(services)) {
    const def = normalizeServiceEntry(value);

    if (def.scope === 'per-run' && isServiceFactory(def.instance)) {
      // Invoke factory to create per-run instance
      resolved[name] = await def.instance(runContext);
    } else {
      // Use global instance directly
      resolved[name] = def.instance;
    }
  }

  return resolved;
}

/**
 * Validate that required services are present
 * 
 * @param services - Service registry
 * @param requiredServices - List of required service names
 * @throws Error if required services are missing
 */
export function validateRequiredServices(
  services: Record<string, unknown>,
  requiredServices: string[]
): void {
  const missing: string[] = [];

  for (const name of requiredServices) {
    if (!(name in services) || services[name] === undefined || services[name] === null) {
      missing.push(name);
    }
  }

  if (missing.length > 0) {
    throw new Error(
      `Missing required services: ${missing.join(', ')}. ` +
      `Please provide these services via plugins or runtime injection.`
    );
  }
}

/**
 * Get service scope from registry entry
 */
export function getServiceScope(value: unknown): 'global' | 'per-run' {
  const def = normalizeServiceEntry(value);
  return def.scope ?? 'global';
}

/**
 * Check if a service is required
 */
export function isServiceRequired(value: unknown): boolean {
  if (isServiceDefinition(value)) {
    return value.required ?? false;
  }
  return false;
}

/**
 * Create a service definition
 * 
 * Helper function for creating properly typed service definitions.
 */
export function defineService<T>(
  instance: T | ServiceFactory<T>,
  options?: {
    scope?: 'global' | 'per-run';
    required?: boolean;
    metadata?: Record<string, unknown>;
  }
): ServiceDefinition<T> {
  return {
    instance,
    scope: options?.scope ?? (isServiceFactory(instance) ? 'per-run' : 'global'),
    required: options?.required,
    metadata: options?.metadata,
  };
}
