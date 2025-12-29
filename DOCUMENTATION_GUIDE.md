# Drift Documentation Organization Guide

This guide explains how to navigate and understand the Drift API documentation.

---

## 📚 **Documentation Structure**

### **Core Packages**

| Package | Purpose | Start Here |
|---------|---------|------------|
| **drift-core** | Graph building & execution | `ManagedCyclicGraph`, `Manager` |
| **drift-contracts** | TypeScript types & schemas | `Ctx`, `Plugin`, `Middleware` |
| **drift-testing** | Testing utilities | `RecordingMiddleware`, `ReplayMiddleware` |
| **drift-ai-core** | AI agent functionality | AI-specific types and utilities |

### **Additional Guides**

Comprehensive guides are available on GitHub:

- **[Getting Started](https://github.com/quarry-systems/drift/blob/main/libs/drift/docs/getting-started.md)** - Step-by-step tutorial for building your first workflow
- **[Common Patterns](https://github.com/quarry-systems/drift/blob/main/libs/drift/docs/patterns.md)** - 7 proven workflow patterns (retry, remediation, approval, etc.)
- **[Testing Guide](https://github.com/quarry-systems/drift/blob/main/libs/drift/docs/testing.md)** - Complete testing strategies with examples
- **[Architecture](https://github.com/quarry-systems/drift/blob/main/libs/drift/docs/architecture.md)** - Deep dive into internal architecture
- **[Advanced Topics](https://github.com/quarry-systems/drift/blob/main/libs/drift/docs/advanced.md)** - Performance optimization, error recovery, advanced guards

---

## 🎯 **Learning Path**

### **1. Start: Building Your First Graph**

**Key Classes:**
- `ManagedCyclicGraph` - The fluent builder for creating graphs
- `GuardPresets` - Common guard patterns (any, all, none)

**Example:**
```typescript
import { ManagedCyclicGraph } from '@quarry-systems/drift-core';

const graph = new ManagedCyclicGraph('my-workflow')
  .node('start', { label: 'Start' })
  .node('end', { label: 'End', isEndpoint: true })
  .edge({ from: 'start', to: 'end' })
  .start('start')
  .build();
```

---

### **2. Execute: Running Your Graph**

**Key Classes:**
- `Manager` - Orchestrates graph execution
- `Traverser` - Handles node-to-node navigation

**Example:**
```typescript
import { Manager } from '@quarry-systems/drift-core';

const manager = new Manager(graph);
const result = await manager.run({ data: { /* initial data */ } });
```

---

### **3. Extend: Adding Middleware**

**Key Classes:**
- `MetricsMiddleware` - Performance tracking
- `TraceMiddleware` - Execution tracing
- `createLoggingMiddleware()` - Debug logging

**Example:**
```typescript
import { MetricsMiddleware } from '@quarry-systems/drift-core';

const metrics = new MetricsMiddleware();
const manager = new Manager(graph, { middleware: [metrics] });
```

---

### **4. Test: Recording & Replay**

**Key Classes:**
- `RecordingMiddleware` - Capture execution
- `ReplayMiddleware` - Deterministic replay

**Example:**
```typescript
import { RecordingMiddleware, ReplayMiddleware } from '@quarry-systems/drift-testing';

// Record
const recorder = new RecordingMiddleware();
await manager.run({ data: {}, middleware: [recorder] });
const recording = recorder.export();

// Replay in tests
const replayer = new ReplayMiddleware(recording);
await testManager.run({ data: {}, middleware: [replayer] });
```

---

## 🔗 **Key Concepts & Relationships**

### **Graph Building Flow**

```
ManagedCyclicGraph (builder)
  ↓ .node() / .edge() / .guard()
  ↓ .build()
Graph (definition)
  ↓
Manager (executor)
  ↓ .run()
Result
```

### **Execution Context Flow**

```
Initial Data
  ↓
Ctx (context)
  ├─ data: Graph-level state
  ├─ injected: External dependencies
  ├─ services: Injected services
  └─ propose(): Propose state changes
  ↓
Node Handler
  ↓ returns Patch
Ctx (updated)
```

### **Middleware Pipeline**

```
Request
  ↓
Middleware 1 (logging)
  ↓
Middleware 2 (metrics)
  ↓
Middleware 3 (tracing)
  ↓
Node Execution
  ↓
Middleware 3 (capture)
  ↓
Middleware 2 (measure)
  ↓
Middleware 1 (log)
  ↓
Response
```

---

## 📦 **Package Organization**

### **drift-core**

| Category | Classes/Functions | Purpose |
|----------|------------------|---------|
| **Graph Builder** | `ManagedCyclicGraph`, `GuardPresets` | Create graphs |
| **Execution** | `Manager`, `Traverser` | Run graphs |
| **Monitoring** | `MetricsMiddleware`, `TraceMiddleware` | Observe execution |
| **Services** | `ServiceInjector`, service contracts | Dependency injection |
| **Storage** | `FilesystemArtifactStore`, `InMemoryArtifactStore` | Persist artifacts |
| **Errors** | `MCGError`, `retry()`, `CircuitBreaker` | Error handling |

### **drift-contracts**

| Category | Types | Purpose |
|----------|-------|---------|
| **Core Types** | `Ctx`, `Graph`, `NodeDef`, `EdgeDef` | Fundamental structures |
| **Execution** | `Guard`, `Rule`, `Action` | Behavior definitions |
| **Extensibility** | `Plugin`, `Middleware` | Extension points |
| **Services** | `ServiceContract`, `ServiceFactory` | Service definitions |

### **drift-testing**

| Category | Classes | Purpose |
|----------|---------|---------|
| **Recording** | `RecordingMiddleware` | Capture execution |
| **Replay** | `ReplayMiddleware` | Deterministic testing |
| **Mocks** | `MockStore`, `MockSecrets`, `MockHttp` | Test doubles |

---

## 🎨 **Common Patterns**

### **Pattern 1: Retry with Circuit Breaker**

```typescript
const graph = new ManagedCyclicGraph('retry-workflow')
  .guard('canRetry', ctx => ctx.data.attempts < 3)
  .node('process', { label: 'Process' })
  .node('verify', { label: 'Verify' })
  .node('fail', { label: 'Failed', isEndpoint: true })
  .edge({ from: 'process', to: 'verify' })
  .edge({ from: 'verify', to: 'process', guards: ['!success', 'canRetry'] })
  .edge({ from: 'verify', to: 'fail', guards: ['!success', '!canRetry'] })
  .start('process')
  .build();
```

### **Pattern 2: Multi-Path Remediation**

```typescript
const graph = new ManagedCyclicGraph('remediation')
  .guard('isMinorError', ctx => ctx.data.errorSeverity === 'minor')
  .guard('isMajorError', ctx => ctx.data.errorSeverity === 'major')
  
  .node('detect', { label: 'Detect Error' })
  .node('autoFix', { label: 'Auto Fix' })
  .node('manualReview', { label: 'Manual Review' })
  .node('escalate', { label: 'Escalate', isEndpoint: true })
  
  .edge({ from: 'detect', to: 'autoFix', guards: ['isMinorError'] })
  .edge({ from: 'detect', to: 'manualReview', guards: ['isMajorError'] })
  .edge({ from: 'manualReview', to: 'escalate' })
  
  .start('detect')
  .build();
```

### **Pattern 3: Service Injection**

```typescript
const manager = new Manager(graph, {
  services: {
    http: httpService,
    db: databaseService,
    cache: redisService
  }
});

// In node handler
async function processNode(ctx) {
  const data = await ctx.services.http.get('/api/data');
  await ctx.services.cache.set('key', data);
  return { data };
}
```

---

## 🔍 **Finding What You Need**

### **I want to...**

| Goal | Look at |
|------|---------|
| Build a graph | `ManagedCyclicGraph` |
| Execute a graph | `Manager` |
| Add conditional logic | `Guard`, `GuardPresets` |
| Transform state | `Rule`, `Action` |
| Track performance | `MetricsMiddleware` |
| Debug execution | `TraceMiddleware` |
| Test deterministically | `RecordingMiddleware`, `ReplayMiddleware` |
| Inject dependencies | `Manager` options, service contracts |
| Handle errors | `MCGError`, `retry()`, `CircuitBreaker` |
| Persist state | `SnapshotStore` implementations |
| Store artifacts | `ArtifactStore` implementations |

---

## 📖 **API Reference Navigation**

### **TypeDoc Sidebar Structure**

```
drift-core/
├─ Classes/
│   ├─ ManagedCyclicGraph ⭐ Start here
│   ├─ Manager ⭐ Execute graphs
│   ├─ MetricsMiddleware
│   ├─ TraceMiddleware
│   └─ ...
├─ Interfaces/
│   ├─ Ctx ⭐ Execution context
│   ├─ Plugin
│   ├─ Middleware
│   └─ ...
└─ Functions/
    ├─ createLoggingMiddleware()
    ├─ createMetricsMiddleware()
    └─ ...

drift-testing/
├─ Classes/
│   ├─ RecordingMiddleware ⭐ Capture execution
│   ├─ ReplayMiddleware ⭐ Replay tests
│   └─ ...
└─ ...
```

---

## 💡 **Tips for Navigating TypeDoc**

1. **Use Search** - Press `/` to search for classes, functions, or types
2. **Follow @see Links** - Click cross-references to related items
3. **Check Examples** - Most classes have `@example` code blocks
4. **Read Interfaces First** - Understand types before implementations
5. **Start with Core** - `ManagedCyclicGraph` → `Manager` → `Ctx`

---

## 🚀 **Quick Reference**

### **Essential Imports**

```typescript
// Building
import { ManagedCyclicGraph, GuardPresets } from '@quarry-systems/drift-core';

// Execution
import { Manager } from '@quarry-systems/drift-core';

// Monitoring
import { MetricsMiddleware, TraceMiddleware } from '@quarry-systems/drift-core';

// Testing
import { RecordingMiddleware, ReplayMiddleware } from '@quarry-systems/drift-testing';

// Types
import type { Ctx, Plugin, Middleware } from '@quarry-systems/drift-contracts';
```

### **Minimal Example**

```typescript
import { ManagedCyclicGraph, Manager } from '@quarry-systems/drift-core';

// 1. Build
const graph = new ManagedCyclicGraph('hello')
  .node('start', { label: 'Start' })
  .node('end', { label: 'End', isEndpoint: true })
  .edge({ from: 'start', to: 'end' })
  .start('start')
  .build();

// 2. Execute
const manager = new Manager(graph);
const result = await manager.run({ data: {} });

// 3. Done!
console.log(result);
```

---

## 📚 **Further Reading**

- **README.md** - Overview and key features
- **API Reference** - Complete TypeDoc documentation
- **Examples/** - Working code examples
- **drift-testing/** - Testing guide

---

## 🤝 **Getting Help**

If you're stuck:
1. Check the `@example` blocks in the API docs
2. Look at the examples/ directory
3. Search for similar patterns in the codebase
4. Review this guide's common patterns section
