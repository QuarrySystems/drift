# Drift - Managed Cyclic Graph

> ⚠️ **Alpha Software** - API may change. Not recommended for production use yet.

**Workflow orchestration with controlled iteration.**

Drift enables capabilities that traditional DAGs and unmanaged cyclic graphs cannot provide:
- ✅ **Bounded loops** with max iterations to prevent infinite cycles
- ✅ **Convergence detection** to auto-stop when conditions are met
- ✅ **Multi-path remediation** with different strategies per failure type
- ✅ **State tracking** with full audit trail of execution paths
- ✅ **Snapshots & resume** for long-running workflows
- ✅ **Plugin system** for extensibility
- ✅ **Service injection** for testability

---

## Quick Start

```typescript
import { ManagedCyclicGraph, Manager } from '@quarry-systems/drift-core';

// Create a self-healing workflow
const graph = new ManagedCyclicGraph('auto-healer')
  .guard('isHealthy', ctx => ctx.data.serviceHealth === 'healthy')
  .guard('canRetry', ctx => ctx.data.attempts < 3)
  
  .node('detect', { label: 'Detect Issue' })
  .node('diagnose', { label: 'Diagnose Problem' })
  .node('fix', { label: 'Apply Fix' })
  .node('verify', { label: 'Verify Health' })
  .node('escalate', { label: 'Escalate', isEndpoint: true })
  
  .edge({ from: 'detect', to: 'diagnose' })
  .edge({ from: 'diagnose', to: 'fix' })
  .edge({ from: 'fix', to: 'verify' })
  .edge({ from: 'verify', to: 'detect', guards: ['!isHealthy', 'canRetry'] })
  .edge({ from: 'verify', to: 'escalate', guards: ['!isHealthy', '!canRetry'] })
  
  .start('detect')
  .build();

// Execute the workflow
const manager = new Manager(graph);
const result = await manager.run({ 
  data: { serviceHealth: 'unhealthy', attempts: 0 } 
});
```

---

## Installation

```bash
npm install @quarry-systems/drift-core
```

---

## Documentation

- **[API Reference](https://drift.quarry-systems.com)** - Complete TypeDoc API documentation
- **[Examples](./examples)** - Working code examples for common patterns
- **[Testing Guide](./drift-testing)** - Testing best practices with mock services

---

## Key Features

### 1. Managed Cycles
Control iteration with guards and max iteration limits:

```typescript
const graph = new ManagedCyclicGraph('retry-workflow')
  .guard('canRetry', ctx => ctx.data.attempts < 3)
  .node('process', { label: 'Process Data' })
  .node('verify', { label: 'Verify Result' })
  .edge({ from: 'process', to: 'verify' })
  .edge({ from: 'verify', to: 'process', guards: ['!success', 'canRetry'] })
  .start('process')
  .build();
```

### 2. Service Injection
Inject services for testability and flexibility:

```typescript
const manager = new Manager(graph, {
  services: {
    http: httpService,
    db: databaseService,
    llm: openaiService
  }
});

// In your node handler
async function processNode(ctx) {
  const response = await ctx.services.http.get('/api/data');
  return { data: response };
}
```

### 3. Middleware
Extend functionality with middleware:

```typescript
import { createLoggingMiddleware } from '@quarry-systems/drift-core';

const logging = createLoggingMiddleware({ level: 'debug' });

const manager = new Manager(graph, { 
  middleware: [logging] 
});

await manager.run({ data: {} });
```

### 3. Testing
Deterministic testing with mock services and recording/replay:

```typescript
import { RecordingMiddleware, ReplayMiddleware } from '@quarry-systems/drift-testing';

// Record actual execution
const recorder = new RecordingMiddleware();
const manager = new Manager(graph, { middleware: [recorder] });
await manager.run({ data: {} });
const recording = recorder.export();

// Replay deterministically in tests
const replayer = new ReplayMiddleware(recording);
const testManager = new Manager(graph, { middleware: [replayer] });
await testManager.run({ data: {} }); // Uses recorded responses
```

### 4. Monitoring
Track performance and execution with built-in middleware:

```typescript
import { MetricsMiddleware, TraceMiddleware } from '@quarry-systems/drift-core';

const metrics = new MetricsMiddleware();
const trace = new TraceMiddleware({ captureInputs: true, captureOutputs: true });

const manager = new Manager(graph, { 
  middleware: [metrics, trace] 
});

await manager.run({ data: {} });

// Export metrics
console.log(metrics.exportJSON());

// Export trace
console.log(trace.exportHTML());
```

---

## Library Structure

The Drift system is organized into multiple packages:

| Package | Description |
|---------|-------------|
| **drift-core** | Core graph functionality, builder, and manager |
| **drift-contracts** | TypeScript types and Zod validation schemas |
| **drift-testing** | Mock services, recording/replay, test utilities |
| **drift-ai-core** | AI agent core functionality |

---

## Examples

### RAG Pipeline
```typescript
const ragPipeline = new ManagedCyclicGraph('rag')
  .node('query', { label: 'Process Query' })
  .node('retrieve', { label: 'Retrieve Documents' })
  .node('generate', { label: 'Generate Answer' })
  .node('verify', { label: 'Verify Quality' })
  .edge({ from: 'query', to: 'retrieve' })
  .edge({ from: 'retrieve', to: 'generate' })
  .edge({ from: 'generate', to: 'verify' })
  .start('query')
  .build();
```

### Approval Flow
```typescript
const approvalFlow = new ManagedCyclicGraph('approval')
  .guard('isApproved', ctx => ctx.data.status === 'approved')
  .guard('canEscalate', ctx => ctx.data.escalationLevel < 3)
  
  .node('submit', { label: 'Submit Request' })
  .node('review', { label: 'Review' })
  .node('escalate', { label: 'Escalate' })
  .node('approve', { label: 'Approve', isEndpoint: true })
  .node('reject', { label: 'Reject', isEndpoint: true })
  
  .edge({ from: 'submit', to: 'review' })
  .edge({ from: 'review', to: 'approve', guards: ['isApproved'] })
  .edge({ from: 'review', to: 'escalate', guards: ['!isApproved', 'canEscalate'] })
  .edge({ from: 'review', to: 'reject', guards: ['!isApproved', '!canEscalate'] })
  .edge({ from: 'escalate', to: 'review' })
  
  .start('submit')
  .build();
```

More examples in [`./examples`](./examples) directory.

---

## Development

### Building
```bash
# Build all drift libraries
nx run-many --target=build --projects=drift-*

# Build specific library
nx build drift-core
```

### Testing
```bash
# Test all drift libraries
nx run-many --target=test --projects=drift-*

# Test specific library
nx test drift-core
```

### Generate Documentation
```bash
# Generate TypeDoc documentation
npm run docs:drift
```

---

## Migration from MCG

If you're migrating from the standalone `managed-cyclic-graph` package:

| Old Package | New Package |
|-------------|-------------|
| `@quarry-systems/managed-cyclic-graph` | `@quarry-systems/drift-core` |
| `@quarry-systems/mcg-contracts` | `@quarry-systems/drift-contracts` |
| `@quarry-systems/mcg-ai-core` | `@quarry-systems/drift-ai-core` |

Update your imports:
```typescript
// Old
import { ManagedCyclicGraph } from '@quarry-systems/managed-cyclic-graph';

// New
import { ManagedCyclicGraph } from '@quarry-systems/drift-core';
```

---

## License

Drift is dual-licensed under:
1. GNU Affero General Public License v3.0 (AGPL-3.0)
2. Commercial License

See LICENSE-AGPL and LICENSE-COMMERCIAL.md for details.

## Development

### Building

```bash
# Build all drift libraries
nx run-many --target=build --projects=drift-*

# Build specific library
nx build drift-core
```

### Testing

```bash
# Test all drift libraries
nx run-many --target=test --projects=drift-*

# Test specific library
nx test drift-core
```

### Adding New Features

Follow the Quarry Systems development rules:
1. Maintain DRY principles
2. Keep single responsibility per module
3. Use existing shared utilities
4. Follow TypeScript naming conventions
5. Add tests for new functionality

## Support

For issues, questions, or commercial licensing inquiries:
- Email: licensing@quarry-systems.com
- Web: https://quarry-systems.com
