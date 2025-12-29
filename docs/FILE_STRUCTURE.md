# File Structure

This document describes the organization of the Managed Cyclic Graph library.

## Overview

The codebase is organized into focused, modular components following industry best practices:

```
graphs/
├── src/                          # Source code
│   ├── core/                     # Core types and utilities
│   │   ├── skeleton.ts           # Fundamental graph types (Ctx, Graph, Node, Edge, etc.)
│   │   ├── event.ts              # Event type definitions
│   │   ├── event-bus.ts          # Event bus implementation
│   │   └── index.ts              # Core module exports
│   │
│   ├── graph-builder/            # Graph construction API
│   │   ├── types.ts              # Builder-specific types
│   │   ├── guard-presets.ts      # Common guard patterns
│   │   ├── utilities.ts          # Builder utilities
│   │   ├── visualization.ts      # Graph visualization tools
│   │   ├── builder.ts            # Main fluent API
│   │   ├── builder-core.ts       # Core build logic
│   │   ├── index.ts              # Builder module exports
│   │   └── README.md             # Builder documentation
│   │
│   ├── manager/                  # Execution orchestration
│   │   ├── types.ts              # Manager-specific types
│   │   ├── utils.ts              # Manager utilities
│   │   ├── snapshot-store.ts     # Persistence implementations
│   │   ├── traverser.ts          # Pure execution engine
│   │   ├── manager.ts            # Orchestration and lifecycle
│   │   ├── index.ts              # Manager module exports
│   │   └── README.md             # Manager documentation
│   │
│   ├── index.ts                  # Main library exports
│   │
│   └── working-version/          # Legacy code (deprecated)
│       ├── skeleton.ai.ts        # Old core types
│       ├── event.ts              # Old event types
│       ├── event-bus.ts          # Old event bus
│       └── manager.ai.ts         # Old manager (refactored into manager/)
│
├── examples/                     # Example implementations
│   ├── advanced-form.html        # Complex form with graph visualization
│   └── questionnaire.html        # Simple questionnaire example
│
├── archive/                      # Historical versions and experiments
├── dist/                         # Compiled output
├── package.json                  # Package configuration
├── tsconfig.json                 # TypeScript configuration
└── README.md                     # Main documentation
```

## Module Descriptions

### Core (`src/core/`)

**Purpose**: Fundamental types and utilities used across the entire system.

**Files**:
- `skeleton.ts` - Core type definitions (Ctx, Graph, NodeDef, EdgeDef, Guard, Rule, Action)
- `event.ts` - Event type definitions for graph and node events
- `event-bus.ts` - Event bus implementation for pub/sub patterns
- `index.ts` - Public exports

**Dependencies**: None (foundation layer)

**Used by**: graph-builder, manager

### Graph Builder (`src/graph-builder/`)

**Purpose**: Fluent API for constructing graphs with validation and visualization.

**Files**:
- `types.ts` - Configuration interfaces for nodes, edges, and graphs
- `guard-presets.ts` - Factory functions for common guard patterns
- `utilities.ts` - Helper functions (getNestedValue, randomId, etc.)
- `visualization.ts` - Graph visualization (DOT, Mermaid, analysis)
- `builder.ts` - Main fluent API class
- `builder-core.ts` - Core build logic (extends builder prototype)
- `index.ts` - Public exports
- `README.md` - Comprehensive documentation

**Dependencies**: core

**Key Features**:
- Simplified edge definition API
- Guard presets (any, fieldEquals, allComplete, etc.)
- Fluent branching and sequencing
- Visualization tools (Mermaid, DOT, analysis)
- Type-safe configuration

### Manager (`src/manager/`)

**Purpose**: Graph execution orchestration with persistence and lifecycle management.

**Files**:
- `types.ts` - Manager-specific types (RunSnapshot, SnapshotStore, etc.)
- `utils.ts` - Pure utility functions
- `snapshot-store.ts` - Persistence implementations (InMemory, Null, Composite, Base)
- `traverser.ts` - Pure execution engine for individual steps
- `manager.ts` - High-level orchestration and lifecycle
- `index.ts` - Public exports
- `README.md` - Comprehensive documentation

**Dependencies**: core

**Key Features**:
- Run lifecycle management (start, resume, abort)
- Snapshot persistence with multiple store implementations
- Event emission for monitoring
- Retry and timeout policies
- Idempotency support
- Separation of execution (Traverser) and orchestration (Manager)

### Main Export (`src/index.ts`)

**Purpose**: Single entry point for the entire library.

**Exports**:
- All core types and utilities
- Graph builder API and types
- Manager system and types

**Usage**:
```typescript
import { GraphBuilder, GuardPresets, Manager } from './src';
```

## Design Principles

### 1. Single Responsibility Principle (SRP)
Each file has one clear purpose:
- `types.ts` files contain only type definitions
- `utils.ts` files contain only pure utility functions
- `*-store.ts` files contain only persistence logic
- etc.

### 2. Separation of Concerns
- **Core**: Foundation types (no dependencies)
- **Graph Builder**: Construction logic (depends on core)
- **Manager**: Execution logic (depends on core)
- Clear boundaries between modules

### 3. Don't Repeat Yourself (DRY)
- Common utilities extracted to shared modules
- Type definitions centralized
- Reusable patterns (guard presets, snapshot stores)

### 4. Dependency Injection
- Environment (time, ID generation) is injectable
- Storage is injectable (SnapshotStore interface)
- Testable with custom implementations

### 5. Type Safety
- Comprehensive TypeScript types
- Generic context types (Ctx<G, I>)
- Type-safe configuration interfaces

### 6. Documentation
- Each module has a README
- Inline JSDoc comments
- Usage examples
- Architecture diagrams

## Migration Guide

### From Old Structure

**Before** (working-version):
```typescript
import { Manager } from './src/working-version/manager.ai';
import { Ctx, Graph } from './src/working-version/skeleton.ai';
```

**After** (new structure):
```typescript
import { Manager, Ctx, Graph } from './src';
// or
import { Manager } from './src/manager';
import { Ctx, Graph } from './src/core';
```

### Deprecated Files

The `src/working-version/` directory contains the original implementation:
- `skeleton.ai.ts` → Replaced by `src/core/skeleton.ts`
- `event.ts` → Replaced by `src/core/event.ts`
- `event-bus.ts` → Replaced by `src/core/event-bus.ts`
- `manager.ai.ts` → Refactored into `src/manager/` (6 files)

These files are kept for reference but should not be used in new code.

## Adding New Features

### Adding a New Guard Preset

1. Add to `src/graph-builder/guard-presets.ts`
2. Export from `src/graph-builder/index.ts`
3. Document in `src/graph-builder/README.md`

### Adding a New Snapshot Store

1. Create implementation in `src/manager/snapshot-store.ts`
2. Extend `BaseSnapshotStore` or implement `SnapshotStore`
3. Export from `src/manager/index.ts`
4. Document in `src/manager/README.md`

### Adding a New Core Type

1. Add to `src/core/skeleton.ts`
2. Export from `src/core/index.ts`
3. Update `src/index.ts` if needed for public API

## Build and Distribution

- **Source**: `src/` directory
- **Compiled**: `dist/` directory (generated by TypeScript)
- **Entry point**: `src/index.ts` → `dist/index.js`

## Testing Strategy

Each module can be tested independently:

- **Core**: Test types and utilities in isolation
- **Graph Builder**: Test graph construction and validation
- **Manager**: Test execution with mock stores and environments

Example:
```typescript
import { Manager, InMemorySnapshotStore } from './src/manager';
import { Env } from './src/manager/types';

// Deterministic test environment
const testEnv: Env = {
  now: () => 1234567890000,
  uid: () => 'test-id'
};

const manager = new Manager(graph, {
  env: testEnv,
  store: new InMemorySnapshotStore()
});
```

## Performance Considerations

- **Core**: Minimal overhead, pure types
- **Graph Builder**: Build-time only, no runtime cost
- **Manager**: Configurable snapshot frequency, timeout policies

## Future Enhancements

Potential areas for expansion:
- Additional snapshot store implementations (Redis, PostgreSQL, etc.)
- More guard presets
- Additional visualization formats
- Performance monitoring tools
- Graph analysis tools
- Migration utilities
