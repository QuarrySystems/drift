# MCG License Examples

This directory contains example license files for different tiers of MCG commercial licensing.

## License Tiers

### Community (Free)
- **File:** `community.example.jwt`
- **Features:** Core engine, basic plugins
- **Support:** Community support (GitHub Discussions)
- **License:** MIT/AGPL-3.0

### Commercial
- **File:** `commercial.example.jwt`
- **Features:** All official plugins, email support, security patches
- **Support:** Email support
- **Max Concurrent Runs:** 100
- **License:** Commercial license agreement

### Enterprise
- **File:** `enterprise.example.jwt`
- **Features:** Everything in Commercial + priority support, SLA, roadmap influence, on-premise packaging, custom plugin development
- **Support:** Priority support with SLA
- **Max Concurrent Runs:** 1000
- **License:** Enterprise license agreement

## Usage

```typescript
import { LicenseVerifier } from '@quarry-systems/drift-core';
import { readFileSync } from 'fs';

// Load license file
const licenseJWT = readFileSync('./commercial.example.jwt', 'utf-8');

// Create verifier
const verifier = new LicenseVerifier({
  license: licenseJWT,
  logWarnings: true,
  gracePeriodDays: 30
});

// Verify license
const result = verifier.verify();

if (result.status === 'valid') {
  console.log(`License valid for ${result.license.organization}`);
  console.log(`Tier: ${result.license.tier}`);
  console.log(`Expires in ${result.daysUntilExpiration} days`);
} else {
  console.warn(`License ${result.status}: ${result.error}`);
}

// Check features
if (verifier.hasFeature('priority-support')) {
  console.log('Priority support enabled');
}
```

## License File Format

License files are JWT tokens with the following payload structure:

```typescript
{
  tier: 'community' | 'commercial' | 'enterprise',
  organization: string,
  validUntil: string,  // ISO date
  features: string[],
  licenseId?: string,
  contactEmail?: string,
  maxConcurrentRuns?: number,
  issuedAt?: string
}
```

## Important Notes

1. **Non-Blocking:** License verification never prevents execution
2. **Grace Period:** 30-day grace period after expiration by default
3. **Warnings Only:** Invalid/expired licenses log warnings but don't throw errors
4. **Community Default:** Missing/invalid licenses default to community tier

## Production Use

⚠️ **These are example files only!** 

For production use:
1. Contact licensing@quarry-systems.com to obtain a valid license
2. Licenses are signed with Ed25519 keys (examples use placeholder signatures)
3. Store license files securely (not in version control)
4. Use environment variables or secure configuration management

## License Verification

The license verifier:
- Parses JWT format
- Verifies signature (if public key provided)
- Checks expiration date
- Validates required fields
- Caches verification result
- Logs warnings for issues

Never blocks execution - always allows the application to run.
