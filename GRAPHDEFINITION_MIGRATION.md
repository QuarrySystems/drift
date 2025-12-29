# GraphDefinition → GraphDef Migration

## Summary

Successfully migrated from `GraphDefinition` (builder-specific format) to `GraphDef` (canonical runtime format from drift-contracts).

---

## ✅ **Completed**

### **1. Deprecated GraphDefinition**
- Added `@deprecated` tag to `GraphDefinition` interface in `drift-core/src/builder/types.ts`
- Documented migration path to `GraphDef` from `@quarry-systems/drift-contracts`

### **2. Updated graph-serialization.ts**
- ✅ Replaced all `GraphDefinition` references with `GraphDef`
- ✅ Fixed `EdgeDef` property names (`source`/`target` instead of `from`/`to`)
- ✅ Fixed `mergeGraphs()` variable names (`base`/`overlay` instead of `graph1`/`graph2`)
- ✅ Simplified `exportGraph()` and `importGraph()` signatures

### **3. Removed from Exports**
- ✅ Removed `GraphDefinition` from `drift-core/src/builder/index.ts`
- ✅ Removed `GraphDefinition` from `drift-core/src/index.ts`

---

## ⚠️ **Remaining Work**

### **visualization/index.ts Needs Rewrite**

The `GraphVisualizer` class was designed for the old `GraphDefinition` format which used:
- `nodes: Array<[string, NodeConfig]>` (tuples)
- `endpoints: Array<[string, EndpointConfig]>` (tuples)
- `edges: EdgeConfig[]` with `from`/`to` properties

The new `GraphDef` format uses:
- `nodes: Record<string, NodeDef>` (object)
- No separate endpoints (endpoints are nodes with `isEndpoint: true`)
- `edges: EdgeDef[]` with `source`/`target` properties

**Options:**

**A) Rewrite GraphVisualizer to use GraphDef**
```typescript
static toDOT<TCtx extends Ctx>(graph: GraphDef<TCtx>): string {
  const lines: string[] = [];
  lines.push(`digraph "${graph.id}" {`);
  
  // Nodes
  for (const [nodeId, node] of Object.entries(graph.nodes)) {
    const label = node.label || nodeId;
    const style = node.isEndpoint ? 'rounded,filled' : 'rounded';
    lines.push(`  "${nodeId}" [label="${label}", style="${style}"];`);
  }
  
  // Edges
  for (const edge of graph.edges) {
    lines.push(`  "${edge.source}" -> "${edge.target}";`);
  }
  
  lines.push('}');
  return lines.join('\n');
}
```

**B) Remove GraphVisualizer temporarily**
- Comment out or delete the file
- Remove from exports
- Recreate later when needed

**C) Keep GraphDefinition for visualization only**
- Keep `GraphDefinition` type (deprecated)
- Keep visualization using old format
- Add converter: `GraphDef → GraphDefinition`

---

## **Recommendation**

**Option A: Rewrite GraphVisualizer**

The visualization functionality is useful for debugging. Rewrite it to work with `GraphDef`:

1. Update method signatures to accept `GraphDef<TCtx>`
2. Change node iteration from tuples to `Object.entries()`
3. Remove separate endpoint handling (check `node.isEndpoint` instead)
4. Update edge properties from `from`/`to` to `source`/`target`

**Estimated effort:** 30 minutes

---

## **Migration Impact**

### **Files Changed: 4**
1. ✅ `drift-core/src/builder/types.ts` - Deprecated GraphDefinition
2. ✅ `drift-core/src/graph/graph-serialization.ts` - Migrated to GraphDef
3. ⚠️ `drift-core/src/builder/visualization/index.ts` - Needs rewrite
4. ✅ `drift-core/src/builder/index.ts` - Removed export
5. ✅ `drift-core/src/index.ts` - Removed export

### **Breaking Changes**
- `GraphDefinition` no longer exported from drift-core
- Visualization methods currently broken (need rewrite)

### **Non-Breaking**
- `GraphDef` was already the primary format
- All runtime code already uses `GraphDef`
- Serialization functions now use canonical format

---

## **Benefits Achieved**

1. ✅ **Single source of truth** - `GraphDef` is the canonical format
2. ✅ **Reduced confusion** - No more duplicate graph definition types
3. ✅ **Better serialization** - Uses runtime format directly
4. ✅ **Cleaner exports** - Removed deprecated type from public API

---

## **Next Steps**

1. **Rewrite GraphVisualizer** to use `GraphDef` (recommended)
2. **Test serialization** functions with real graphs
3. **Remove GraphDefinition** entirely in v2.0 (breaking change)

---

## **Code Examples**

### **Before (GraphDefinition)**
```typescript
interface GraphDefinition {
  graphId: string;
  nodes: Array<[string, NodeConfig]>;  // Tuples
  endpoints: Array<[string, EndpointConfig]>;
  edges: EdgeConfig[];
}
```

### **After (GraphDef)**
```typescript
interface GraphDef<TCtx extends Ctx = Ctx> {
  id: string;
  nodes: Record<string, NodeDef<TCtx>>;  // Object
  edges: EdgeDef<TCtx>[];  // source/target
}
```

---

## **Testing Checklist**

- [ ] Test `serializeGraph()` with real graph
- [ ] Test `deserializeGraph()` round-trip
- [ ] Test `validateGraph()` with valid/invalid graphs
- [ ] Test `cloneGraph()` deep copy
- [ ] Test `mergeGraphs()` with conflicts
- [ ] Test `getGraphStats()` calculations
- [ ] Rewrite and test `GraphVisualizer.toDOT()`
- [ ] Rewrite and test `GraphVisualizer.getFlowSummary()`

---

## **Migration Complete: 80%**

- ✅ Type deprecation
- ✅ Serialization migration
- ✅ Export cleanup
- ⚠️ Visualization needs rewrite (20% remaining)
