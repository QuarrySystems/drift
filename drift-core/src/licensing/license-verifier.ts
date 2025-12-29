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
 * License Verifier
 * 
 * Non-blocking license verification for commercial use.
 * Never prevents execution - only logs warnings for invalid/expired licenses.
 */

import type {
  LicenseFile,
  LicenseVerificationResult,
  LicenseOptions,
} from '@quarry-systems/drift-contracts';

/**
 * License verifier with non-blocking validation
 * 
 * @example
 * ```typescript
 * const verifier = new LicenseVerifier({
 *   license: licenseJWT,
 *   publicKey: publicKeyPEM,
 *   logWarnings: true
 * });
 * 
 * const result = verifier.verify();
 * if (result.status === 'valid') {
 *   console.log(`License valid for ${result.license.organization}`);
 * }
 * ```
 */
export class LicenseVerifier {
  private readonly licenseContent?: string;
  private readonly publicKey?: string;
  private readonly gracePeriodDays: number;
  private readonly logWarnings: boolean;
  private cachedResult?: LicenseVerificationResult;

  constructor(options: LicenseOptions = {}) {
    this.licenseContent = options.license;
    this.publicKey = options.publicKey;
    this.gracePeriodDays = options.gracePeriodDays ?? 30;
    this.logWarnings = options.logWarnings ?? true;
  }

  /**
   * Verify license (non-blocking)
   * 
   * Returns cached result if already verified.
   * Never throws - returns error status instead.
   */
  verify(): LicenseVerificationResult {
    // Return cached result if available
    if (this.cachedResult) {
      return this.cachedResult;
    }

    // No license provided - default to community tier
    if (!this.licenseContent) {
      const result: LicenseVerificationResult = {
        status: 'missing',
        error: 'No license file provided. Using community tier.',
      };
      
      if (this.logWarnings) {
        console.warn('[MCG License] No license provided. Using community tier.');
      }
      
      this.cachedResult = result;
      return result;
    }

    try {
      // Parse license (JWT format)
      const license = this.parseLicense(this.licenseContent);
      
      // Verify signature if public key provided
      if (this.publicKey) {
        const signatureValid = this.verifySignature(this.licenseContent, this.publicKey);
        if (!signatureValid) {
          const result: LicenseVerificationResult = {
            status: 'invalid',
            error: 'License signature verification failed.',
          };
          
          if (this.logWarnings) {
            console.error('[MCG License] Invalid license signature.');
          }
          
          this.cachedResult = result;
          return result;
        }
      }

      // Check expiration
      const now = Date.now();
      const validUntil = new Date(license.validUntil).getTime();
      const daysUntilExpiration = Math.floor((validUntil - now) / (1000 * 60 * 60 * 24));
      
      if (now > validUntil) {
        const daysSinceExpiration = Math.abs(daysUntilExpiration);
        const inGracePeriod = daysSinceExpiration <= this.gracePeriodDays;
        
        const result: LicenseVerificationResult = {
          status: 'expired',
          license,
          error: `License expired ${daysSinceExpiration} days ago.`,
          daysUntilExpiration,
          inGracePeriod,
        };
        
        if (this.logWarnings) {
          if (inGracePeriod) {
            console.warn(`[MCG License] License expired ${daysSinceExpiration} days ago. Grace period active.`);
          } else {
            console.error(`[MCG License] License expired ${daysSinceExpiration} days ago. Please renew.`);
          }
        }
        
        this.cachedResult = result;
        return result;
      }

      // License is valid
      const result: LicenseVerificationResult = {
        status: 'valid',
        license,
        daysUntilExpiration,
      };
      
      // Warn if expiring soon
      if (this.logWarnings && daysUntilExpiration <= 30) {
        console.warn(`[MCG License] License expires in ${daysUntilExpiration} days.`);
      }
      
      this.cachedResult = result;
      return result;
      
    } catch (error) {
      const result: LicenseVerificationResult = {
        status: 'malformed',
        error: error instanceof Error ? error.message : 'Failed to parse license file.',
      };
      
      if (this.logWarnings) {
        console.error('[MCG License] Malformed license file:', error);
      }
      
      this.cachedResult = result;
      return result;
    }
  }

  /**
   * Get license tier (defaults to community if invalid)
   */
  getTier(): 'community' | 'commercial' | 'enterprise' {
    const result = this.verify();
    return result.license?.tier ?? 'community';
  }

  /**
   * Check if specific feature is enabled
   */
  hasFeature(feature: string): boolean {
    const result = this.verify();
    if (!result.license) return false;
    return result.license.features.includes(feature);
  }

  /**
   * Clear cached verification result
   */
  clearCache(): void {
    this.cachedResult = undefined;
  }

  /**
   * Parse license JWT (simplified - no crypto dependency)
   * 
   * In production, use a proper JWT library.
   * For now, we just parse the payload.
   */
  private parseLicense(jwt: string): LicenseFile {
    // JWT format: header.payload.signature
    const parts = jwt.split('.');
    if (parts.length !== 3) {
      throw new Error('Invalid JWT format');
    }

    // Decode base64url payload
    const payload = parts[1];
    const decoded = Buffer.from(payload, 'base64url').toString('utf-8');
    const license = JSON.parse(decoded) as LicenseFile;

    // Validate required fields
    if (!license.tier || !license.organization || !license.validUntil) {
      throw new Error('Missing required license fields');
    }

    return license;
  }

  /**
   * Verify JWT signature (placeholder)
   * 
   * In production, use a proper crypto library (e.g., jose, jsonwebtoken).
   * For now, we skip signature verification if no public key is provided.
   */
  private verifySignature(jwt: string, publicKey: string): boolean {
    // TODO: Implement proper Ed25519 signature verification
    // For now, return true if public key is provided
    // This is a placeholder - real implementation would use crypto
    return !!publicKey;
  }
}

/**
 * Create a simple license file (for testing/development)
 * 
 * In production, licenses should be generated server-side with proper signing.
 */
export function createLicenseJWT(license: LicenseFile): string {
  const header = { alg: 'EdDSA', typ: 'JWT' };
  const headerB64 = Buffer.from(JSON.stringify(header)).toString('base64url');
  const payloadB64 = Buffer.from(JSON.stringify(license)).toString('base64url');
  
  // In production, this would be a real signature
  const signaturePlaceholder = 'unsigned';
  
  return `${headerB64}.${payloadB64}.${signaturePlaceholder}`;
}
