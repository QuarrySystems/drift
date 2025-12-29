# Service Injection Guide

Runtime service injection enables you to provide service implementations at Manager creation time, overriding plugin defaults. This is critical for testing, multi-environment deployments, and flexible service composition.

---

## Table of Contents

1. [Overview](#overview)
2. [Core Concepts](#core-concepts)
3. [Basic Usage](#basic-usage)
4. [Service Scoping](#service-scoping)
5. [Merge Strategies](#merge-strategies)
6. [Required Services](#required-services)
7. [Advanced Patterns](#advanced-patterns)
8. [API Reference](#api-reference)
9. [Best Practices](#best-practices)
10. [Testing](#testing)

---

## Overview

Service injection allows you to:

- **Override plugin services** at runtime
- **Inject test doubles** for unit testing
- **Scope services** globally or per-run
- **Validate required services** at Manager creation
- **Configure merge behavior** when conflicts occur

### Why Service Injection?

```typescript
// ❌ Without service injection - services hardcoded in plugins
const plugin = {
  services: {
    secrets: productionSecretsAdapter  // Can't swap for testing
  }
};

// ✅ With service injection - flexible service composition
const manager = createManager(graphDef, {
  services: {
    secrets: testSecretsAdapter  // Easy to swap per environment
  }
});
```

---

## Core Concepts

### Service Registry

A `ServiceRegistry` is a record of service name to service instance, factory, or definition:

```typescript
type ServiceRegistry = Record<string, unknown | ServiceFactory | ServiceDefinition>;
```

### Service Scoping

Services can be **global** (shared across all runs) or **per-run** (created fresh for each execution):

```typescript
type ServiceScope = 'global' | 'per-run';
```

### Service Factory

A factory function that creates per-run service instances:

```typescript
type ServiceFactory<T> = (runContext: ServiceRunContext) => T | Promise<T>;

interface ServiceRunContext {
  runId: string;
  graphId: string;
  initialData?: Record<string, unknown>;
  timestamp: number;
}
```

### Service Definition

Explicit service configuration with metadata:

```typescript
interface ServiceDefinition<T> {
  instance: T | ServiceFactory<T>;
  scope?: ServiceScope;
  required?: boolean;
  metadata?: Record<string, unknown>;
}
```

---

## Basic Usage

### Plugin Services (Defaults)

Plugins provide default service implementations:

```typescript
import { ManagedCyclicGraph } from '@quarry-systems/drift-core';

const myPlugin = {
  name: 'my-plugin',
  services: {
    secrets: envSecretsAdapter,
    store: memoryStoreAdapter,
    http: fetchHttpAdapter
  }
};

const graphDef = new ManagedCyclicGraph()
  .use(myPlugin)
  .build();
```

### Runtime Override

Override plugin services at Manager creation:

```typescript
import { createManager } from '@quarry-systems/drift-core';

const manager = createManager(graphDef, {
  services: {
    secrets: vaultSecretsAdapter,  // Overrides plugin default
    // store and http use plugin defaults
  }
});
```

### Accessing Services in Nodes

Services are available in the execution context:

```typescript
const myNode = {
  id: 'fetch-data',
  async action(ctx) {
    // Access injected services
    const apiKey = await ctx.services.secrets.resolve('API_KEY');
    const response = await ctx.services.http.get('https://api.example.com', {
      headers: { Authorization: `Bearer ${apiKey}` }
    });
    
    return { data: response.data };
  }
};
```

---

## Service Scoping

### Global Services (Default)

Global services are created once and shared across all runs:

```typescript
const manager = createManager(graphDef, {
  services: {
    // Global service - same instance for all runs
    database: new DatabaseConnection({
      host: 'localhost',
      port: 5432
    })
  }
});
```

### Per-Run Services

Per-run services are created fresh for each execution using factories:

```typescript
import { defineService } from '@quarry-systems/drift-core';

const manager = createManager(graphDef, {
  services: {
    // Per-run service - new instance per execution
    auth: defineService(
      (runContext) => ({
        userId: `user-${runContext.runId}`,
        sessionId: generateSessionId(),
        createdAt: runContext.timestamp
      }),
      { scope: 'per-run' }
    )
  }
});
```

### Async Factories

Factories can be async for services requiring initialization:

```typescript
const manager = createManager(graphDef, {
  services: {
    auth: defineService(
      async (runContext) => {
        const session = await createSession(runContext.runId);
        return {
          sessionId: session.id,
          token: await session.getToken()
        };
      },
      { scope: 'per-run' }
    )
  }
});
```

### Plain Factory Functions

You can use plain functions - they're automatically treated as per-run:

```typescript
const manager = createManager(graphDef, {
  services: {
    // Automatically scoped as per-run
    logger: (runContext) => createLogger({
      runId: runContext.runId,
      timestamp: runContext.timestamp
    })
  }
});
```

---

## Merge Strategies

Control what happens when both plugin and runtime provide the same service:

### Runtime Overrides (Default)

Runtime services take precedence:

```typescript
const manager = createManager(graphDef, {
  services: {
    secrets: customSecretsAdapter
  },
  serviceMergeStrategy: 'runtime-overrides'  // Default
});
```

### Plugin Overrides

Plugin services take precedence:

```typescript
const manager = createManager(graphDef, {
  services: {
    secrets: customSecretsAdapter  // Ignored - plugin wins
  },
  serviceMergeStrategy: 'plugin-overrides'
});
```

### Error on Conflict

Throw error if services conflict:

```typescript
const manager = createManager(graphDef, {
  services: {
    secrets: customSecretsAdapter
  },
  serviceMergeStrategy: 'error-on-conflict'
});
// Error: Service conflicts detected: secrets
```

---

## Required Services

Validate that critical services are present:

```typescript
const manager = createManager(graphDef, {
  services: {
    secrets: vaultSecretsAdapter
  },
  requiredServices: ['secrets', 'store', 'http']
});
// Error: Missing required services: store, http
```

### Marking Services as Required

Use `defineService` to mark services as required:

```typescript
const plugin = {
  services: {
    secrets: defineService(
      vaultSecretsAdapter,
      { required: true }
    )
  }
};
```

---

## Advanced Patterns

### Environment-Based Services

```typescript
function createManager(graphDef, env: 'dev' | 'prod') {
  const services = env === 'prod'
    ? {
        secrets: vaultSecretsAdapter,
        store: postgresStoreAdapter,
        http: retryHttpAdapter
      }
    : {
        secrets: envSecretsAdapter,
        store: memoryStoreAdapter,
        http: mockHttpAdapter
      };
  
  return createManager(graphDef, { services });
}
```

### Service Composition

```typescript
const manager = createManager(graphDef, {
  services: {
    // Compose services with dependencies
    cache: createCacheService(),
    store: createStoreService({
      cache: createCacheService()  // Same instance
    })
  }
});
```

### Conditional Services

```typescript
const manager = createManager(graphDef, {
  services: {
    // Only inject analytics in production
    ...(process.env.NODE_ENV === 'production' && {
      analytics: analyticsService
    })
  }
});
```

### Service Metadata

```typescript
const manager = createManager(graphDef, {
  services: {
    secrets: defineService(
      vaultSecretsAdapter,
      {
        scope: 'global',
        required: true,
        metadata: {
          version: '2.0.0',
          provider: 'HashiCorp Vault',
          region: 'us-east-1'
        }
      }
    )
  }
});
```

---

## API Reference

### `defineService<T>(instance, options?)`

Create a service definition with explicit configuration.

**Parameters:**
- `instance: T | ServiceFactory<T>` - Service instance or factory
- `options?`:
  - `scope?: 'global' | 'per-run'` - Service scope (auto-detected if not provided)
  - `required?: boolean` - Whether service is required
  - `metadata?: Record<string, unknown>` - Custom metadata

**Returns:** `ServiceDefinition<T>`

**Example:**
```typescript
const authService = defineService(
  (ctx) => createAuth(ctx.runId),
  {
    scope: 'per-run',
    required: true,
    metadata: { version: '1.0.0' }
  }
);
```

### `mergeServices(pluginServices, runtimeServices, strategy?)`

Merge plugin and runtime services with conflict resolution.

**Parameters:**
- `pluginServices: Record<string, unknown>` - Services from plugins
- `runtimeServices: ServiceRegistry` - Services from runtime injection
- `strategy?: ServiceMergeStrategy` - Merge strategy (default: 'runtime-overrides')

**Returns:** `ServiceMergeResult`

```typescript
interface ServiceMergeResult {
  services: Record<string, unknown>;
  overridden: string[];
  fromPlugins: string[];
  fromRuntime: string[];
  conflicts?: string[];
}
```

### `resolveServicesForRun(services, runContext)`

Resolve services for a specific run, invoking per-run factories.

**Parameters:**
- `services: ServiceRegistry` - Service registry (may contain factories)
- `runContext: ServiceRunContext` - Context for the current run

**Returns:** `Promise<Record<string, unknown>>`

### `validateRequiredServices(services, requiredServices)`

Validate that required services are present.

**Parameters:**
- `services: Record<string, unknown>` - Available services
- `requiredServices: string[]` - List of required service names

**Throws:** Error if required services are missing

---

## Best Practices

### 1. Use Type-Safe Service Contracts

Define service interfaces and validate at runtime:

```typescript
import { SecretsContract, validateService } from '@quarry-systems/drift-core';

const secrets = mySecretsAdapter;
const result = validateService(SecretsContract, secrets);

if (!result.valid) {
  throw new Error(`Invalid secrets service: ${result.errors.join(', ')}`);
}
```

### 2. Prefer Global Services for Stateful Resources

```typescript
// ✅ Good - database connection is global
const manager = createManager(graphDef, {
  services: {
    database: new DatabaseConnection()  // Shared connection pool
  }
});

// ❌ Bad - creates new connection per run
const manager = createManager(graphDef, {
  services: {
    database: () => new DatabaseConnection()  // Connection leak!
  }
});
```

### 3. Use Per-Run Services for Request-Scoped Data

```typescript
// ✅ Good - auth is per-run
const manager = createManager(graphDef, {
  services: {
    auth: (ctx) => ({
      userId: extractUserId(ctx.initialData),
      permissions: loadPermissions()
    })
  }
});
```

### 4. Validate Services Early

```typescript
const manager = createManager(graphDef, {
  services: {
    secrets: vaultSecretsAdapter,
    store: postgresStoreAdapter
  },
  requiredServices: ['secrets', 'store', 'http']  // Fail fast
});
```

### 5. Document Service Dependencies

```typescript
/**
 * MyPlugin requires the following services:
 * - secrets: Secret resolution (SecretsContract)
 * - store: Data persistence (StoreContract)
 * - http: HTTP client (HttpContract)
 */
const myPlugin = {
  name: 'my-plugin',
  services: {
    secrets: defaultSecretsAdapter
  }
};
```

### 6. Use Factories for Expensive Initialization

```typescript
const manager = createManager(graphDef, {
  services: {
    // Only create ML model when needed
    mlModel: async (ctx) => {
      const model = await loadMLModel();
      await model.warmup();
      return model;
    }
  }
});
```

---

## Testing

### Unit Testing with Mock Services

```typescript
import { describe, it, expect } from 'vitest';
import { createManager } from '@quarry-systems/drift-core';

describe('MyGraph', () => {
  it('should fetch user data', async () => {
    const mockSecrets = {
      resolve: async (key: string) => `mock-${key}`
    };
    
    const mockHttp = {
      get: async (url: string) => ({
        data: { id: 1, name: 'Test User' }
      })
    };
    
    const manager = createManager(myGraphDef, {
      services: {
        secrets: mockSecrets,
        http: mockHttp
      }
    });
    
    const runId = await manager.start();
    const snapshot = await manager.getSnapshot(runId);
    
    expect(snapshot.ctx.data.user).toEqual({
      id: 1,
      name: 'Test User'
    });
  });
});
```

### Integration Testing with Real Services

```typescript
describe('MyGraph Integration', () => {
  it('should work with real services', async () => {
    const manager = createManager(myGraphDef, {
      services: {
        secrets: new VaultSecretsAdapter({
          url: process.env.VAULT_URL,
          token: process.env.VAULT_TOKEN
        }),
        store: new PostgresStoreAdapter({
          connectionString: process.env.DATABASE_URL
        })
      }
    });
    
    const runId = await manager.start();
    // ... test with real services
  });
});
```

### Testing Per-Run Services

```typescript
describe('Per-Run Services', () => {
  it('should create new instance per run', async () => {
    const createdInstances: string[] = [];
    
    const manager = createManager(myGraphDef, {
      services: {
        tracker: (ctx) => {
          const id = ctx.runId;
          createdInstances.push(id);
          return { id };
        }
      }
    });
    
    await manager.start();
    await manager.start();
    
    expect(createdInstances).toHaveLength(2);
    expect(createdInstances[0]).not.toBe(createdInstances[1]);
  });
});
```

### Testing Service Validation

```typescript
describe('Service Validation', () => {
  it('should fail when required service is missing', () => {
    expect(() => {
      createManager(myGraphDef, {
        requiredServices: ['secrets', 'store']
        // Missing both services
      });
    }).toThrow(/Missing required services: secrets, store/);
  });
});
```

---

## Migration Guide

### From Plugin-Only Services

**Before:**
```typescript
const plugin = {
  services: {
    secrets: productionSecretsAdapter
  }
};

const manager = createManager(
  new ManagedCyclicGraph().use(plugin).build()
);
```

**After:**
```typescript
const plugin = {
  services: {
    secrets: defaultSecretsAdapter  // Provide sensible default
  }
};

const manager = createManager(
  new ManagedCyclicGraph().use(plugin).build(),
  {
    services: {
      secrets: productionSecretsAdapter  // Override at runtime
    }
  }
);
```

### From Context Injection

**Before:**
```typescript
const ctx = {
  services: {
    secrets: mySecretsAdapter
  }
};

await manager.start({ initialContext: ctx });
```

**After:**
```typescript
const manager = createManager(graphDef, {
  services: {
    secrets: mySecretsAdapter  // Inject at Manager level
  }
});

await manager.start();  // Services already available
```

---

## Examples

### Example 1: Multi-Environment Setup

```typescript
function createEnvironmentManager(env: 'dev' | 'staging' | 'prod') {
  const services = {
    dev: {
      secrets: new EnvSecretsAdapter(),
      store: new MemoryStoreAdapter(),
      http: new MockHttpAdapter()
    },
    staging: {
      secrets: new VaultSecretsAdapter({ url: STAGING_VAULT }),
      store: new PostgresStoreAdapter({ url: STAGING_DB }),
      http: new FetchHttpAdapter()
    },
    prod: {
      secrets: new VaultSecretsAdapter({ url: PROD_VAULT }),
      store: new PostgresStoreAdapter({ url: PROD_DB }),
      http: new RetryHttpAdapter({ maxRetries: 3 })
    }
  };
  
  return createManager(myGraphDef, {
    services: services[env],
    requiredServices: ['secrets', 'store', 'http']
  });
}
```

### Example 2: Request-Scoped Authentication

```typescript
const manager = createManager(graphDef, {
  services: {
    auth: defineService(
      async (ctx) => {
        const userId = ctx.initialData?.userId as string;
        const session = await createSession(userId);
        
        return {
          userId,
          sessionId: session.id,
          permissions: await loadPermissions(userId),
          logout: () => session.destroy()
        };
      },
      { scope: 'per-run', required: true }
    )
  }
});

// Start run with user context
await manager.start({
  initialContext: {
    data: { userId: 'user-123' }
  }
});
```

### Example 3: Service with Cleanup

```typescript
const manager = createManager(graphDef, {
  services: {
    tempStorage: defineService(
      async (ctx) => {
        const dir = await createTempDir(ctx.runId);
        
        return {
          write: (file: string, data: string) => 
            writeFile(path.join(dir, file), data),
          read: (file: string) => 
            readFile(path.join(dir, file)),
          cleanup: () => 
            rmdir(dir, { recursive: true })
        };
      },
      { scope: 'per-run' }
    )
  }
});

// Cleanup after run
const runId = await manager.start();
const snapshot = await manager.getSnapshot(runId);
await snapshot.ctx.services.tempStorage.cleanup();
```

---

## Troubleshooting

### Service Not Available in Context

**Problem:** `ctx.services.myService` is undefined

**Solutions:**
1. Check service is injected: `services: { myService: ... }`
2. Check service name matches exactly
3. Verify plugin is registered: `.use(myPlugin)`

### Factory Not Invoked

**Problem:** Per-run factory returns function instead of instance

**Solution:** Ensure factory is properly scoped:
```typescript
// ❌ Wrong - returns factory function
services: { auth: defineService(authFactory, { scope: 'global' }) }

// ✅ Correct - invokes factory per run
services: { auth: defineService(authFactory, { scope: 'per-run' }) }
```

### Service Conflicts

**Problem:** `Service conflicts detected: secrets`

**Solutions:**
1. Use `runtime-overrides` strategy (default)
2. Remove duplicate service from plugin or runtime
3. Use `plugin-overrides` if plugin should win

### Required Service Missing

**Problem:** `Missing required services: store`

**Solutions:**
1. Add service to runtime injection
2. Add service to plugin
3. Remove from `requiredServices` if not actually required

---

## See Also

- [Service Contracts Guide](../service-contracts/README.md)
- [Plugin Development Guide](../../docs/plugins.md)
- [Testing Guide](../../docs/testing.md)
- [API Documentation](../../docs/api/services.md)
