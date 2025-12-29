# MCG Licensed Package Implementation Roadmap

## Overview

This roadmap outlines the implementation plan to transform MCG from a library into a **production-grade licensed package** with comprehensive developer experience, plugin ecosystem, and enterprise features. A hosted platform will be considered as a future phase after the core package is mature.

**Current State (v0.2):**
- ✅ Core graph execution engine
- ✅ Plugin system with typed services
- ✅ Service isolation via `ctx.services`
- ✅ Lifecycle hooks (`onInit`/`onDispose`)
- ✅ Auto-generated IDs
- ✅ Comprehensive test coverage

**Target State (v1.0 - Licensed Package):**
- 🎯 Production-ready self-hosted execution
- 🎯 Middleware-based extensibility (monitoring, debugging, testing)
- 🎯 Comprehensive testing & mocking framework
- 🎯 npm-based plugin ecosystem with official plugins
- 🎯 Excellent developer experience
- 🎯 Commercial licensing (legal + packaging, not DRM)
- 🎯 Artifact store for non-JSON payloads

**Future State (v2.0+ - Hosted Platform):**
- 🔮 Multi-tenant SaaS offering
- 🔮 Distributed execution service
- 🔮 Plugin marketplace
- 🔮 Managed infrastructure

---

## Phase 1: Foundation (v0.3) - 3-4 weeks

**Goal:** Establish middleware architecture, snapshot serialization with artifact refs, runtime service injection, and commercial licensing foundation.

### 1.0 Middleware Architecture (THE SPINE)

**Why:** Single extensibility point for monitoring, debugging, testing, and tracing. Prevents invasive core rewrites.

**Tasks:**
- [ ] Define `Middleware` interface
- [ ] Implement middleware execution pipeline
- [ ] Add lifecycle hooks (node start/end, service call, error, snapshot)
- [ ] Create middleware composition utilities

**API:**
```typescript
export interface Middleware {
  name: string;
  version: string;
  
  onNodeStart?(event: NodeStartEvent): void | Promise<void>;
  onNodeEnd?(event: NodeEndEvent): void | Promise<void>;
  onServiceCall?(event: ServiceCallEvent): void | Promise<void>;
  onError?(event: ErrorEvent): void | Promise<void>;
  onSnapshot?(event: SnapshotEvent): void | Promise<void>;
}

export interface NodeStartEvent {
  nodeId: string;
  timestamp: number;
  context: Ctx;
}

export interface ServiceCallEvent {
  service: string;
  method: string;
  args: unknown[];
  timestamp: number;
}

// Usage
const manager = createManager(graphDef, {
  services: { secrets, store },
  middleware: [
    monitoringMiddleware,
    debuggingMiddleware,
    tracingMiddleware
  ]
});
```

**Benefits:**
- All observability features plug in via middleware
- Testing/mocking becomes middleware
- No core changes needed for new features
- Users can write custom middleware

**Deliverables:**
- Middleware interface and pipeline
- Event types for all lifecycle hooks
- Middleware composition utilities
- Example middleware implementations

---

### 1.1 Snapshot Serialization + Artifact Store + Data Protection

**Why:** Enable persistence and debugging without forcing all data to be JSON-safe. Real use cases need Buffers, Streams, class instances.

**Tasks:**
- [ ] Make core `Ctx` fields serializable (JSON-safe)
- [ ] Implement `ArtifactStore` interface for non-JSON payloads
- [ ] Add `ctx.artifacts` for artifact references
- [ ] Implement `ContextSerializer` with artifact support
- [ ] Add `DataProtectionPolicy` hooks (encryption/redaction at persistence boundaries)
- [ ] Add serialization tests

**API:**
```typescript
export interface ArtifactStore {
  save(artifact: Buffer | Readable | unknown): Promise<string>;
  load(ref: string): Promise<Buffer | unknown>;
  delete(ref: string): Promise<void>;
}

export interface DataProtectionPolicy {
  // Paths to treat as sensitive (JSONPath selectors)
  sensitivePaths?: string[];  // e.g., ['data.patient.*', 'data.ssn']
  
  // Hooks called at persistence boundaries
  beforeSnapshotSave?(ctx: Ctx): Promise<Ctx>;
  afterSnapshotLoad?(ctx: Ctx): Promise<Ctx>;
  
  // Redaction for logs/traces/exports
  redactForExport?(data: unknown): unknown;
  
  // Artifact encryption (always encrypt artifacts at rest)
  encryptArtifacts?: boolean;  // Default: true in production
}

export type Ctx<G, I, S> = Readonly<{
  global: G;
  injected: I;
  services: S;
  
  // JSON-safe data (recommended)
  data: Record<string, unknown>;
  
  // References to artifacts stored externally
  artifacts: Record<string, string>;  // name -> artifact ref
  
  timestamp: number;
  runId: string;
  // ...
}>;

export class ContextSerializer {
  constructor(
    private artifactStore?: ArtifactStore,
    private dataProtection?: DataProtectionPolicy
  ) {}
  
  async serialize(ctx: Ctx): Promise<string>;
  async deserialize(json: string): Promise<Ctx>;
  validate(ctx: Ctx): SerializationReport;
}

// Usage with data protection
const dataProtection: DataProtectionPolicy = {
  sensitivePaths: ['data.patient.*', 'data.ssn'],
  
  // Encrypt sensitive fields before snapshot save
  async beforeSnapshotSave(ctx) {
    // Field-level encryption at persistence boundary
    // (Implementation deferred, hooks in place)
    return ctx;
  },
  
  // Redact for logs/traces
  redactForExport(data) {
    // Replace sensitive values with '[REDACTED]'
    return redactPaths(data, this.sensitivePaths);
  },
  
  encryptArtifacts: true  // Always encrypt artifacts at rest
};

const serializer = new ContextSerializer(artifactStore, dataProtection);

// Artifacts automatically encrypted at rest
const node = async (ctx: Ctx, input: { file: Buffer }) => {
  const ref = await ctx.services.artifacts.save(input.file);
  // ^ Encrypted before storage if dataProtection.encryptArtifacts = true
  
  return {
    ...ctx,
    artifacts: { ...ctx.artifacts, processedFile: ref }
  };
};
```

**Compliance Benefits:**
- **Encryption at rest:** Snapshots and artifacts encrypted at persistence boundaries
- **Data minimization:** Sensitive paths configurable, redacted from exports
- **Audit-ready:** Hooks in place for field-level encryption when needed
- **No between-node overhead:** Encryption only at storage boundaries, not in-memory

**Implementation Notes:**
- Store plugins (SQLite, Postgres) implement `DataProtectionPolicy` hooks in `saveSnapshot()` and `getLatestSnapshot()` methods
- SQLite store will serve as reference implementation
- Hooks are optional - stores work without data protection policy
- Field-level encryption implementation deferred to when distributed execution or untrusted plugins become requirements (v2.0+)

**Breaking Changes:**
- `ctx.now` becomes `ctx.timestamp: number`
- Add `ctx.artifacts` field
- `ctx.data` is recommended to be JSON-safe, but not enforced

**Deliverables:**
- `ArtifactStore` interface
- `DataProtectionPolicy` interface in `@quarry-systems/mcg-contracts`
- `ContextSerializer` with artifact and data protection support
- Updated `RunStoreAdapter` interface with `dataProtection` field
- Reference implementation in SQLite store plugin
- In-memory store with data protection support
- Serialization test suite

---

### 1.2 Service Contract Formalization ✅ **COMPLETE**

**Why:** Define strict interfaces for all service types to enable mocking, swapping, and validation.

**Tasks:**
- [x] Create `ServiceContract` interface in `drift-contracts`
- [x] Add runtime type validation for services (`validateService`)
- [x] Create semantic versioning compatibility checker (`checkVersionCompatibility`)
- [x] Implement capability checking (`hasCapability`)
- [x] Create example service contracts (Secrets, HTTP)
- [x] Add comprehensive test suite (32 tests, 100% pass rate)
- [x] Document service contract system
- [ ] Move all adapter interfaces to `drift-contracts` - *Deferred to Phase 2*

**API:**
```typescript
export interface ServiceContract {
  name: string;
  version: string;  // Semantic version
  
  // Runtime validation (required)
  validate(instance: unknown): boolean;
  
  // Optional: structured validation with zod
  schema?: z.ZodSchema;
  
  // Capabilities
  capabilities?: {
    streaming?: boolean;
    batching?: boolean;
    caching?: boolean;
  };
}

// Example
export const SecretsContract: ServiceContract = {
  name: 'secrets',
  version: '1.0.0',
  validate(instance): boolean {
    return (
      typeof instance === 'object' &&
      instance !== null &&
      typeof instance.resolve === 'function'
    );
  },
  capabilities: {
    streaming: false,
    batching: true
  }
};

// Compatibility checking
export function isCompatible(
  required: string,  // e.g., '^1.0.0'
  provided: string   // e.g., '1.2.0'
): boolean {
  return semver.satisfies(provided, required);
}
```

**Deliverables:**
- ✅ `ServiceContract` interface with capabilities
- ✅ `ServiceValidationResult` and `VersionCompatibility` types
- ✅ Service validation utilities (`validateService`, `hasCapability`)
- ✅ Semantic version compatibility checker (supports ^, ~, >=, >)
- ✅ Example contracts: `SecretsContract`, `HttpContract`
- ✅ Comprehensive test suite (32 tests covering all scenarios)
- ✅ Service contract documentation and examples
- ✅ Exported from `@quarry-systems/drift-core` and `drift-contracts`

---

### 1.3 Runtime Service Injection + Merge Rules ✅ **COMPLETE**

**Why:** Enable services to be injected at runtime, not build time. Critical for testing and flexibility.

**Tasks:**
- [x] Update `Manager` to accept services at creation
- [x] Define explicit merge behavior for plugin vs runtime services
- [x] Add service scoping (global vs per-run)
- [x] Inject services into initial context
- [x] Update `createManager()` to support service injection
- [x] Add tests for service injection and merge rules

**API:**
```typescript
// Plugin provides default services
const plugin: Plugin = {
  name: 'my-plugin',
  services: {
    secrets: defaultSecretsAdapter,
    store: defaultStoreAdapter
  }
};

const graphDef = new ManagedCyclicGraph()
  .use(plugin)
  .build();

// Runtime services override plugin defaults
const manager = createManager(graphDef, {
  services: {
    secrets: customSecretsAdapter,  // Overrides plugin default
    // store uses plugin default
  }
});

// Service scoping
const manager = createManager(graphDef, {
  services: {
    // Global services (shared across all runs)
    secrets: secretsAdapter,
    
    // Per-run services (scoped to execution)
    auth: (runContext) => createAuthService(runContext.userId)
  }
});
```

**Merge Rules:**
1. Runtime services override plugin services
2. Missing required services fail fast with clear error
3. Optional services can be undefined
4. Service factories create per-run instances

**Benefits:**
- Same graph definition, different service implementations
- Easier testing (swap services per test)
- Enables multi-environment deployments
- Plugin defaults with runtime overrides

**Deliverables:**
- ✅ Service injection types (`ServiceRegistry`, `ServiceDefinition`, `ServiceFactory`)
- ✅ Service scoping (`ServiceScope`: 'global' | 'per-run')
- ✅ Service merge utilities (`mergeServices`, `resolveServicesForRun`)
- ✅ Service validation (`validateRequiredServices`)
- ✅ Manager integration (accepts `services`, `serviceMergeStrategy`, `requiredServices`)
- ✅ Per-run service factory support with async initialization
- ✅ Three merge strategies: `runtime-overrides`, `plugin-overrides`, `error-on-conflict`
- ✅ Comprehensive test suite (45 tests covering all scenarios)
- ✅ Service injection documentation with examples and best practices
- ✅ Exported from `@quarry-systems/drift-core` and `drift-contracts`

---

### 1.4 Commercial Licensing Foundation ✅ **COMPLETE**

**Why:** Establish legal and packaging framework early. Buyers need clear terms, not DRM.

**Tasks:**
- [x] Define license tiers and pricing
- [x] Create license terms documentation
- [x] Create license file format (signed JWT)
- [x] Implement LicenseVerifier class
- [x] Create example license files for all tiers
- [x] Add comprehensive test suite (20+ tests)
- [ ] Draft commercial license agreement (legal review) - *Deferred to legal team*
- [ ] Add LICENSE files to packages - *Deferred to package publishing*
- [ ] Set up support channel structure - *Deferred to operations*

**License Tiers:**

**Community (Free)**
- Core engine (`@quarry-systems/mcg-core`)
- Basic plugins (http, timer, secrets-env)
- Community support (GitHub Discussions)
- MIT License

**Commercial (per organization/year)**
- Right to embed/use in commercial products
- All official plugins
- Email support
- Updates and security patches
- Commercial license agreement

**Enterprise (custom pricing)**
- Everything in Commercial
- Priority support + SLA
- Security review assistance
- Roadmap influence
- On-premise packaging support
- Custom plugin development (optional)

**License File Format:**
```typescript
// Signed JWT, verified locally (offline)
export interface LicenseFile {
  tier: 'community' | 'commercial' | 'enterprise';
  organization: string;
  validUntil: string;  // ISO date
  features: string[];  // e.g., ['enterprise-plugins', 'priority-support']
  signature: string;   // Ed25519 signature
}

// Non-blocking verification
export class LicenseVerifier {
  verify(licenseFile: string): LicenseFile | null;
  
  // Never blocks execution
  // Logs warning if invalid/missing
  // Optional telemetry (license present: yes/no)
}
```

**Deliverables:**
- ✅ License tier documentation (`examples/licenses/README.md`)
- ✅ License file format specification (JWT-based)
- ✅ `LicenseVerifier` class with non-blocking verification
- ✅ License types in `@quarry-systems/drift-contracts`
- ✅ Example license files (community, commercial, enterprise)
- ✅ Comprehensive test suite (20+ tests, 100% pass rate)
- ✅ Feature checking API (`hasFeature()`, `getTier()`)
- ✅ Grace period support for expired licenses
- ⏳ Commercial license agreement (legal review pending)
- ⏳ LICENSE files in packages (publishing phase)
- ⏳ Support channel setup (operations phase)

---

### 1.5 Plugin Metadata Registry ✅ **COMPLETE**

**Why:** Foundation for plugin discovery, validation, and documentation.

**Tasks:**
- [x] Create `PluginMetadata` type
- [x] Implement `PluginRegistry` class
- [x] Add plugin validation on registration
- [x] Store plugin metadata in builder

**API:**
```typescript
export interface PluginMetadata {
  name: string;
  version: string;
  compatibleWith: string;
  
  provides: {
    nodes?: string[];
    services?: string[];
  };
  
  requires?: {
    services?: string[];
    features?: string[];
  };
  
  author?: string;
  repository?: string;
  license?: string;
}

export class PluginRegistry {
  register(plugin: Plugin): void;
  get(name: string): Plugin | undefined;
  list(): PluginMetadata[];
  validate(plugin: Plugin): ValidationResult;
}
```

**Deliverables:**
- ✅ `PluginMetadata` and `PluginValidationResult` types in `drift-contracts`
- ✅ `PluginRegistry` class with registration and validation
- ✅ Automatic metadata extraction from plugins
- ✅ Plugin name and structure validation
- ✅ Version compatibility checking with MCG
- ✅ Plugin discovery by keyword, service, or node type
- ✅ Comprehensive test suite (60+ tests covering all scenarios)
- ✅ Plugin metadata documentation with examples
- ✅ Exported from `@quarry-systems/drift-core` and `drift-contracts`

---

## Phase 2: Testing & Mocking (v0.4) - 2-3 weeks

**Goal:** Enable comprehensive testing with service mocks and replay via middleware. Essential for enterprise adoption.

### 2.1 Service Mock Framework ✅ **COMPLETE**

**Tasks:**
- [x] Create `MockService` base class
- [x] Implement mock builders for all service types
- [x] Add assertion helpers
- [x] Create test utilities package

**API:**
```typescript
import { mockSecrets, mockVectors, mockStore } from '@quarry-systems/mcg-testing';

describe('RAG workflow', () => {
  it('should retrieve and generate', async () => {
    const secrets = mockSecrets({
      'env:API_KEY': 'test-key'
    });
    
    const vectors = mockVectors()
      .query([0.1, 0.2], { topK: 5 })
      .returns([
        { id: '1', document: 'Test doc', score: 0.9 }
      ]);
    
    const graph = buildRAGGraph();
    const manager = createManager(graph, {
      services: { secrets, vectors }
    });
    
    await manager.start({ query: 'test' });
    
    expect(vectors.query).toHaveBeenCalledWith([0.1, 0.2], { topK: 5 });
  });
});
```

**Deliverables:**
- ✅ `@quarry-systems/drift-testing` package
- ✅ `MockService` and `MockBuilder` base classes
- ✅ `mockSecrets()` - Mock secrets service with fluent API
- ✅ `mockHttp()` - Mock HTTP service with REST methods
- ✅ Call tracking and assertion helpers
- ✅ Error and delay simulation
- ✅ Comprehensive test suite (50+ tests covering all scenarios)
- ✅ Complete API documentation and examples
- ✅ Exported from `@quarry-systems/drift-testing`

---

### 2.2 Service Recording & Replay (Middleware-Based) ✅ **COMPLETE**

**Tasks:**
- [x] Implement recording middleware (intercepts service calls)
- [x] Create recording file format (JSON)
- [x] Implement replay middleware
- [ ] Add CLI tool for managing recordings (deferred)

**API:**
```typescript
import { RecordingMiddleware, ReplayMiddleware } from '@quarry-systems/mcg-testing';

// Record real execution via middleware
const recorder = new RecordingMiddleware();
const manager = createManager(graph, {
  services: { vectors, secrets },
  middleware: [recorder]
});

await manager.start({ query: 'test' });
await recorder.save('./recordings/test-run.json');

// Replay later
const replayer = new ReplayMiddleware('./recordings/test-run.json');
const manager2 = createManager(graph, {
  services: { vectors, secrets },  // Real services, but calls intercepted
  middleware: [replayer]
});

await manager2.start({ query: 'test' }); // Instant, deterministic
```

**Benefits:**
- Works for any service without custom wrappers
- Records at service boundary automatically
- Replay validates call sequence matches

**Recording Format:**
```json
{
  "version": "1.0.0",
  "timestamp": "2025-12-22T15:00:00Z",
  "services": {
    "vectors": {
      "calls": [
        {
          "method": "query",
          "args": [[0.1, 0.2], { "topK": 5 }],
          "result": [{ "id": "1", "document": "...", "score": 0.9 }],
          "timestamp": 1234567890
        }
      ]
    }
  }
}
```

**Deliverables:**
- ✅ `ServiceRecorder` class for recording service calls
- ✅ `ServiceReplayer` class for replaying recorded calls
- ✅ `createRecorder()` and `createReplayer()` factory functions
- ✅ Recording file format (JSON) with metadata and call history
- ✅ Recording options (service filtering, method exclusion, max calls)
- ✅ Replay options (validation, sequence checking, argument matching)
- ✅ Replay validation with detailed error reporting
- ✅ `loadRecording()` utility for loading from JSON
- ✅ Comprehensive test suite (40+ tests covering all scenarios)
- ✅ Complete documentation with examples
- ✅ Exported from `@quarry-systems/drift-testing`
- ⏳ CLI tools (deferred to future phase)

---

## Phase 3: Operational Features (v0.5) - 2-3 weeks

**Goal:** Add monitoring, tracing, and error handling via middleware. Keep it lean.

### 3.1 Advanced Error Handling ✅ **COMPLETE**

**Tasks:**
- [x] Implement structured error types
- [x] Add error context and stack traces
- [x] Create error recovery strategies
- [x] Build error reporting utilities

**API:**
```typescript
export class MCGError extends Error {
  code: string;
  nodeId?: string;
  context?: Record<string, unknown>;
  cause?: Error;
  recoverable: boolean;
}

// Usage
try {
  await manager.start({ input: data });
} catch (error) {
  if (error instanceof MCGError) {
    console.error(`Error in node ${error.nodeId}: ${error.message}`);
    console.error('Context:', error.context);
    
    if (error.recoverable) {
      // Attempt recovery
    }
  }
}
```

**Error Types:**
- `NodeExecutionError` - Node failed to execute
- `ServiceError` - Service call failed
- `ValidationError` - Input/output validation failed
- `TimeoutError` - Execution exceeded timeout
- `CycleDetectionError` - Invalid cycle detected

**Deliverables:**
- ✅ **8 Structured Error Types** - MCGError, NodeExecutionError, ServiceError, ValidationError, TimeoutError, CycleDetectionError, ConfigurationError, ResourceError
- ✅ **Error Context Capture** - Node ID, Run ID, context data, cause chain, severity levels, timestamps
- ✅ **Retry Logic** - Exponential backoff with jitter, configurable attempts and delays
- ✅ **Circuit Breaker** - Prevent cascading failures with state management (CLOSED, OPEN, HALF_OPEN)
- ✅ **Fallback Handling** - Graceful degradation with fallback values/functions
- ✅ **Timeout Protection** - `executeWithTimeout()` for operation timeouts
- ✅ **Error Utilities** - `isMCGError()` type guard, `wrapError()` converter, `retryOnError()` for specific error types
- ✅ **JSON Serialization** - All errors serializable for logging/monitoring
- ✅ **Exported from** `@quarry-systems/drift-core`

---

### 3.2 Performance Monitoring (Middleware) ✅ **COMPLETE**

**Tasks:**
- [x] Implement metrics collection middleware
- [x] Add node-level timing
- [x] Add service call timing
- [x] JSON export first (other formats later)

**API:**
```typescript
import { MetricsMiddleware } from '@quarry-systems/mcg-monitoring';

const metrics = new MetricsMiddleware();

const manager = createManager(graph, {
  middleware: [metrics]
});

await manager.start({ input: data });

const report = metrics.getReport();
// {
//   totalDuration: 1234,
//   nodeMetrics: {
//     'node-1': { executions: 5, avgDuration: 100, maxDuration: 150 },
//     'node-2': { executions: 3, avgDuration: 200, maxDuration: 250 }
//   },
//   serviceMetrics: {
//     'vectors.query': { calls: 10, avgDuration: 50 }
//   }
// }

// Export JSON
metrics.exportJSON('./metrics.json');
```

**Deliverables:**
- ✅ **MetricsMiddleware** - Comprehensive metrics collection for nodes and services
- ✅ **Node Execution Metrics** - Executions, duration (avg/min/max), errors, success rate
- ✅ **Service Call Metrics** - Calls, duration (avg/min/max), errors, success rate
- ✅ **Run Metrics** - Per-run tracking with start/end times, status, totals
- ✅ **Metrics Report** - Complete report with summary statistics
- ✅ **JSON Export** - `toJSON()` and `exportJSON()` methods
- ✅ **Query Methods** - Get metrics for specific nodes, services, or runs
- ✅ **Configurable Options** - Control what metrics to collect, max runs to keep
- ✅ **Exported from** `@quarry-systems/drift-core`
- ⏳ Prometheus/CSV formats (deferred to post-v1.0)

---

### 3.3 Execution Tracing (Middleware) ✅ **COMPLETE**

**Tasks:**
- [x] Implement trace collection middleware
- [x] Add "pause on error" support
- [x] Create deterministic replay from trace
- [x] Export trace as HTML/JSON

**API:**
```typescript
import { TraceMiddleware } from '@quarry-systems/mcg-debugging';

const tracer = new TraceMiddleware({
  captureInputs: true,
  captureOutputs: true,
  pauseOnError: true
});

const manager = createManager(graph, {
  middleware: [tracer]
});

await manager.start({ input: data });

// Get execution trace
const trace = tracer.getTrace();
// [
//   { nodeId: 'node-1', timestamp: 1234, duration: 100, inputs: {...}, outputs: {...} },
//   { nodeId: 'node-2', timestamp: 1334, duration: 200, inputs: {...}, outputs: {...} }
// ]

// Export for viewing
tracer.exportHTML('./trace.html');
tracer.exportJSON('./trace.json');

// Replay from trace
const replayer = ReplayMiddleware.fromTrace(trace);
```

**Deliverables:**
- ✅ **TraceMiddleware** - Complete execution trace collection
- ✅ **Trace Entries** - Capture node executions with inputs/outputs, duration, status
- ✅ **Service Call Tracing** - Track all service calls within node executions
- ✅ **Pause on Error** - Automatic pause when errors occur with reason tracking
- ✅ **Resume Support** - Resume trace collection after pause
- ✅ **HTML Export** - Beautiful HTML visualization with timeline and details
- ✅ **JSON Export** - Machine-readable JSON format for analysis
- ✅ **Trace Filtering** - Filter by node, status, time range, duration
- ✅ **Trace Replay** - Use traces for deterministic replay (via recording middleware)
- ✅ **Configurable Options** - Control what to capture (inputs, outputs, service calls)
- ✅ **Exported from** `@quarry-systems/drift-core`
- ⏳ Interactive breakpoints (deferred to post-v1.0)

---

### 3.4 Graph Export & Import ✅ **COMPLETE**

**Note:** Keep this simple - JSON serialization of graph definitions.

**Tasks:**
- [x] Implement graph serialization (JSON only)
- [x] Add import/export utilities
- [x] Create graph validation

**API:**
```typescript
import { GraphExporter, GraphImporter } from '@quarry-systems/mcg-core';

// Export graph definition
const json = GraphExporter.toJSON(graphDef);
await GraphExporter.saveToFile(graphDef, './graphs/my-workflow.json');

// Import graph
const graphDef = await GraphImporter.loadFromFile('./graphs/my-workflow.json');

// Validate imported graph
const validation = GraphImporter.validate(graphDef);
if (!validation.valid) {
  console.error('Invalid graph:', validation.errors);
}
```

**Deliverables:**
- ✅ **Graph Serialization** - JSON format with metadata and versioning
- ✅ **Export Functions** - `serializeGraph()`, `exportGraph()` with pretty-print options
- ✅ **Import Functions** - `deserializeGraph()`, `importGraph()` with validation
- ✅ **Graph Validation** - Validate nodes, edges, references with detailed error reporting
- ✅ **Graph Utilities** - `cloneGraph()`, `mergeGraphs()`, `getGraphStats()`
- ✅ **Metadata Support** - ID, name, description, author, tags, timestamps
- ✅ **Conflict Resolution** - Handle node ID conflicts when merging graphs
- ✅ **Graph Statistics** - Node count, edge count, degree analysis, isolated nodes
- ✅ **Exported from** `@quarry-systems/drift-core`
- ⏳ YAML format (deferred to post-v1.0)

---

## Phase 4: Plugin Ecosystem (v0.6) - 3-4 weeks

**Goal:** Enable npm-based plugin ecosystem with official "boring" plugins.

### 4.1 Plugin CLI Tool


**Tasks:**
- [ ] Build `mcg` CLI tool
- [ ] Implement plugin scaffolding
- [ ] Add development workflow commands
- [ ] Create plugin testing utilities

**CLI:**
```bash
# Initialize new plugin
mcg plugin init my-integration
cd my-integration
npm install

# Develop locally with hot reload
mcg plugin dev

# Test plugin
mcg plugin test

# Build for distribution
mcg plugin build

# Publish to npm
npm publish
```

**Plugin Template:**
```typescript
import { Plugin } from '@quarry-systems/mcg-core';

export const myPlugin: Plugin = {
  name: '@myorg/mcg-custom',
  version: '1.0.0',
  
  nodes: {
    customNode: {
      handler: async (ctx, input) => {
        // Implementation
        return { result: 'success' };
      }
    }
  },
  
  services: {
    customService: {
      // Service implementation
    }
  }
};
```

**Deliverables:**
- `@quarry-systems/mcg-cli` package
- Plugin scaffolding templates
- Development workflow
- Testing utilities

---

### 4.2 Plugin Discovery (npm-based)

**Tasks:**
- [ ] Create plugin search utility
- [ ] Build plugin registry index
- [ ] Add compatibility checking
- [ ] Generate plugin documentation

**API:**
```typescript
import { PluginDiscovery } from '@quarry-systems/mcg-cli';

const discovery = new PluginDiscovery();

// Search npm for MCG plugins
const results = await discovery.search('payment processing');
// [
//   { 
//     name: '@quarry/mcg-stripe', 
//     version: '2.0.0',
//     downloads: 15234, 
//     description: 'Stripe payment integration',
//     compatible: true
//   },
//   { 
//     name: '@community/mcg-paypal', 
//     version: '1.5.0',
//     downloads: 3421,
//     description: 'PayPal integration',
//     compatible: true
//   }
// ]

// Get plugin details
const details = await discovery.getDetails('@quarry/mcg-stripe');

// Install plugin
await discovery.install('@quarry/mcg-stripe', '2.0.0');
```

**Discovery Mechanism:**
- Use npm keywords: `mcg-plugin`, `managed-cyclic-graph`
- Parse package.json metadata
- Check compatibility with current MCG version
- Aggregate download stats from npm

**Deliverables:**
- Plugin search utility
- npm-based discovery
- Compatibility checker
- Plugin documentation generator

---

### 4.3 Official "Boring" Plugins

**Tasks:**
- [ ] Create official plugin packages
- [ ] Document plugin APIs
- [ ] Build example integrations
- [ ] Establish plugin best practices

**Official Plugins (Priority Order):**
```
@quarry-systems/
├── mcg-http                 # HTTP requests (fetch wrapper)
├── mcg-timer                # Delays/scheduling/cron
├── mcg-secrets-env          # Environment variables
├── mcg-store-sqlite         # SQLite storage
├── mcg-queue-memory         # In-memory queue (testing)
├── mcg-openai               # OpenAI integration
├── mcg-anthropic            # Anthropic integration
├── mcg-secrets-aws          # AWS Secrets Manager (enterprise)
├── mcg-store-postgres       # PostgreSQL storage (enterprise)
└── mcg-vector-chroma        # Chroma vector store (enterprise)
```

**Focus:** Get 5-6 "boring but essential" plugins working perfectly before exotic ones.

**Deliverables:**
- 5-6 essential official plugins
- Plugin development guide
- Example integrations
- Best practices documentation

---

## Phase 5: Production Polish (v0.7) - 2-3 weeks

**Goal:** Documentation, TypeScript polish, and final hardening for v1.0 release.

### 5.1 Comprehensive Documentation

**Tasks:**
- [ ] Write getting started guide
- [ ] Create API reference
- [ ] Build example gallery
- [ ] Record video tutorials

**Documentation Structure:**
```
docs/
├── getting-started/
│   ├── installation.md
│   ├── first-graph.md
│   └── core-concepts.md
├── guides/
│   ├── testing.md
│   ├── debugging.md
│   ├── monitoring.md
│   └── plugins.md
├── api/
│   ├── graph-builder.md
│   ├── manager.md
│   ├── context.md
│   └── services.md
├── examples/
│   ├── rag-pipeline.md
│   ├── data-processing.md
│   └── workflow-automation.md
└── plugins/
    ├── creating-plugins.md
    ├── plugin-api.md
    └── best-practices.md
```

**Deliverables:**
- Complete documentation site
- API reference
- 20+ examples
- Video tutorials

---

### 5.2 TypeScript Excellence

**Tasks:**
- [ ] Improve type inference
- [ ] Add comprehensive JSDoc
- [ ] Create type utilities
- [ ] Build type testing

**Type Improvements:**
```typescript
// Better type inference
const graph = new ManagedCyclicGraph<{
  global: { apiKey: string };
  injected: { userId: string };
}>()
  .addNode('fetch', async (ctx, input: { url: string }) => {
    // ctx.global.apiKey is typed
    // input.url is typed
    return { data: '...' };
  })
  .build();

// Type-safe service contracts
const manager = createManager(graph, {
  services: {
    secrets: secretsAdapter,  // Type-checked
    store: storeAdapter       // Type-checked
  }
});
```

**Deliverables:**
- Enhanced type inference
- Complete JSDoc coverage
- Type utilities
- Type tests

---

### 5.3 Performance Optimization

**Tasks:**
- [ ] Profile and optimize hot paths
- [ ] Reduce memory footprint
- [ ] Optimize serialization
- [ ] Add performance benchmarks

**Targets:**
- Node execution overhead: <1ms
- Context serialization: <10ms for typical graphs
- Memory usage: <50MB for typical workflows
- Startup time: <100ms

**Deliverables:**
- Performance benchmarks
- Optimization guide
- Memory profiling tools

---

### 5.4 License Verification (Optional, Non-Blocking)

**Tasks:**
- [ ] Implement local license file verification
- [ ] Add graceful warnings for missing/invalid licenses
- [ ] Optional telemetry (license present: yes/no)
- [ ] Document license file format

**Implementation:**
```typescript
import { LicenseVerifier } from '@quarry-systems/mcg-license';

const verifier = new LicenseVerifier();

// Non-blocking verification
const license = verifier.verify('./license.jwt');

if (!license) {
  console.warn('No valid license found. Using community features.');
  console.warn('Visit https://mcg.quarry.systems/license for commercial licensing.');
}

// Never blocks execution
// Logs warning only
```

**Deliverables:**
- Local license verification (offline)
- Graceful degradation
- No phone-home required
- (Customer portal deferred to post-v1.0)

---

## Phase 6: v1.0 Release - 1 week

**Goal:** Final polish and public release.

### 6.1 Release Preparation

**Tasks:**
- [ ] Security audit
- [ ] Performance testing
- [ ] Documentation review
- [ ] Example validation

### 6.2 Launch Activities

**Tasks:**
- [ ] Publish to npm
- [ ] Launch website
- [ ] Write launch blog post
- [ ] Submit to Product Hunt
- [ ] Announce on social media

### 6.3 Post-Launch Support

**Tasks:**
- [ ] Monitor issues
- [ ] Respond to feedback
- [ ] Release patches as needed
- [ ] Plan v1.1 features

---

## Future: Hosted Platform (v2.0+) - 6+ months later

**Note:** These features are deferred until the licensed package is mature and has proven market fit.

### Potential Features:
- Multi-tenant SaaS offering
- Distributed execution service
- Managed infrastructure
- Plugin marketplace with revenue sharing
- Advanced analytics dashboard
- Team collaboration features

**Decision Point:** Evaluate hosted platform need after:
- 100+ licensed customers
- 50+ community plugins
- Proven enterprise adoption
- Clear demand for managed service

---

## Dependencies & Critical Path

```mermaid
graph TD
    A[Phase 1: Foundation] --> B[Phase 2: Testing]
    A --> C[Phase 3: Enterprise]
    
    B --> D[Phase 4: Plugins]
    C --> D
    
    D --> E[Phase 5: Production]
    E --> F[Phase 6: v1.0 Release]
    
    F -.-> G[Future: Hosted Platform]
    
    style A fill:#90EE90
    style B fill:#90EE90
    style C fill:#FFE4B5
    style D fill:#FFE4B5
    style E fill:#FFB6C1
    style F fill:#FFB6C1
    style G fill:#D3D3D3
```

**Critical Path:**
1. Context Serialization (Phase 1.1) - **Blocks debugging and export**
2. Service Contracts (Phase 1.2) - **Blocks mocking and plugins**
3. Runtime Service Injection (Phase 1.3) - **Blocks testing**
4. Service Mocking (Phase 2.1) - **Blocks enterprise adoption**
5. Plugin CLI (Phase 4.1) - **Blocks ecosystem growth**

---

## Milestones & Timeline

| Milestone | Target | Dependencies | Risk |
|-----------|--------|--------------|------|
| **v0.3: Foundation** | Week 4 | None | Low |
| **v0.4: Testing** | Week 7 | v0.3 | Low |
| **v0.5: Operational** | Week 10 | v0.3, v0.4 | Low |
| **v0.6: Plugins** | Week 14 | v0.3, v0.4 | Medium |
| **v0.7: Polish** | Week 17 | v0.6 | Low |
| **v1.0: Release** | Week 18 | v0.7 | Low |

**Total Timeline:** ~4-5 months to v1.0 (licensed package)

**Hosted Platform (v2.0+):** Evaluate 6+ months after v1.0 release based on:
- 100+ licensed customers
- 50+ community plugins
- Proven enterprise adoption
- Clear demand for managed service

---

## Success Metrics

### Phase 1 (Foundation)
- [ ] 100% of contexts are serializable
- [ ] All service contracts documented
- [ ] Zero breaking changes to existing plugins

### Phase 2 (Testing)
- [ ] All core services have mock implementations
- [ ] Test execution 10x faster with mocks
- [ ] Recording/replay works for 100% of service calls

### Phase 3 (Enterprise)
- [ ] Error context captured for 100% of failures
- [ ] Performance overhead <5% with monitoring
- [ ] Debug traces exportable in multiple formats

### Phase 4 (Plugins)
- [ ] 20+ official plugins published
- [ ] Plugin CLI supports full development workflow
- [ ] Sandbox prevents 100% of malicious actions in tests

### Phase 5 (Production)
- [ ] Documentation covers 100% of public API
- [ ] TypeScript inference works without explicit types
- [ ] Performance meets all targets

### v1.0 (Release)
- [ ] 50+ beta testers
- [ ] <5 critical bugs in beta period
- [ ] 90%+ positive feedback from beta users

---
## Risk Mitigation

### High-Risk Items

**1. Middleware Architecture Adoption**
- **Risk:** Middleware pattern might not cover all use cases
- **Mitigation:** 
  - Design middleware hooks early with broad event coverage
  - Build 3-4 real middleware implementations (metrics, tracing, recording) to validate
  - Allow middleware composition and ordering
  - Escape hatch: core can still add features if middleware insufficient

**2. Plugin Security (Deferred but Important)**
- **Risk:** Malicious plugins could compromise user systems
- **Mitigation:**
  - Manifest-based permissions + warnings (v1.0)
  - Clear documentation on plugin trust model
  - Community reporting system
  - True sandboxing (separate process) deferred to post-v1.0
  - Focus on "verified" official plugins first

**3. Commercial Licensing Friction**
- **Risk:** License validation creates procurement or technical friction
- **Mitigation:**
  - Non-blocking, offline verification only
  - Generous free tier (community edition)
  - Clear value proposition for paid tiers
  - No phone-home requirements
  - Per-organization pricing (not per-dev)

**4. Breaking Changes**
- **Risk:** New features break existing code
- **Mitigation:**
  - Semantic versioning from v1.0
  - Deprecation warnings (3-6 months)
  - Migration guides for each version
  - Compatibility checking in plugin registry

**4. Competition**
- **Risk:** Existing workflow engines have market share
- **Mitigation:**
  - Focus on unique value (cyclic graphs, type safety)
  - Superior developer experience
  - Comprehensive plugin ecosystem
  - Strong documentation

---

## Critical Path to Sellable v1.0 (Quick Reference)

### v0.3 (Foundation) - 3-4 weeks
1. **Middleware/event bus** (the spine for all observability)
2. **Snapshot serialization with artifact refs** (not forcing JSON everywhere)
3. **Runtime service injection + merge rules** (testing + flexibility)
4. **Service contracts + runtime validation** (plugin compatibility)
5. **Commercial licensing foundation** (legal + packaging, not DRM)
6. Plugin metadata registry (minimal)

### v0.4 (Testing) - 2-3 weeks
7. `@quarry-systems/mcg-testing` mocks
8. **Recorder/replay via middleware** (intercepts service calls automatically)

### v0.5 (Operational) - 2-3 weeks
9. **Structured errors + error envelopes**
10. **Metrics middleware** (JSON export first)
11. **Trace middleware** (HTML/JSON export, pause on error)
12. Graph export/import (JSON only)

### v0.6 (Ecosystem) - 3-4 weeks
13. **`mcg` CLI:** init/test/build
14. **Official "boring" plugins:** http, timer, secrets-env, store-sqlite, queue-memory
15. **npm-based plugin discovery** (keywords + compatibility check)

### v0.7 (Polish) - 2-3 weeks
16. **Documentation site** (getting started, API reference, examples)
17. **TypeScript excellence** (inference, JSDoc, type utilities)
18. **Performance optimization** (benchmarks, profiling)
19. **License verification** (optional, non-blocking)

### v1.0 (Release) - 1 week
20. Security audit, final testing, launch

**Result:** Sellable licensed package in **4-5 months** instead of 8+ months.

---

## Appendix: Package Structure

```
@quarry-systems/
├── mcg-core                 # Core graph engine (current)
├── mcg-contracts            # Type definitions and interfaces
├── mcg-testing              # Mock framework and replay
├── mcg-monitoring           # Performance monitoring
├── mcg-debugging            # Execution debugging
├── mcg-cli                  # CLI tool
└── mcg-license              # License validation

Official Plugins:
├── mcg-http                 # HTTP requests
├── mcg-timer                # Delays/scheduling
├── mcg-secrets-env          # Environment variables
├── mcg-store-sqlite         # SQLite storage
├── mcg-queue-memory         # In-memory queue
├── mcg-openai               # OpenAI integration
├── mcg-anthropic            # Anthropic integration
├── mcg-secrets-aws          # AWS Secrets Manager (enterprise)
├── mcg-store-postgres       # PostgreSQL storage (enterprise)
└── mcg-vector-chroma        # Chroma vector store (enterprise)
```

---

## Next Steps

### Immediate (This Week)
1. Review and approve roadmap
2. Create GitHub project board
3. Set up milestone tracking
4. Assign Phase 1 tasks

### Short-term (Next Month)
1. Implement Phase 1.1 (Context Serialization)
2. Draft service contract specifications
3. Create Phase 1 test plan
4. Begin documentation updates

### Medium-term (Next Quarter)
1. Complete Phase 1 (Foundation)
2. Complete Phase 2 (Testing)
3. Begin Phase 3 (Enterprise Features)
4. Recruit beta testers

---

## Implementation Decisions

### Migration Approach
**Decision:** Lean migration with **NO backward compatibility**
- Remove old code and replace with new implementations
- Breaking changes acceptable for v0.3 (pre-v1.0)
- No deprecation period - clean break
- Migration guides provided, no automated scripts

### Approved Decisions

1. **Distribution Strategy:** Public source-available + commercial license
   - Code hosted on public GitHub
   - Community can see code, commercial use requires license
   - Clear licensing terms in repo

2. **Snapshot Storage System:** Focus on `RunStoreAdapter` interface
   - Deprecate old `SnapshotStore` interface (Manager-level API)
   - SQLite plugin as reference implementation
   - In-memory store for testing

3. **Middleware Hooks:** Observer pattern with timing support
   - Add `onServiceCallEnd` for timing measurements
   - `onSnapshot` fires after data protection applied
   - Middleware observes only (no modification) for v1.0

4. **Artifact Store Backends:** Filesystem first, S3-compatible later
   - Filesystem (local dev) - Phase 1.1
   - In-memory (testing) - Phase 1.1
   - S3-compatible (production) - Phase 3/4

5. **License File Format:** Ed25519 signed JWT
   - Ed25519 for signing (smaller, faster than RSA)
   - Public key embedded in `@quarry-systems/mcg-license` package
   - Check `./mcg-license.jwt`, then `MCG_LICENSE_FILE` env var
   - Non-blocking verification with graceful warnings

6. **Pricing Model:** Per-organization/year
   - Commercial tier: $2,500-5,000/org/year
   - Enterprise tier: custom pricing based on scale
   - Simpler procurement than per-dev/month

7. **Plugin Licensing:** Allow both open source and proprietary
   - Official plugins are open source
   - Community plugins can be proprietary with clear licensing

8. **Multi-language Support:** TypeScript only for v1.0
   - Evaluate Python/Go clients based on demand post-v1.0

9. **HIPAA/SOC2 Compliance Strategy:** Practical compliance, not crypto theater
   - **v1.0 Approach:**
     - Encryption at rest (snapshots, artifacts, logs) - storage layer
     - Encryption in transit (TLS everywhere)
     - Data minimization + redaction (sensitive paths, configurable)
     - Audit logging (who accessed what, when)
     - `DataProtectionPolicy` hooks in place for future field-level encryption
   - **NOT v1.0:** Encryption between nodes (no security benefit in same-process)
   - **When to add field-level encryption:** Distributed execution or untrusted plugins (v2.0+)

---

**Document Version:** 1.1  
**Last Updated:** 2025-12-24  
**Owner:** MCG Core Team  
**Status:** Draft - Pending Approval
