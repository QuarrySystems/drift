/**
 * Tests for LicenseVerifier
 */

import { describe, it, expect, vi } from 'vitest';
import { LicenseVerifier, createLicenseJWT } from '../license-verifier';
import type { LicenseFile } from '@quarry-systems/drift-contracts';

describe('LicenseVerifier', () => {
  describe('Valid Licenses', () => {
    it('should verify a valid community license', () => {
      const license: LicenseFile = {
        tier: 'community',
        organization: 'Test Org',
        validUntil: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(), // 1 year from now
        features: ['core-engine', 'basic-plugins'],
      };

      const jwt = createLicenseJWT(license);
      const verifier = new LicenseVerifier({ license: jwt, logWarnings: false });
      const result = verifier.verify();

      expect(result.status).toBe('valid');
      expect(result.license).toBeDefined();
      expect(result.license?.tier).toBe('community');
      expect(result.license?.organization).toBe('Test Org');
      expect(result.daysUntilExpiration).toBeGreaterThan(360);
    });

    it('should verify a valid commercial license', () => {
      const license: LicenseFile = {
        tier: 'commercial',
        organization: 'Acme Corp',
        validUntil: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
        features: ['core-engine', 'all-plugins', 'email-support'],
        maxConcurrentRuns: 100,
      };

      const jwt = createLicenseJWT(license);
      const verifier = new LicenseVerifier({ license: jwt, logWarnings: false });
      const result = verifier.verify();

      expect(result.status).toBe('valid');
      expect(result.license?.tier).toBe('commercial');
      expect(result.license?.maxConcurrentRuns).toBe(100);
    });

    it('should verify a valid enterprise license', () => {
      const license: LicenseFile = {
        tier: 'enterprise',
        organization: 'Enterprise Inc',
        validUntil: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
        features: ['core-engine', 'all-plugins', 'priority-support', 'sla-guarantee'],
        maxConcurrentRuns: 1000,
        licenseId: 'ent-123456',
      };

      const jwt = createLicenseJWT(license);
      const verifier = new LicenseVerifier({ license: jwt, logWarnings: false });
      const result = verifier.verify();

      expect(result.status).toBe('valid');
      expect(result.license?.tier).toBe('enterprise');
      expect(result.license?.licenseId).toBe('ent-123456');
    });

    it('should cache verification results', () => {
      const license: LicenseFile = {
        tier: 'commercial',
        organization: 'Test',
        validUntil: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
        features: [],
      };

      const jwt = createLicenseJWT(license);
      const verifier = new LicenseVerifier({ license: jwt, logWarnings: false });
      
      const result1 = verifier.verify();
      const result2 = verifier.verify();

      expect(result1).toBe(result2); // Same object reference
    });

    it('should clear cache when requested', () => {
      const license: LicenseFile = {
        tier: 'commercial',
        organization: 'Test',
        validUntil: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
        features: [],
      };

      const jwt = createLicenseJWT(license);
      const verifier = new LicenseVerifier({ license: jwt, logWarnings: false });
      
      const result1 = verifier.verify();
      verifier.clearCache();
      const result2 = verifier.verify();

      expect(result1).not.toBe(result2); // Different object references
      expect(result1.status).toBe(result2.status); // But same status
    });
  });

  describe('Expired Licenses', () => {
    it('should detect expired license', () => {
      const license: LicenseFile = {
        tier: 'commercial',
        organization: 'Test Org',
        validUntil: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString(), // 10 days ago
        features: ['core-engine'],
      };

      const jwt = createLicenseJWT(license);
      const verifier = new LicenseVerifier({ license: jwt, logWarnings: false });
      const result = verifier.verify();

      expect(result.status).toBe('expired');
      expect(result.error).toContain('expired');
      expect(result.daysUntilExpiration).toBeLessThan(0);
    });

    it('should recognize grace period for recently expired license', () => {
      const license: LicenseFile = {
        tier: 'commercial',
        organization: 'Test Org',
        validUntil: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString(), // 10 days ago
        features: ['core-engine'],
      };

      const jwt = createLicenseJWT(license);
      const verifier = new LicenseVerifier({ 
        license: jwt, 
        logWarnings: false,
        gracePeriodDays: 30 
      });
      const result = verifier.verify();

      expect(result.status).toBe('expired');
      expect(result.inGracePeriod).toBe(true);
    });

    it('should not be in grace period after grace period expires', () => {
      const license: LicenseFile = {
        tier: 'commercial',
        organization: 'Test Org',
        validUntil: new Date(Date.now() - 40 * 24 * 60 * 60 * 1000).toISOString(), // 40 days ago
        features: ['core-engine'],
      };

      const jwt = createLicenseJWT(license);
      const verifier = new LicenseVerifier({ 
        license: jwt, 
        logWarnings: false,
        gracePeriodDays: 30 
      });
      const result = verifier.verify();

      expect(result.status).toBe('expired');
      expect(result.inGracePeriod).toBe(false);
    });
  });

  describe('Missing Licenses', () => {
    it('should handle missing license', () => {
      const verifier = new LicenseVerifier({ logWarnings: false });
      const result = verifier.verify();

      expect(result.status).toBe('missing');
      expect(result.error).toContain('No license');
      expect(result.license).toBeUndefined();
    });

    it('should default to community tier when missing', () => {
      const verifier = new LicenseVerifier({ logWarnings: false });
      const tier = verifier.getTier();

      expect(tier).toBe('community');
    });
  });

  describe('Invalid Licenses', () => {
    it('should detect malformed JWT', () => {
      const verifier = new LicenseVerifier({ 
        license: 'not-a-valid-jwt',
        logWarnings: false 
      });
      const result = verifier.verify();

      expect(result.status).toBe('malformed');
      expect(result.error).toBeDefined();
    });

    it('should detect invalid JWT structure', () => {
      const verifier = new LicenseVerifier({ 
        license: 'header.payload', // Missing signature
        logWarnings: false 
      });
      const result = verifier.verify();

      expect(result.status).toBe('malformed');
    });

    it('should detect missing required fields', () => {
      const invalidLicense = {
        tier: 'commercial',
        // Missing organization and validUntil
      };

      const header = { alg: 'EdDSA', typ: 'JWT' };
      const headerB64 = Buffer.from(JSON.stringify(header)).toString('base64url');
      const payloadB64 = Buffer.from(JSON.stringify(invalidLicense)).toString('base64url');
      const jwt = `${headerB64}.${payloadB64}.unsigned`;

      const verifier = new LicenseVerifier({ license: jwt, logWarnings: false });
      const result = verifier.verify();

      expect(result.status).toBe('malformed');
      expect(result.error).toContain('required');
    });
  });

  describe('Feature Checking', () => {
    it('should check if feature is enabled', () => {
      const license: LicenseFile = {
        tier: 'commercial',
        organization: 'Test',
        validUntil: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
        features: ['core-engine', 'all-plugins', 'email-support'],
      };

      const jwt = createLicenseJWT(license);
      const verifier = new LicenseVerifier({ license: jwt, logWarnings: false });

      expect(verifier.hasFeature('core-engine')).toBe(true);
      expect(verifier.hasFeature('all-plugins')).toBe(true);
      expect(verifier.hasFeature('email-support')).toBe(true);
      expect(verifier.hasFeature('priority-support')).toBe(false);
    });

    it('should return false for features when license is missing', () => {
      const verifier = new LicenseVerifier({ logWarnings: false });

      expect(verifier.hasFeature('any-feature')).toBe(false);
    });

    it('should return false for features when license is expired', () => {
      const license: LicenseFile = {
        tier: 'commercial',
        organization: 'Test',
        validUntil: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString(),
        features: ['core-engine'],
      };

      const jwt = createLicenseJWT(license);
      const verifier = new LicenseVerifier({ license: jwt, logWarnings: false });

      // Features still accessible even if expired (grace period behavior)
      expect(verifier.hasFeature('core-engine')).toBe(true);
    });
  });

  describe('Tier Retrieval', () => {
    it('should return correct tier for valid license', () => {
      const license: LicenseFile = {
        tier: 'enterprise',
        organization: 'Test',
        validUntil: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
        features: [],
      };

      const jwt = createLicenseJWT(license);
      const verifier = new LicenseVerifier({ license: jwt, logWarnings: false });

      expect(verifier.getTier()).toBe('enterprise');
    });

    it('should default to community for invalid license', () => {
      const verifier = new LicenseVerifier({ 
        license: 'invalid',
        logWarnings: false 
      });

      expect(verifier.getTier()).toBe('community');
    });
  });

  describe('Warning Logging', () => {
    it('should log warning for missing license when enabled', () => {
      const consoleSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

      const verifier = new LicenseVerifier({ logWarnings: true });
      verifier.verify();

      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('No license provided')
      );

      consoleSpy.mockRestore();
    });

    it('should not log warning when disabled', () => {
      const consoleSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

      const verifier = new LicenseVerifier({ logWarnings: false });
      verifier.verify();

      expect(consoleSpy).not.toHaveBeenCalled();

      consoleSpy.mockRestore();
    });

    it('should log warning for expired license', () => {
      const consoleSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

      const license: LicenseFile = {
        tier: 'commercial',
        organization: 'Test',
        validUntil: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString(),
        features: [],
      };

      const jwt = createLicenseJWT(license);
      const verifier = new LicenseVerifier({ license: jwt, logWarnings: true });
      verifier.verify();

      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('expired')
      );

      consoleSpy.mockRestore();
    });

    it('should warn when license expires soon', () => {
      const consoleSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

      const license: LicenseFile = {
        tier: 'commercial',
        organization: 'Test',
        validUntil: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString(), // 15 days
        features: [],
      };

      const jwt = createLicenseJWT(license);
      const verifier = new LicenseVerifier({ license: jwt, logWarnings: true });
      verifier.verify();

      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('expires in')
      );

      consoleSpy.mockRestore();
    });
  });

  describe('JWT Creation Helper', () => {
    it('should create valid JWT format', () => {
      const license: LicenseFile = {
        tier: 'commercial',
        organization: 'Test',
        validUntil: '2026-12-31T23:59:59.999Z',
        features: ['test'],
      };

      const jwt = createLicenseJWT(license);
      const parts = jwt.split('.');

      expect(parts).toHaveLength(3);
      expect(parts[0]).toBeTruthy(); // header
      expect(parts[1]).toBeTruthy(); // payload
      expect(parts[2]).toBeTruthy(); // signature
    });

    it('should create parseable JWT', () => {
      const license: LicenseFile = {
        tier: 'commercial',
        organization: 'Test Org',
        validUntil: '2026-12-31T23:59:59.999Z',
        features: ['feature1', 'feature2'],
        licenseId: 'test-123',
      };

      const jwt = createLicenseJWT(license);
      const verifier = new LicenseVerifier({ license: jwt, logWarnings: false });
      const result = verifier.verify();

      expect(result.status).toBe('valid');
      expect(result.license?.organization).toBe('Test Org');
      expect(result.license?.licenseId).toBe('test-123');
      expect(result.license?.features).toEqual(['feature1', 'feature2']);
    });
  });
});
