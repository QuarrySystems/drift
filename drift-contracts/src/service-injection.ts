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
 * Service Injection System
 * 
 * Defines types for runtime service injection with scoping and merge rules.
 */

/**
 * Service scope determines when service instances are created
 */
export type ServiceScope = 'global' | 'per-run';

/**
 * Service factory function for per-run scoped services
 * 
 * @param runContext - Context information for the current run
 * @returns Service instance for this run
 */
export type ServiceFactory<T = unknown> = (runContext: ServiceRunContext) => T | Promise<T>;

/**
 * Context information passed to service factories
 */
export interface ServiceRunContext {
  /** Unique run identifier */
  runId: string;
  
  /** Graph identifier */
  graphId: string;
  
  /** Initial context data (if any) */
  initialData?: Record<string, unknown>;
  
  /** Timestamp when run started */
  timestamp: number;
}

/**
 * Service definition with optional scoping
 */
export interface ServiceDefinition<T = unknown> {
  /** Service instance (for global scope) or factory (for per-run scope) */
  instance: T | ServiceFactory<T>;
  
  /** Service scope (default: 'global') */
  scope?: ServiceScope;
  
  /** Whether this service is required */
  required?: boolean;
  
  /** Service metadata */
  metadata?: Record<string, unknown>;
}

/**
 * Service registry for runtime injection
 * 
 * Can contain:
 * - Direct service instances (global scope)
 * - Service factories (per-run scope)
 * - Service definitions with explicit scoping
 */
export type ServiceRegistry = Record<string, unknown | ServiceFactory | ServiceDefinition>;

/**
 * Service merge strategy
 */
export type ServiceMergeStrategy = 'runtime-overrides' | 'plugin-overrides' | 'error-on-conflict';

/**
 * Service injection options
 */
export interface ServiceInjectionOptions {
  /** Services to inject at runtime */
  services?: ServiceRegistry;
  
  /** Merge strategy when both plugin and runtime provide same service */
  mergeStrategy?: ServiceMergeStrategy;
  
  /** Validate services against contracts */
  validateServices?: boolean;
  
  /** Fail fast if required services are missing */
  strictMode?: boolean;
}

/**
 * Service merge result
 */
export interface ServiceMergeResult {
  /** Merged services */
  services: Record<string, unknown>;
  
  /** Services that were overridden */
  overridden: string[];
  
  /** Services from plugins */
  fromPlugins: string[];
  
  /** Services from runtime */
  fromRuntime: string[];
  
  /** Conflicts (if merge strategy is 'error-on-conflict') */
  conflicts?: string[];
}
