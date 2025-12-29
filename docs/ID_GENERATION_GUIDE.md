# ID Generation Guide

## Overview

`ManagedCyclicGraph` supports both **explicit** and **auto-generated** IDs for graphs and nodes. This guide explains when to use each approach.

---

## Graph IDs

### Auto-Generated (Default)
```typescript
const graph = new ManagedCyclicGraph();
// ID: graph_abc123def456
```

### Explicit
```typescript
const graph = new ManagedCyclicGraph('my-workflow');
// ID: my-workflow
```

**When to use explicit IDs:**
- Logging and debugging (easier to identify)
- Persistence (stable IDs across restarts)
- Multi-graph systems (clear naming)

---

## Node IDs

### Auto-Generated
```typescript
graph.node({ label: 'Process Data' });
// ID: node_xyz789ghi012
```

### Explicit
```typescript
graph.node('processData', { label: 'Process Data' });
// ID: processData
```

---

## Best Practices

### ✅ Use Auto-Generated IDs For:

**Standalone nodes** that don't need to be referenced:
```typescript
graph
  .node({ label: 'Log Start' })
  .node({ label: 'Log End' });
```

**Sequential workflows** using `.chain()`:
```typescript
graph.chain([
  { label: 'Fetch Data' },
  { label: 'Transform' },
  { label: 'Save' }
]);
```

### ✅ Use Explicit IDs For:

**Nodes that need edges** (must be referenced):
```typescript
graph
  .node('start', { label: 'Start' })
  .node('process', { label: 'Process' })
  .node('end', { label: 'End' })
  .edge('start', 'process')
  .edge('process', 'end');
```

**Nodes referenced in guards or rules**:
```typescript
graph
  .node('validate', { label: 'Validate' })
  .guard('isValid', { 
    id: 'isValid',
    evaluate: async (ctx) => ctx.node.validate.completed 
  });
```

**Start nodes**:
```typescript
graph
  .node('entry', { label: 'Entry Point' })
  .start('entry');
```

---

## The `.chain()` Helper

For simple sequential workflows, use `.chain()` to avoid manual edge creation:

```typescript
// Before: Manual nodes + edges
graph
  .node('fetch', { label: 'Fetch Data' })
  .node('process', { label: 'Process Data' })
  .node('save', { label: 'Save Results' })
  .edge('fetch', 'process')
  .edge('process', 'save');

// After: Using .chain()
graph.chain([
  { label: 'Fetch Data' },
  { label: 'Process Data' },
  { label: 'Save Results' }
]);
```

**Benefits:**
- ✅ Auto-generates node IDs
- ✅ Auto-creates edges between consecutive nodes
- ✅ Less boilerplate for linear workflows

**Limitations:**
- ❌ Only creates sequential edges (A→B→C)
- ❌ Cannot add branches or cycles
- ❌ Cannot reference nodes in guards/rules

---

## Mixed Approach

You can combine both patterns:

```typescript
graph
  // Sequential chain with auto-generated IDs
  .chain([
    { label: 'Fetch Data' },
    { label: 'Process Data' }
  ])
  
  // Explicit IDs for branching logic
  .node('validate', { label: 'Validate' })
  .node('success', { label: 'Success', isEndpoint: true })
  .node('retry', { label: 'Retry' })
  
  .guard('isValid', { 
    id: 'isValid',
    evaluate: async (ctx) => ctx.data.valid 
  })
  
  .edge('validate', 'success', 'isValid')
  .edge('validate', 'retry', '!isValid');
```

---

## ID Format

### Graph IDs
- **Auto-generated**: `graph_<random>` (e.g., `graph_abc123def456`)
- **Explicit**: Any string you provide

### Node IDs
- **Auto-generated**: `node_<random>` (e.g., `node_xyz789ghi012`)
- **Explicit**: Any string you provide

**Random ID generation** uses base-36 encoding of random numbers + timestamps to ensure uniqueness.

---

## Summary

| Use Case | Recommendation | Example |
|----------|---------------|---------|
| Simple linear workflow | `.chain()` with auto IDs | `graph.chain([...])` |
| Nodes with edges | Explicit IDs | `.node('id', {...})` |
| Standalone nodes | Auto-generated IDs | `.node({...})` |
| Start nodes | Explicit IDs | `.start('nodeId')` |
| Referenced in guards | Explicit IDs | `ctx.node.myNode` |
| Debugging/logging | Explicit graph ID | `new MCG('my-graph')` |

**Golden Rule:** If you need to reference it, use an explicit ID. Otherwise, auto-generate for convenience.
