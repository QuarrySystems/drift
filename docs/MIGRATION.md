# Migration Guide

This guide helps you migrate from the old file structure to the new, cleaned-up structure.

## What Changed

### Old Structure (Deprecated)
```
src/
├── working-version/
│   ├── skeleton.ai.ts
│   ├── event.ts
│   ├── event-bus.ts
│   └── manager.ai.ts
├── managed-cyclic-graph-v2.ts
├── index.ai-v4.ts
└── testing.ts
```

### New Structure (Current)
```
src/
├── core/                    # Core types (was working-version/)
│   ├── skeleton.ts
│   ├── event.ts
│   ├── event-bus.ts
│   └── index.ts
│
├── graph-builder/           # Graph construction (new, modular)
│   ├── types.ts
│   ├── guard-presets.ts
│   ├── utilities.ts
│   ├── visualization.ts
│   ├── builder.ts
│   ├── builder-core.ts
│   ├── index.ts
│   └── README.md
│
├── manager/                 # Execution system (was manager.ai.ts)
│   ├── types.ts
│   ├── utils.ts
│   ├── snapshot-store.ts
│   ├── traverser.ts
│   ├── manager.ts
│   ├── index.ts
│   └── README.md
│
└── index.ts                 # Main entry point
```

## Import Changes

### Core Types

**Before:**
```typescript
import { Ctx, Graph, Guard, Rule, Action } from './src/working-version/skeleton.ai';
import { EventBus } from './src/working-version/event-bus';
```

**After:**
```typescript
import { Ctx, Graph, Guard, Rule, Action, EventBus } from './src/core';
// or from main entry
import { Ctx, Graph, Guard, Rule, Action, EventBus } from './src';
```

### Manager

**Before:**
```typescript
import { Manager } from './src/working-version/manager.ai';
```

**After:**
```typescript
import { Manager } from './src/manager';
// or from main entry
import { Manager } from './src';
```

### Graph Builder (New)

**Before:** (didn't exist in modular form)
```typescript
// Had to use managed-cyclic-graph-v2.ts directly
```

**After:**
```typescript
import { GraphBuilder, GuardPresets, GraphVisualizer } from './src/graph-builder';
// or from main entry
import { GraphBuilder, GuardPresets, GraphVisualizer } from './src';
```

## Code Changes

### 1. Manager Initialization

**Before:**
```typescript
import { Manager } from './src/working-version/manager.ai';
import { InMemorySnapshotStore } from './src/working-version/manager.ai';

const manager = new Manager(graph, {
  maxSteps: 1000,
  store: new InMemorySnapshotStore()
});
```

**After:**
```typescript
import { Manager, InMemorySnapshotStore } from './src/manager';
// or
import { Manager, InMemorySnapshotStore } from './src';

const manager = new Manager(graph, {
  maxSteps: 1000,
  store: new InMemorySnapshotStore()
});
```

### 2. Building Graphs

**Before:**
```typescript
// Manual graph construction
const graph: Graph = {
  id: 'myGraph',
  nodes: { /* ... */ },
  edges: [ /* ... */ ]
};
```

**After:**
```typescript
import { GraphBuilder, GuardPresets } from './src';

const graph = new GraphBuilder('myGraph')
  .guard('any', GuardPresets.any())
  .node('start', { label: 'Start' })
  .node('end', { label: 'End', isEndpoint: true })
  .edge('start', 'end', 'any')
  .start('start')
  .build();
```

### 3. Event Handling

**Before:**
```typescript
import { EventBus } from './src/working-version/event-bus';
import { GraphEvent } from './src/working-version/event';

const bus = new EventBus<GraphEvent>();
```

**After:**
```typescript
import { EventBus, GraphEvent } from './src/core';
// or
import { EventBus, GraphEvent } from './src';

const bus = new EventBus<GraphEvent>();
```

## Benefits of New Structure

### 1. **Modularity**
- Each module has a clear, single responsibility
- Easy to understand and maintain
- Can import only what you need

### 2. **Better Organization**
- Core types separated from implementation
- Builder logic separated from execution logic
- Clear dependency hierarchy

### 3. **Improved Documentation**
- Each module has its own README
- Comprehensive examples
- Clear API documentation

### 4. **Type Safety**
- Better type inference
- Clearer generic types
- Fewer type errors

### 5. **Testability**
- Each module can be tested independently
- Mock implementations easier to create
- Deterministic testing with injectable dependencies

## Deprecated Files

The following files are deprecated and kept only for reference:

- `src/working-version/skeleton.ai.ts` → Use `src/core/skeleton.ts`
- `src/working-version/event.ts` → Use `src/core/event.ts`
- `src/working-version/event-bus.ts` → Use `src/core/event-bus.ts`
- `src/working-version/manager.ai.ts` → Use `src/manager/`
- `src/managed-cyclic-graph-v2.ts` → Use `src/graph-builder/`
- `src/index.ai-v4.ts` → Use `src/index.ts`

**Do not use these files in new code.**

## Step-by-Step Migration

### Step 1: Update Imports

Replace all imports from `working-version/` with imports from the new modules:

```bash
# Find all imports
grep -r "from.*working-version" .

# Replace with new imports
# working-version/skeleton.ai → core
# working-version/manager.ai → manager
```

### Step 2: Update Graph Construction

If you're manually constructing graphs, consider using the new `GraphBuilder`:

```typescript
// Old way
const graph = { id: 'x', nodes: {}, edges: [] };

// New way
const graph = new GraphBuilder('x').build();
```

### Step 3: Update Manager Usage

Manager API is mostly unchanged, but imports are different:

```typescript
// Old
import { Manager } from './src/working-version/manager.ai';

// New
import { Manager } from './src/manager';
```

### Step 4: Add Visualization (Optional)

Take advantage of new visualization tools:

```typescript
import { GraphVisualizer } from './src/graph-builder';

const definition = builder.toDefinition();
const mermaid = GraphVisualizer.toMermaid(definition);
console.log(mermaid);
```

### Step 5: Test

Run your tests to ensure everything works:

```bash
npm test
```

## Common Issues

### Issue: "Cannot find module"

**Problem:** Old imports still pointing to `working-version/`

**Solution:** Update imports to use new module paths

```typescript
// Wrong
import { Ctx } from './src/working-version/skeleton.ai';

// Right
import { Ctx } from './src/core';
```

### Issue: Type errors with generic types

**Problem:** Generic types not properly inferred

**Solution:** Explicitly specify generic types

```typescript
// If you get type errors
const manager = new Manager<Ctx<MyGlobal, MyInjected>>(graph);
```

### Issue: Missing exports

**Problem:** Something you used isn't exported from new modules

**Solution:** Check the module's `index.ts` and add export if needed

## Getting Help

- Check [FILE_STRUCTURE.md](./FILE_STRUCTURE.md) for architecture details
- See [src/graph-builder/README.md](./src/graph-builder/README.md) for builder docs
- See [src/manager/README.md](./src/manager/README.md) for manager docs
- Look at [examples/](./examples/) for working code

## Timeline

- **Current**: Both old and new structures exist
- **Deprecated**: `working-version/` files marked as deprecated
- **Future**: `working-version/` will be moved to `archive/`

## Questions?

If you encounter issues during migration, please:
1. Check this guide
2. Review the module READMEs
3. Look at the examples
4. Check FILE_STRUCTURE.md for architecture details
