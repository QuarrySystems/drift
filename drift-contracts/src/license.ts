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
 * License Types and Interfaces
 * 
 * Defines the licensing system for commercial use of MCG.
 * License verification is non-blocking and never prevents execution.
 */

/**
 * License tier levels
 */
export type LicenseTier = 'community' | 'commercial' | 'enterprise';

/**
 * License status after verification
 */
export type LicenseStatus = 
  | 'valid'           // License is valid and active
  | 'expired'         // License has expired
  | 'invalid'         // License signature is invalid
  | 'missing'         // No license file provided
  | 'malformed';      // License file is malformed

/**
 * License file structure (JWT payload)
 */
export interface LicenseFile {
  /** License tier */
  tier: LicenseTier;
  
  /** Organization name */
  organization: string;
  
  /** License valid until (ISO date string) */
  validUntil: string;
  
  /** Enabled features */
  features: string[];
  
  /** License ID for tracking */
  licenseId?: string;
  
  /** Contact email */
  contactEmail?: string;
  
  /** Maximum number of concurrent executions (optional) */
  maxConcurrentRuns?: number;
  
  /** Issued at timestamp */
  issuedAt?: string;
}

/**
 * License verification result
 */
export interface LicenseVerificationResult {
  /** Verification status */
  status: LicenseStatus;
  
  /** Parsed license data (if valid) */
  license?: LicenseFile;
  
  /** Error message (if invalid) */
  error?: string;
  
  /** Days until expiration (if valid) */
  daysUntilExpiration?: number;
  
  /** Whether license is in grace period */
  inGracePeriod?: boolean;
}

/**
 * License usage tracking event
 */
export interface LicenseUsageEvent {
  /** Event type */
  type: 'run_started' | 'run_completed' | 'run_failed';
  
  /** Timestamp */
  timestamp: number;
  
  /** Run ID */
  runId: string;
  
  /** Graph ID */
  graphId: string;
  
  /** License tier at time of event */
  licenseTier: LicenseTier;
}

/**
 * License callback for usage tracking
 */
export type LicenseUsageCallback = (event: LicenseUsageEvent) => void | Promise<void>;

/**
 * License configuration options
 */
export interface LicenseOptions {
  /** License file content (JWT string) or path */
  license?: string;
  
  /** Public key for signature verification */
  publicKey?: string;
  
  /** Callback for usage tracking (optional) */
  onUsage?: LicenseUsageCallback;
  
  /** Grace period in days after expiration */
  gracePeriodDays?: number;
  
  /** Whether to log license warnings */
  logWarnings?: boolean;
}
