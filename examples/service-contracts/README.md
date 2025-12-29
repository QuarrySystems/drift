# Service Contract System

The Service Contract system provides runtime validation, version compatibility checking, and capability discovery for services in the MCG framework.

## Overview

Service contracts define strict interfaces for service types, enabling:
- **Runtime validation** - Verify service instances match expected interfaces
- **Version compatibility** - Check semantic version compatibility
- **Capability discovery** - Query service capabilities (streaming, batching, caching, etc.)
- **Service mocking** - Easy service swapping for testing
- **Type safety** - TypeScript type guards for service validation

## Core Concepts

### ServiceContract

A service contract defines the interface, version, and capabilities of a service:

```typescript
import { ServiceContract } from '@quarry-systems/drift-contracts';

interface MyService {
  execute(input: string): Promise<string>;
}

const MyServiceContract: ServiceContract<MyService> = {
  name: 'my-service',
  version: '1.0.0',
  description: 'My custom service',
  
  // Required methods
  requiredMethods: ['execute'],
  
  // Runtime validation with type guard
  validate(instance: unknown): instance is MyService {
    return (
      typeof instance === 'object' &&
      instance !== null &&
      'execute' in instance &&
      typeof (instance as Record<string, unknown>)['execute'] === 'function'
    );
  },
  
  // Service capabilities
  capabilities: {
    async: true,
    streaming: false,
    batching: false,
  },
};
```

## Built-in Service Contracts

### SecretsContract

Contract for secret resolution services:

```typescript
import { SecretsContract, SecretsService } from '@quarry-systems/drift-core';

const mySecretsService: SecretsService = {
  resolve: async (key: string) => {
    // Fetch secret from secure storage
    return process.env[key] || null;
  },
};

// Validate the service
const result = validateService(SecretsContract, mySecretsService);
console.log(result.valid); // true
```

**Capabilities:**
- ✅ Batching
- ✅ Caching
- ✅ Async
- ❌ Streaming

### HttpContract

Contract for HTTP client services:

```typescript
import { HttpContract, HttpService } from '@quarry-systems/drift-core';

const myHttpService: HttpService = {
  get: async (url: string) => {
    const response = await fetch(url);
    return response.json();
  },
  post: async (url: string, body?: unknown) => {
    const response = await fetch(url, {
      method: 'POST',
      body: JSON.stringify(body),
    });
    return response.json();
  },
};

// Validate the service
const result = validateService(HttpContract, myHttpService);
console.log(result.valid); // true
```

**Capabilities:**
- ✅ Streaming
- ✅ Caching
- ✅ Async
- ❌ Batching

## Validation API

### validateService()

Validate a service instance against its contract:

```typescript
import { validateService } from '@quarry-systems/drift-core';

const result = validateService(MyServiceContract, serviceInstance);

if (result.valid) {
  console.log('Service is valid!');
} else {
  console.error('Validation errors:', result.errors);
  console.error('Missing methods:', result.missingMethods);
}
```

**Returns:**
```typescript
interface ServiceValidationResult {
  valid: boolean;
  serviceName: string;
  errors?: string[];
  missingMethods?: string[];
}
```

### hasCapability()

Check if a service has a specific capability:

```typescript
import { hasCapability, SecretsContract } from '@quarry-systems/drift-core';

if (hasCapability(SecretsContract, 'batching')) {
  // Use batch operations
  console.log('Service supports batching');
}

if (hasCapability(SecretsContract, 'streaming')) {
  // This will be false
  console.log('Service supports streaming');
}
```

### checkVersionCompatibility()

Check semantic version compatibility:

```typescript
import { checkVersionCompatibility } from '@quarry-systems/drift-core';

// Exact version
const exact = checkVersionCompatibility('1.0.0', '1.0.0');
console.log(exact.compatible); // true

// Caret (^) - compatible with same major version
const caret = checkVersionCompatibility('^1.0.0', '1.2.5');
console.log(caret.compatible); // true

const caretMajor = checkVersionCompatibility('^1.0.0', '2.0.0');
console.log(caretMajor.compatible); // false

// Tilde (~) - compatible with same minor version
const tilde = checkVersionCompatibility('~1.0.0', '1.0.5');
console.log(tilde.compatible); // true

const tildeMinor = checkVersionCompatibility('~1.0.0', '1.1.0');
console.log(tildeMinor.compatible); // false

// Greater than or equal
const gte = checkVersionCompatibility('>=1.0.0', '1.5.0');
console.log(gte.compatible); // true

// Greater than
const gt = checkVersionCompatibility('>1.0.0', '1.0.1');
console.log(gt.compatible); // true
```

**Supported version formats:**
- Exact: `1.0.0`
- Caret: `^1.0.0` (compatible with 1.x.x)
- Tilde: `~1.0.0` (compatible with 1.0.x)
- Greater than: `>1.0.0`
- Greater than or equal: `>=1.0.0`

## Creating Custom Contracts

### Step 1: Define the Service Interface

```typescript
interface VectorService {
  embed(text: string): Promise<number[]>;
  search(query: number[], limit?: number): Promise<string[]>;
}
```

### Step 2: Create the Contract

```typescript
import { ServiceContract } from '@quarry-systems/drift-contracts';

export const VectorContract: ServiceContract<VectorService> = {
  name: 'vector',
  version: '1.0.0',
  description: 'Vector embedding and search service',
  
  requiredMethods: ['embed', 'search'],
  
  validate(instance: unknown): instance is VectorService {
    if (typeof instance !== 'object' || instance === null) {
      return false;
    }
    
    const obj = instance as Record<string, unknown>;
    
    return (
      'embed' in obj && typeof obj['embed'] === 'function' &&
      'search' in obj && typeof obj['search'] === 'function'
    );
  },
  
  capabilities: {
    async: true,
    batching: true,
    caching: true,
    streaming: false,
  },
};
```

### Step 3: Use the Contract

```typescript
import { validateService } from '@quarry-systems/drift-core';

const myVectorService: VectorService = {
  embed: async (text: string) => {
    // Call embedding API
    return [0.1, 0.2, 0.3, /* ... */];
  },
  search: async (query: number[], limit = 10) => {
    // Search vector database
    return ['result1', 'result2'];
  },
};

// Validate before use
const result = validateService(VectorContract, myVectorService);

if (!result.valid) {
  throw new Error(`Invalid vector service: ${result.errors?.join(', ')}`);
}

// Now safe to use
const embedding = await myVectorService.embed('hello world');
```

## Best Practices

### 1. Always Validate Services

Validate services at registration or initialization:

```typescript
function registerService<T>(contract: ServiceContract<T>, instance: unknown): T {
  const result = validateService(contract, instance);
  
  if (!result.valid) {
    throw new Error(
      `Service validation failed: ${result.errors?.join(', ')}`
    );
  }
  
  return instance as T;
}
```

### 2. Check Version Compatibility

Verify version compatibility when loading plugins:

```typescript
function loadPlugin(requiredVersion: string, plugin: { version: string }) {
  const compat = checkVersionCompatibility(requiredVersion, plugin.version);
  
  if (!compat.compatible) {
    throw new Error(
      `Plugin version ${plugin.version} is incompatible with required ${requiredVersion}: ${compat.reason}`
    );
  }
  
  return plugin;
}
```

### 3. Use Capabilities for Feature Detection

Query capabilities before using optional features:

```typescript
async function processData(service: ServiceContract, data: string[]) {
  if (hasCapability(service, 'batching')) {
    // Use batch processing
    return await processBatch(data);
  } else {
    // Fall back to sequential processing
    return await Promise.all(data.map(item => processItem(item)));
  }
}
```

### 4. Document Required vs Optional Methods

Clearly specify which methods are required:

```typescript
export const MyContract: ServiceContract<MyService> = {
  name: 'my-service',
  version: '1.0.0',
  
  // These must be present
  requiredMethods: ['execute', 'validate'],
  
  // These are optional enhancements
  optionalMethods: ['batch', 'stream'],
  
  // ...
};
```

## Testing with Service Contracts

Service contracts make testing easier by enabling service mocking:

```typescript
import { describe, it, expect } from 'vitest';
import { validateService, SecretsContract } from '@quarry-systems/drift-core';

describe('My Feature', () => {
  it('should work with mock secrets service', async () => {
    // Create a mock service that satisfies the contract
    const mockSecrets = {
      resolve: async (key: string) => `mock-${key}`,
    };
    
    // Verify the mock is valid
    const result = validateService(SecretsContract, mockSecrets);
    expect(result.valid).toBe(true);
    
    // Use the mock in your test
    const secret = await mockSecrets.resolve('API_KEY');
    expect(secret).toBe('mock-API_KEY');
  });
});
```

## Migration Guide

If you have existing services without contracts, follow these steps:

### 1. Define the Contract

Create a contract for your existing service interface:

```typescript
// Before: Just an interface
interface MyService {
  doSomething(): Promise<void>;
}

// After: Add a contract
export const MyServiceContract: ServiceContract<MyService> = {
  name: 'my-service',
  version: '1.0.0',
  requiredMethods: ['doSomething'],
  validate(instance: unknown): instance is MyService {
    return (
      typeof instance === 'object' &&
      instance !== null &&
      'doSomething' in instance &&
      typeof (instance as Record<string, unknown>)['doSomething'] === 'function'
    );
  },
};
```

### 2. Add Validation

Add validation at service registration:

```typescript
// Before: No validation
const service = new MyServiceImpl();

// After: Validate on registration
const service = new MyServiceImpl();
const result = validateService(MyServiceContract, service);

if (!result.valid) {
  throw new Error('Service validation failed');
}
```

### 3. Version Your Services

Add semantic versioning to track breaking changes:

```typescript
// v1.0.0 - Initial release
export const MyServiceContract_v1: ServiceContract<MyServiceV1> = {
  name: 'my-service',
  version: '1.0.0',
  // ...
};

// v2.0.0 - Breaking change (new required method)
export const MyServiceContract_v2: ServiceContract<MyServiceV2> = {
  name: 'my-service',
  version: '2.0.0',
  // ...
};
```

## API Reference

See the [API documentation](../../docs/api-reference/service-contracts.md) for complete details.

## Examples

- [Secrets Service Example](./secrets-example.ts)
- [HTTP Service Example](./http-example.ts)
- [Custom Vector Service Example](./vector-example.ts)
