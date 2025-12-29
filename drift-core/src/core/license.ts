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

import { createHmac } from 'crypto';

/**
 * License type for MCG
 */
export type LicenseType = 'agpl' | 'commercial';

/**
 * Commercial license tier
 */
export type LicenseTier = 'startup' | 'pro' | 'enterprise';

/**
 * Commercial license information
 */
export interface CommercialLicense {
  /** License key */
  key: string;
  
  /** Customer ID */
  customerId: string;
  
  /** License tier */
  tier: LicenseTier;
  
  /** Maximum number of developers */
  maxDevelopers: number;
  
  /** License features */
  features: string[];
  
  /** Issue timestamp */
  issuedAt: number;
  
  /** Expiration timestamp */
  expiresAt: number;
}

/**
 * License Manager
 * 
 * Manages MCG licensing, including AGPL and commercial licenses.
 * Handles license key validation and compliance checking.
 */
export class LicenseManager {
  private static instance: LicenseManager;
  private licenseType: LicenseType = 'agpl';
  private commercialLicense?: CommercialLicense;
  private complianceNoticeShown = false;

  private constructor() {
    // Private constructor for singleton
  }

  /**
   * Get singleton instance
   */
  static getInstance(): LicenseManager {
    if (!LicenseManager.instance) {
      LicenseManager.instance = new LicenseManager();
    }
    return LicenseManager.instance;
  }

  /**
   * Set commercial license key
   * 
   * @param key - Commercial license key
   * @throws Error if key is invalid or expired
   */
  setCommercialKey(key: string): void {
    const license = this.validateKey(key);
    
    if (!license) {
      throw new Error('Invalid commercial license key');
    }

    if (license.expiresAt < Date.now()) {
      throw new Error('Commercial license has expired. Please renew at https://quarry-systems.com/license');
    }

    this.licenseType = 'commercial';
    this.commercialLicense = license;
  }

  /**
   * Check license compliance and show notice if needed
   * 
   * Shows AGPL compliance notice in production when using AGPL license.
   * Does not show notice for commercial licenses or in development.
   */
  checkCompliance(): void {
    // Commercial license active, no notice needed
    if (this.licenseType === 'commercial') {
      return;
    }

    // Only show notice in production
    if (process.env['NODE_ENV'] !== 'production') {
      return;
    }

    // Only show once per process
    if (this.complianceNoticeShown) {
      return;
    }

    this.showComplianceNotice();
    this.complianceNoticeShown = true;
  }

  /**
   * Display AGPL compliance notice
   */
  private showComplianceNotice(): void {
    console.log(`
╔════════════════════════════════════════════════════════════════╗
║  MCG is running under AGPL-3.0 license                        ║
║                                                                ║
║  If you're using MCG in a SaaS application, you must either:  ║
║  1. Make your source code publicly available (AGPL), OR       ║
║  2. Purchase a commercial license                             ║
║                                                                ║
║  Learn more: https://quarry-systems.com/license               ║
║  Contact: licensing@quarry-systems.com                        ║
╚════════════════════════════════════════════════════════════════╝
    `);
  }

  /**
   * Validate commercial license key
   * 
   * @param key - License key to validate
   * @returns Parsed license if valid, null otherwise
   */
  private validateKey(key: string): CommercialLicense | null {
    try {
      // Decode base64 key
      const decoded = JSON.parse(
        Buffer.from(key, 'base64').toString('utf-8')
      );

      const { payload, signature } = decoded;

      // Verify signature
      const expectedSignature = this.computeSignature(payload);
      if (signature !== expectedSignature) {
        return null;
      }

      const license = JSON.parse(payload);

      // Validate structure
      if (!license.customerId || !license.tier || !license.expiresAt) {
        return null;
      }

      // Return full license with key
      return {
        ...license,
        key
      };
    } catch {
      return null;
    }
  }

  /**
   * Compute signature for license payload
   * 
   * @param payload - License payload to sign
   * @returns HMAC signature
   */
  private computeSignature(payload: string): string {
    const secret = process.env['MCG_LICENSE_SECRET'] || 'default-secret-change-in-production';
    return createHmac('sha256', secret)
      .update(payload)
      .digest('base64');
  }

  /**
   * Get current license type
   */
  getLicenseType(): LicenseType {
    return this.licenseType;
  }

  /**
   * Get commercial license information
   * 
   * @returns Commercial license if active, undefined otherwise
   */
  getCommercialLicense(): CommercialLicense | undefined {
    return this.commercialLicense;
  }

  /**
   * Check if a feature is available
   * 
   * @param feature - Feature name to check
   * @returns True if feature is available
   */
  hasFeature(feature: string): boolean {
    // All features available in AGPL
    if (this.licenseType === 'agpl') {
      return true;
    }

    // Check commercial license features
    return this.commercialLicense?.features.includes(feature) ?? false;
  }

  /**
   * Reset license manager (for testing)
   * @internal
   */
  _reset(): void {
    this.licenseType = 'agpl';
    this.commercialLicense = undefined;
    this.complianceNoticeShown = false;
  }
}

/**
 * Singleton instance of LicenseManager
 */
export const licenseManager = LicenseManager.getInstance();
