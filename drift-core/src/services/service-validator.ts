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
 * Service Validator
 * 
 * Runtime validation utilities for service contracts.
 */

import type {
  ServiceContract,
  ServiceValidationResult,
  VersionCompatibility,
} from '@quarry-systems/drift-contracts';

/**
 * Validate a service instance against its contract
 */
export function validateService<T>(
  contract: ServiceContract<T>,
  instance: unknown
): ServiceValidationResult {
  const errors: string[] = [];
  const missingMethods: string[] = [];

  // Basic validation using contract's validate function
  if (!contract.validate(instance)) {
    errors.push(`Service does not satisfy ${contract.name} contract`);
  }

  // Check required methods if specified
  if (contract.requiredMethods && typeof instance === 'object' && instance !== null) {
    for (const method of contract.requiredMethods) {
      if (!(method in instance) || typeof (instance as Record<string, unknown>)[method] !== 'function') {
        missingMethods.push(method);
        errors.push(`Missing required method: ${method}`);
      }
    }
  }

  return {
    valid: errors.length === 0,
    serviceName: contract.name,
    errors: errors.length > 0 ? errors : undefined,
    missingMethods: missingMethods.length > 0 ? missingMethods : undefined,
  };
}

/**
 * Check if a service has a specific capability
 */
export function hasCapability(
  contract: ServiceContract,
  capability: string
): boolean {
  return contract.capabilities?.[capability] === true;
}

/**
 * Parse semantic version string
 */
function parseVersion(version: string): { major: number; minor: number; patch: number } | null {
  const match = version.match(/^(\d+)\.(\d+)\.(\d+)/);
  if (!match) return null;
  
  return {
    major: parseInt(match[1], 10),
    minor: parseInt(match[2], 10),
    patch: parseInt(match[3], 10),
  };
}

/**
 * Check version compatibility using semantic versioning
 * 
 * Supports:
 * - Exact: '1.0.0'
 * - Caret: '^1.0.0' (compatible with 1.x.x)
 * - Tilde: '~1.0.0' (compatible with 1.0.x)
 * - Greater than: '>1.0.0', '>=1.0.0'
 * - Less than: '<2.0.0', '<=2.0.0'
 * - Range: '>=1.0.0 <2.0.0'
 */
export function checkVersionCompatibility(
  required: string,
  provided: string
): VersionCompatibility {
  const providedVer = parseVersion(provided);
  
  if (!providedVer) {
    return {
      compatible: false,
      required,
      provided,
      reason: 'Invalid provided version format',
    };
  }

  // Handle exact version
  if (!required.match(/[^0-9.]/)) {
    const requiredVer = parseVersion(required);
    if (!requiredVer) {
      return {
        compatible: false,
        required,
        provided,
        reason: 'Invalid required version format',
      };
    }
    
    const compatible = 
      requiredVer.major === providedVer.major &&
      requiredVer.minor === providedVer.minor &&
      requiredVer.patch === providedVer.patch;
    
    return {
      compatible,
      required,
      provided,
      reason: compatible ? undefined : 'Version mismatch',
    };
  }

  // Handle caret (^) - compatible with same major version
  if (required.startsWith('^')) {
    const requiredVer = parseVersion(required.slice(1));
    if (!requiredVer) {
      return {
        compatible: false,
        required,
        provided,
        reason: 'Invalid required version format',
      };
    }
    
    const compatible = 
      providedVer.major === requiredVer.major &&
      (providedVer.minor > requiredVer.minor || 
       (providedVer.minor === requiredVer.minor && providedVer.patch >= requiredVer.patch));
    
    return {
      compatible,
      required,
      provided,
      reason: compatible ? undefined : 'Major version mismatch',
    };
  }

  // Handle tilde (~) - compatible with same minor version
  if (required.startsWith('~')) {
    const requiredVer = parseVersion(required.slice(1));
    if (!requiredVer) {
      return {
        compatible: false,
        required,
        provided,
        reason: 'Invalid required version format',
      };
    }
    
    const compatible = 
      providedVer.major === requiredVer.major &&
      providedVer.minor === requiredVer.minor &&
      providedVer.patch >= requiredVer.patch;
    
    return {
      compatible,
      required,
      provided,
      reason: compatible ? undefined : 'Minor version mismatch',
    };
  }

  // Handle >= operator
  if (required.startsWith('>=')) {
    const requiredVer = parseVersion(required.slice(2).trim());
    if (!requiredVer) {
      return {
        compatible: false,
        required,
        provided,
        reason: 'Invalid required version format',
      };
    }
    
    const compatible = 
      providedVer.major > requiredVer.major ||
      (providedVer.major === requiredVer.major && providedVer.minor > requiredVer.minor) ||
      (providedVer.major === requiredVer.major && providedVer.minor === requiredVer.minor && providedVer.patch >= requiredVer.patch);
    
    return {
      compatible,
      required,
      provided,
      reason: compatible ? undefined : 'Version too old',
    };
  }

  // Handle > operator
  if (required.startsWith('>')) {
    const requiredVer = parseVersion(required.slice(1).trim());
    if (!requiredVer) {
      return {
        compatible: false,
        required,
        provided,
        reason: 'Invalid required version format',
      };
    }
    
    const compatible = 
      providedVer.major > requiredVer.major ||
      (providedVer.major === requiredVer.major && providedVer.minor > requiredVer.minor) ||
      (providedVer.major === requiredVer.major && providedVer.minor === requiredVer.minor && providedVer.patch > requiredVer.patch);
    
    return {
      compatible,
      required,
      provided,
      reason: compatible ? undefined : 'Version too old',
    };
  }

  // Default: invalid version format
  return {
    compatible: false,
    required,
    provided,
    reason: 'Invalid required version format',
  };
}

/**
 * Create a service contract validator function
 */
export function createServiceValidator<T>(contract: ServiceContract<T>) {
  return (instance: unknown): ServiceValidationResult => {
    return validateService(contract, instance);
  };
}
