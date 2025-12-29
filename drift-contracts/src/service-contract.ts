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
 * Service Contract System
 * 
 * Defines strict interfaces for service types to enable:
 * - Runtime validation
 * - Service mocking and swapping
 * - Version compatibility checking
 * - Capability discovery
 */

/**
 * Service capabilities that can be advertised
 */
export interface ServiceCapabilities {
  /** Supports streaming responses */
  streaming?: boolean;
  
  /** Supports batch operations */
  batching?: boolean;
  
  /** Supports caching */
  caching?: boolean;
  
  /** Supports async operations */
  async?: boolean;
  
  /** Custom capabilities */
  [key: string]: boolean | undefined;
}

/**
 * Service contract definition
 * 
 * Defines the interface, version, and capabilities of a service.
 */
export interface ServiceContract<T = unknown> {
  /** Service name (e.g., 'secrets', 'http', 'vector') */
  name: string;
  
  /** Semantic version (e.g., '1.0.0') */
  version: string;
  
  /** Runtime validation function */
  validate(instance: unknown): instance is T;
  
  /** Optional structured validation schema (e.g., Zod) */
  schema?: unknown;
  
  /** Service capabilities */
  capabilities?: ServiceCapabilities;
  
  /** Service description */
  description?: string;
  
  /** Required methods (for documentation/validation) */
  requiredMethods?: string[];
  
  /** Optional methods (for documentation) */
  optionalMethods?: string[];
}

/**
 * Service registry entry
 */
export interface ServiceRegistryEntry<T = unknown> {
  /** Service contract */
  contract: ServiceContract<T>;
  
  /** Service instance */
  instance: T;
  
  /** When the service was registered */
  registeredAt: number;
  
  /** Service metadata */
  metadata?: Record<string, unknown>;
}

/**
 * Version compatibility result
 */
export interface VersionCompatibility {
  /** Whether versions are compatible */
  compatible: boolean;
  
  /** Required version range */
  required: string;
  
  /** Provided version */
  provided: string;
  
  /** Reason for incompatibility (if any) */
  reason?: string;
}

/**
 * Service validation result
 */
export interface ServiceValidationResult {
  /** Whether service is valid */
  valid: boolean;
  
  /** Service name */
  serviceName: string;
  
  /** Validation errors (if any) */
  errors?: string[];
  
  /** Missing required methods */
  missingMethods?: string[];
}
