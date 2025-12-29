# MCG Platform Implementation Roadmap

## Overview

This roadmap outlines the implementation plan to transform MCG from a library into a production-grade platform with distributed execution, plugin ecosystem, and enterprise features.

**Current State (v0.2):**
- ✅ Core graph execution engine
- ✅ Plugin system with typed services
- ✅ Service isolation via `ctx.services`
- ✅ Lifecycle hooks (`onInit`/`onDispose`)
- ✅ Auto-generated IDs
- ✅ Comprehensive test coverage

**Target State (v1.0+):**
- 🎯 Distributed/hosted execution
- 🎯 Plugin registry and marketplace
- 🎯 Service mocking/replay
- 🎯 Multi-tenant isolation
- 🎯 Third-party plugin ecosystem

---

## Phase 1: Foundation (v0.3) - 4-6 weeks

**Goal:** Establish core infrastructure for serialization, context injection, and service contracts.

### 1.1 Context Serialization

**Why:** Enable distributed execution by making context transferable across processes/machines.

**Tasks:**
- [ ] Make `Ctx` fully serializable (JSON-safe)
- [ ] Remove non-serializable fields (Date → timestamp, functions → references)
- [ ] Implement `ContextSerializer` utility
- [ ] Add serialization tests

**API:**
```typescript
export class ContextSerializer {
  static serialize(ctx: Ctx): string;
  static deserialize(json: string): Ctx;
  static validate(ctx: Ctx): SerializationReport;
}

// Usage
const json = ContextSerializer.serialize(ctx);
const restored = ContextSerializer.deserialize(json);
```

**Breaking Changes:**
- `ctx.now` becomes `ctx.timestamp: number`
- Custom objects in `ctx.data` must be JSON-serializable

---

### 1.2 Service Contract Formalization

**Why:** Define strict interfaces for all service types to enable mocking and swapping.

**Tasks:**
- [ ] Move all adapter interfaces to `@quarry-systems/mcg-contracts`
- [ ] Add runtime type validation for services
- [ ] Create `ServiceContract` type with metadata
- [ ] Document service lifecycle contracts

**API:**
```typescript
export interface ServiceContract<T = any> {
  name: string;
  version: string;
  interface: T;
  
  // Runtime validation
  validate(instance: unknown): instance is T;
  
  // Capabilities
  capabilities?: {
    streaming?: boolean;
    batching?: boolean;
    caching?: boolean;
  };
}

// Example
export const SecretsContract: ServiceContract<SecretsAdapter> = {
  name: 'secrets',
  version: '1.0.0',
  interface: {} as SecretsAdapter,
  validate(instance): instance is SecretsAdapter {
    return typeof instance.resolve === 'function';
  }
};
```

**Deliverables:**
- `@quarry-systems/mcg-contracts` v0.3.0
- Service validation utilities
- Migration guide for existing services

---

### 1.3 Manager Context Injection

**Why:** Enable services to be injected at runtime, not build time.

**Tasks:**
- [ ] Update `Manager` to accept services at creation
- [ ] Inject services into initial context
- [ ] Update `createManager()` to support service injection
- [ ] Add tests for service injection

**API:**
```typescript
// Current (build-time services)
const graph = new ManagedCyclicGraph()
  .use({ services: { secrets, store } })
  .build();

// New (runtime services)
const graphDef = new ManagedCyclicGraph()
  .build();

const manager = createManager(graphDef, {
  services: {
    secrets: secretsAdapter,
    store: storeAdapter
  }
});
```

**Benefits:**
- Same graph definition, different service implementations
- Easier testing (swap services per test)
- Enables multi-tenant isolation

---

### 1.4 Plugin Metadata Registry

**Why:** Foundation for plugin discovery and validation.

**Tasks:**
- [ ] Create `PluginMetadata` type
- [ ] Implement `PluginRegistry` class
- [ ] Add plugin validation on registration
- [ ] Store plugin metadata in builder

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
- Plugin metadata extraction
- Validation rules
- Compatibility checking

---

## Phase 2: Service Mocking & Testing (v0.4) - 3-4 weeks

**Goal:** Enable comprehensive testing with service mocks and replay.

### 2.1 Service Mock Framework

**Tasks:**
- [ ] Create `MockService` base class
- [ ] Implement mock builders for all service types
- [ ] Add assertion helpers
- [ ] Create test utilities package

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
- `@quarry-systems/mcg-testing` package
- Mock implementations for all core services
- Testing guide

---

### 2.2 Service Recording & Replay

**Tasks:**
- [ ] Implement `ServiceRecorder` wrapper
- [ ] Create recording file format (JSON)
- [ ] Implement `ServiceReplay` player
- [ ] Add CLI tool for managing recordings

**API:**
```typescript
import { record, replay } from '@quarry-systems/mcg-testing';

// Record real execution
const recorder = record({ vectors, secrets });
const manager = createManager(graph, {
  services: recorder.services
});

await manager.start({ query: 'test' });
await recorder.save('./recordings/test-run.json');

// Replay later
const replayer = replay('./recordings/test-run.json');
const manager2 = createManager(graph, {
  services: replayer.services
});

await manager2.start({ query: 'test' }); // Instant, deterministic
```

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
- Recording/replay utilities
- CLI: `mcg record`, `mcg replay`
- Replay validation

---

## Phase 3: Multi-Tenant Isolation (v0.5) - 4-6 weeks

**Goal:** Enable safe multi-tenant execution with resource isolation.

### 3.1 Tenant Context

**Tasks:**
- [ ] Add `tenantId` to context
- [ ] Implement tenant-scoped service wrappers
- [ ] Add tenant validation middleware
- [ ] Create tenant configuration system

**API:**
```typescript
export type Ctx<G, I, S> = Readonly<{
  global: G;
  injected: I;
  services: S;
  
  // New: tenant isolation
  tenant?: {
    id: string;
    metadata: Record<string, unknown>;
    quotas?: ResourceQuotas;
  };
  
  data: Record<string, unknown>;
  // ...
}>;

// Tenant-scoped services
const tenantServices = createTenantServices({
  tenantId: 'tenant-a',
  services: {
    secrets: baseSecrets,
    store: baseStore
  }
});

// All service calls automatically scoped to tenant
await tenantServices.secrets.resolve('API_KEY');
// → Resolves from tenant-a's secret namespace
```

**Deliverables:**
- Tenant context type
- Tenant-scoped service wrappers
- Tenant isolation tests

---

### 3.2 Resource Quotas & Rate Limiting

**Tasks:**
- [ ] Implement quota tracking system
- [ ] Add rate limiting middleware
- [ ] Create quota enforcement hooks
- [ ] Build quota monitoring dashboard

**API:**
```typescript
export interface ResourceQuotas {
  maxExecutionsPerDay?: number;
  maxTokensPerDay?: number;
  maxStorageBytes?: number;
  maxConcurrentRuns?: number;
}

const quotaEnforcer = createQuotaEnforcer({
  tenantId: 'tenant-a',
  quotas: {
    maxExecutionsPerDay: 1000,
    maxTokensPerDay: 100000
  }
});

const manager = createManager(graph, {
  services: quotaEnforcer.wrap(services),
  middleware: [quotaEnforcer.middleware]
});

// Throws QuotaExceededError if limits hit
await manager.start({ input: data });
```

**Deliverables:**
- Quota tracking system
- Rate limiting middleware
- Quota exceeded error handling

---

### 3.3 Audit Logging

**Tasks:**
- [ ] Implement audit log system
- [ ] Add service call logging
- [ ] Create audit log storage adapter
- [ ] Build audit query API

**API:**
```typescript
const auditLogger = createAuditLogger({
  tenantId: 'tenant-a',
  storage: auditStore
});

const manager = createManager(graph, {
  services: auditLogger.wrap(services)
});

// All service calls logged
await manager.start({ input: data });

// Query audit logs
const logs = await auditLogger.query({
  tenantId: 'tenant-a',
  service: 'secrets',
  startTime: new Date('2025-12-01'),
  endTime: new Date('2025-12-31')
});

// Example log entry
{
  "timestamp": "2025-12-22T15:30:00Z",
  "tenantId": "tenant-a",
  "service": "secrets",
  "method": "resolve",
  "args": ["env:API_KEY"],
  "result": "***REDACTED***",
  "userId": "user-123",
  "runId": "run-456"
}
```

**Deliverables:**
- Audit logging system
- Log storage adapters
- Audit query API

---

## Phase 4: Distributed Execution (v0.6) - 8-12 weeks

**Goal:** Enable graph execution across multiple machines/processes.

### 4.1 Execution Protocol

**Tasks:**
- [ ] Define execution protocol (gRPC/HTTP)
- [ ] Implement execution client/server
- [ ] Add node distribution strategy
- [ ] Create execution coordinator

**API:**
```typescript
// Server (hosted runtime)
import { MCGServer } from '@quarry-systems/mcg-server';

const server = new MCGServer({
  port: 8080,
  services: {
    secrets: secretsAdapter,
    store: storeAdapter
  }
});

await server.start();

// Client (local development)
import { MCGClient } from '@quarry-systems/mcg-client';

const client = new MCGClient({
  endpoint: 'https://mcg.render.com',
  apiKey: process.env.MCG_API_KEY
});

const result = await client.execute(graphDef, {
  input: { query: 'test' }
});
```

**Protocol:**
```protobuf
service MCGExecutor {
  rpc Execute(ExecuteRequest) returns (ExecuteResponse);
  rpc Stream(ExecuteRequest) returns (stream ExecutionEvent);
  rpc Cancel(CancelRequest) returns (CancelResponse);
}

message ExecuteRequest {
  string graph_def = 1;  // Serialized GraphDef
  bytes context = 2;     // Serialized initial context
  map<string, bytes> services = 3;  // Service configurations
}
```

**Deliverables:**
- Execution protocol definition
- Client/server implementation
- Distribution strategy

---

### 4.2 State Persistence & Resumption

**Tasks:**
- [ ] Implement checkpoint system
- [ ] Add resume token generation
- [ ] Create state recovery logic
- [ ] Build failure recovery

**API:**
```typescript
const manager = createManager(graph, {
  checkpoint: {
    enabled: true,
    interval: 5000,  // Checkpoint every 5 seconds
    storage: checkpointStore
  }
});

const execution = await manager.start({ input: data });

// Execution fails mid-way
// Later, resume from checkpoint
const resumeToken = await checkpointStore.getLatest(execution.runId);
const manager2 = createManager(graph);
await manager2.resume(resumeToken);
```

**Deliverables:**
- Checkpoint system
- Resume token format
- Recovery logic

---

### 4.3 Distributed Node Execution

**Tasks:**
- [ ] Implement node worker pool
- [ ] Add work queue system
- [ ] Create node result aggregation
- [ ] Build distributed coordinator

**Architecture:**
```
┌─────────────┐
│ Coordinator │
└──────┬──────┘
       │
   ┌───┴───┬───────┬───────┐
   │       │       │       │
┌──▼──┐ ┌──▼──┐ ┌──▼──┐ ┌──▼──┐
│ W1  │ │ W2  │ │ W3  │ │ W4  │
└─────┘ └─────┘ └─────┘ └─────┘
Workers execute nodes in parallel
```

**API:**
```typescript
const coordinator = new DistributedCoordinator({
  workers: [
    { endpoint: 'worker-1.local:8081' },
    { endpoint: 'worker-2.local:8082' },
    { endpoint: 'worker-3.local:8083' }
  ],
  strategy: 'round-robin'  // or 'least-loaded', 'affinity'
});

const manager = createManager(graph, {
  executor: coordinator
});

// Nodes automatically distributed across workers
await manager.start({ input: data });
```

**Deliverables:**
- Worker pool implementation
- Work distribution strategy
- Result aggregation

---

## Phase 5: Plugin Registry & Marketplace (v0.7) - 6-8 weeks

**Goal:** Enable plugin discovery, installation, and distribution.

### 5.1 Plugin Registry Service

**Tasks:**
- [ ] Build registry backend (API + database)
- [ ] Implement plugin publishing workflow
- [ ] Add version management
- [ ] Create search/discovery API

**API:**
```typescript
// Publishing
import { PluginPublisher } from '@quarry-systems/mcg-cli';

const publisher = new PluginPublisher({
  apiKey: process.env.MCG_REGISTRY_KEY
});

await publisher.publish('./dist', {
  name: '@myorg/mcg-custom',
  version: '1.0.0',
  readme: './README.md',
  license: 'MIT'
});

// Discovery
import { PluginRegistry } from '@quarry-systems/mcg-registry';

const registry = new PluginRegistry();

const results = await registry.search('payment processing');
// [
//   { name: '@quarry/mcg-stripe', downloads: 15234, rating: 4.8 },
//   { name: '@community/mcg-paypal', downloads: 3421, rating: 4.2 }
// ]

const plugin = await registry.install('@quarry/mcg-stripe', '2.0.0');
```

**Registry Schema:**
```sql
CREATE TABLE plugins (
  id UUID PRIMARY KEY,
  name VARCHAR(255) UNIQUE NOT NULL,
  version VARCHAR(50) NOT NULL,
  description TEXT,
  author_id UUID REFERENCES users(id),
  compatible_with VARCHAR(50),
  provides JSONB,
  requires JSONB,
  downloads INTEGER DEFAULT 0,
  rating DECIMAL(2,1),
  published_at TIMESTAMP,
  UNIQUE(name, version)
);

CREATE TABLE plugin_versions (
  id UUID PRIMARY KEY,
  plugin_id UUID REFERENCES plugins(id),
  version VARCHAR(50) NOT NULL,
  tarball_url TEXT NOT NULL,
  checksum VARCHAR(64) NOT NULL,
  published_at TIMESTAMP
);
```

**Deliverables:**
- Registry backend service
- Publishing API
- Search/discovery API

---

### 5.2 Plugin CLI Tool

**Tasks:**
- [ ] Build `mcg` CLI tool
- [ ] Implement plugin commands
- [ ] Add project scaffolding
- [ ] Create plugin development workflow

**CLI:**
```bash
# Initialize new plugin
mcg plugin init my-integration
cd my-integration
npm install

# Develop locally
mcg plugin dev

# Test plugin
mcg plugin test

# Publish to registry
mcg plugin publish

# Install plugins
mcg plugin install @quarry/mcg-stripe
mcg plugin install @community/mcg-slack@1.2.0

# Search plugins
mcg plugin search "database"

# List installed
mcg plugin list
```

**Deliverables:**
- `@quarry-systems/mcg-cli` package
- Plugin scaffolding templates
- Development workflow

---

### 5.3 Plugin Sandboxing

**Tasks:**
- [ ] Implement plugin sandbox environment
- [ ] Add permission system
- [ ] Create security policies
- [ ] Build plugin verification

**API:**
```typescript
import { PluginSandbox } from '@quarry-systems/mcg-sandbox';

const sandbox = new PluginSandbox({
  permissions: {
    network: ['api.stripe.com', 'api.github.com'],
    filesystem: false,
    env: ['STRIPE_API_KEY'],
    maxMemory: '256MB',
    timeout: 30000
  }
});

const untrustedPlugin = await registry.install('@unknown/plugin');
const sandboxedPlugin = sandbox.wrap(untrustedPlugin);

const graph = new ManagedCyclicGraph()
  .use(sandboxedPlugin);  // Safe to use
```

**Security Policies:**
```typescript
export interface PluginPermissions {
  network?: string[] | boolean;  // Allowed domains or all
  filesystem?: string[] | boolean;  // Allowed paths or all
  env?: string[] | boolean;  // Allowed env vars or all
  
  maxMemory?: string;  // '256MB', '1GB'
  maxCpu?: number;  // CPU percentage
  timeout?: number;  // Max execution time (ms)
  
  allowDynamicImport?: boolean;
  allowEval?: boolean;
}
```

**Deliverables:**
- Sandbox implementation
- Permission system
- Security verification

---

## Phase 6: Third-Party Ecosystem (v0.8+) - Ongoing

**Goal:** Enable community contributions and ecosystem growth.

### 6.1 Plugin Certification Program

**Tasks:**
- [ ] Define certification criteria
- [ ] Build automated security scanning
- [ ] Create manual review process
- [ ] Issue verified badges

**Certification Criteria:**
- ✅ Passes automated security scan
- ✅ Has comprehensive tests (>80% coverage)
- ✅ Documented API with examples
- ✅ Follows plugin best practices
- ✅ Manual code review passed
- ✅ Maintained (updates within 90 days)

**Deliverables:**
- Certification process
- Security scanner
- Verified badge system

---

### 6.2 Plugin Marketplace

**Tasks:**
- [ ] Build marketplace UI
- [ ] Add plugin ratings/reviews
- [ ] Implement usage analytics
- [ ] Create revenue sharing (for paid plugins)

**Features:**
- Plugin browsing and search
- Installation instructions
- Usage examples
- Community ratings
- Download statistics
- Dependency visualization

**Deliverables:**
- Marketplace web app
- Analytics dashboard
- Revenue sharing system

---

### 6.3 Community & Documentation

**Tasks:**
- [ ] Create plugin development guide
- [ ] Build example plugins
- [ ] Host plugin workshops
- [ ] Establish community forums

**Resources:**
- Plugin development tutorial
- Best practices guide
- Example plugins repository
- Community Discord/Slack
- Monthly plugin showcase

**Deliverables:**
- Developer documentation
- Example plugins
- Community platform

---

## Dependencies & Critical Path

```mermaid
graph TD
    A[Phase 1: Foundation] --> B[Phase 2: Mocking]
    A --> C[Phase 3: Multi-tenant]
    A --> D[Phase 4: Distributed]
    
    B --> E[Phase 5: Registry]
    C --> E
    D --> E
    
    E --> F[Phase 6: Ecosystem]
    
    style A fill:#90EE90
    style B fill:#FFE4B5
    style C fill:#FFE4B5
    style D fill:#FFE4B5
    style E fill:#FFB6C1
    style F fill:#FFB6C1
```

**Critical Path:**
1. Context Serialization (Phase 1.1) - **Blocks distributed execution**
2. Service Contracts (Phase 1.2) - **Blocks mocking and multi-tenant**
3. Runtime Service Injection (Phase 1.3) - **Blocks multi-tenant**
4. Execution Protocol (Phase 4.1) - **Blocks distributed execution**
5. Plugin Registry (Phase 5.1) - **Blocks ecosystem**

---

## Milestones & Timeline

| Milestone | Target | Dependencies | Risk |
|-----------|--------|--------------|------|
| **v0.3: Foundation** | Week 6 | None | Low |
| **v0.4: Mocking** | Week 10 | v0.3 | Low |
| **v0.5: Multi-tenant** | Week 16 | v0.3 | Medium |
| **v0.6: Distributed** | Week 28 | v0.3, v0.4 | High |
| **v0.7: Registry** | Week 36 | v0.3, v0.4, v0.5 | Medium |
| **v0.8: Ecosystem** | Week 44+ | v0.7 | Low |

**Total Timeline:** ~10-12 months to v1.0

---

## Success Metrics

### Phase 1 (Foundation)
- [ ] 100% of contexts are serializable
- [ ] All service contracts documented
- [ ] Zero breaking changes to existing plugins

### Phase 2 (Mocking)
- [ ] All core services have mock implementations
- [ ] Test execution 10x faster with mocks
- [ ] Recording/replay works for 100% of service calls

### Phase 3 (Multi-tenant)
- [ ] Zero cross-tenant data leaks in security audit
- [ ] Quota enforcement <1ms overhead
- [ ] Audit logs capture 100% of service calls

### Phase 4 (Distributed)
- [ ] Execution works across 3+ machines
- [ ] Checkpoint/resume success rate >99%
- [ ] Distributed overhead <10% vs local

### Phase 5 (Registry)
- [ ] 50+ plugins in registry
- [ ] Plugin installation <5 seconds
- [ ] 95% of plugins pass security scan

### Phase 6 (Ecosystem)
- [ ] 100+ community plugins
- [ ] 10+ verified plugins
- [ ] 1000+ monthly active developers

---

## Risk Mitigation

### High-Risk Items

**1. Distributed Execution Complexity**
- **Risk:** Distributed systems are inherently complex
- **Mitigation:** 
  - Start with simple request/response model
  - Add streaming/checkpointing incrementally
  - Extensive testing with chaos engineering

**2. Plugin Security**
- **Risk:** Malicious plugins could compromise system
- **Mitigation:**
  - Sandboxing from day 1
  - Automated security scanning
  - Manual review for verified plugins
  - Clear permission model

**3. Breaking Changes**
- **Risk:** New features break existing code
- **Mitigation:**
  - Semantic versioning
  - Deprecation warnings (6 months)
  - Migration guides for each version
  - Automated migration tools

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
2. Begin Phase 2 (Mocking)
3. Recruit beta testers for distributed execution
4. Plan plugin registry architecture

---

## Open Questions

1. **Hosting Strategy:** Self-hosted vs managed service vs both?
2. **Pricing Model:** Open source core + paid hosted? Plugin marketplace revenue share?
3. **Plugin Licensing:** Require open source or allow proprietary?
4. **Backward Compatibility:** How long to support deprecated APIs?
5. **Multi-language Support:** Just TypeScript or add Python/Go clients?

---

## Appendix: Package Structure

```
@quarry-systems/
├── mcg-core                 # Core graph engine (current)
├── mcg-contracts            # Type definitions and interfaces
├── mcg-testing              # Mock framework and replay (Phase 2)
├── mcg-server               # Execution server (Phase 4)
├── mcg-client               # Execution client (Phase 4)
├── mcg-registry             # Plugin registry client (Phase 5)
├── mcg-cli                  # CLI tool (Phase 5)
├── mcg-sandbox              # Plugin sandboxing (Phase 5)
└── mcg-platform             # Multi-tenant platform (Phase 3+4+5)

Plugins:
├── mcg-http                 # HTTP requests
├── mcg-timer                # Delays/scheduling
├── mcg-openai               # OpenAI integration
├── mcg-secrets              # Secrets management
├── mcg-secrets-ssm          # AWS SSM secrets
├── mcg-store-sqlite         # SQLite storage
├── mcg-retrieval-sqlite     # SQLite FTS
└── mcg-vector-chroma        # Chroma vector store
```

---

**Document Version:** 1.0  
**Last Updated:** 2025-12-22  
**Owner:** MCG Core Team  
**Status:** Draft - Pending Approval
