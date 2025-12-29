# HTTP Plugin System Guide

This document explains how the MCG HTTP plugin works and the two ways to use it.

## Overview

The HTTP plugin provides two approaches for making HTTP requests in your graphs:

1. **Plugin-Based Approach** (Primary) - Uses the `.use()` method and `type` field
2. **Action-Based Approach** (Convenience) - Uses `createHttpAction()` directly

Both approaches use the same underlying `httpnode` handler, so functionality is identical.

## Approach 1: Plugin-Based (Recommended)

### How It Works

1. Register the plugin with `.use(mcgHttpPlugin)`
2. Create nodes with `type: 'httpnode'`
3. Configure HTTP requests in `meta.http`
4. The plugin system automatically invokes the handler

### Example

```typescript
import { ManagedCyclicGraph } from '@quarry-systems/managed-cyclic-graph';
import { mcgHttpPlugin, httpGet, withAuth } from '@quarry-systems/mcg-http';

const graph = new ManagedCyclicGraph()
  .use(mcgHttpPlugin)  // Register the plugin
  
  .node('fetchData', {
    label: 'Fetch Data',
    type: 'httpnode',  // Triggers the plugin handler
    meta: {
      http: httpGet('https://api.example.com/data')
    }
  })
  
  .node('end', { label: 'End', isEndpoint: true })
  
  .edge('fetchData', 'end', 'any')
  .start('fetchData')
  .build();
```

### Advantages

- **Cleaner separation** - HTTP config stays in metadata
- **Consistent pattern** - Same approach for all plugins
- **Easier to extend** - Can add more plugin types without changing node structure
- **Better for templates** - Reusable graph patterns

### When to Use

- Building reusable graph templates
- Working with multiple plugin types
- Want consistent plugin architecture
- Building libraries or frameworks

## Approach 2: Action-Based (Convenience)

### How It Works

1. Import `createHttpAction` from the plugin
2. Add HTTP actions directly to node's `execute` array
3. No need to call `.use()` or specify `type`

### Example

```typescript
import { ManagedCyclicGraph } from '@quarry-systems/managed-cyclic-graph';
import { createHttpAction, httpGet } from '@quarry-systems/mcg-http';

const graph = new ManagedCyclicGraph()
  // No .use() needed
  
  .node('fetchData', {
    label: 'Fetch Data',
    execute: [
      createHttpAction('fetchData', httpGet('https://api.example.com/data'))
    ]
  })
  
  .node('end', { label: 'End', isEndpoint: true })
  
  .edge('fetchData', 'end', 'any')
  .start('fetchData')
  .build();
```

### Advantages

- **More explicit** - Clear what actions run on each node
- **Fine-grained control** - Mix HTTP with other actions
- **No plugin registration** - Simpler for single-use cases
- **Easier debugging** - Action execution is more visible

### When to Use

- Quick prototypes or one-off graphs
- Need to mix HTTP with other actions in same node
- Want explicit control over execution order
- Don't need plugin abstraction

## Mixing Both Approaches

You can use both in the same graph:

```typescript
const graph = new ManagedCyclicGraph()
  .use(mcgHttpPlugin)  // Register for plugin-based nodes
  
  // Plugin-based node
  .node('fetch1', {
    type: 'httpnode',
    meta: {
      http: httpGet('https://api.example.com/data1')
    }
  })
  
  // Action-based node
  .node('fetch2', {
    execute: [
      createHttpAction('fetch2', httpGet('https://api.example.com/data2'))
    ]
  })
  
  // Mixed node - both plugin handler AND custom actions
  .node('fetch3', {
    type: 'httpnode',
    meta: {
      http: httpGet('https://api.example.com/data3')
    },
    execute: [
      {
        id: 'custom-processing',
        run: async (ctx) => {
          // Custom logic after HTTP request
          console.log('Processing response...');
          return ctx;
        }
      }
    ]
  })
  
  .build();
```

## Under the Hood

Both approaches use the same `httpnode` handler:

```typescript
// Plugin-based approach
// When you specify type: 'httpnode', the graph builder:
// 1. Looks up the handler from nodeHandlers map
// 2. Creates an action that calls the handler
// 3. Adds it to the node's execute array

// Action-based approach  
// createHttpAction() directly:
// 1. Creates an action with a run method
// 2. The run method calls the httpnode handler
// 3. You add it to execute array yourself
```

Both end up with the same result: an Action that invokes the HTTP handler.

## Response Storage

Regardless of approach, responses are stored at:

```
data.http.{nodeId}.response
```

Example:
```typescript
// Both approaches store the same way
{
  data: {
    http: {
      fetchData: {
        request: { url, method, headers, ... },
        response: { status, ok, body, ... },
        meta: { attempts, duration, success }
      }
    }
  }
}
```

## Configuration

All HTTP configuration options work the same in both approaches:

```typescript
// Plugin-based
.node('fetch', {
  type: 'httpnode',
  meta: {
    http: {
      url: 'https://api.example.com/data',
      method: 'POST',
      headers: { 'Authorization': 'Bearer ${global.token}' },
      retries: 3,
      timeoutMs: 5000,
      transformResponse: (body) => ({ ...body, processed: true })
    }
  }
})

// Action-based (same config)
.node('fetch', {
  execute: [
    createHttpAction('fetch', {
      url: 'https://api.example.com/data',
      method: 'POST',
      headers: { 'Authorization': 'Bearer ${global.token}' },
      retries: 3,
      timeoutMs: 5000,
      transformResponse: (body) => ({ ...body, processed: true })
    })
  ]
})
```

## Best Practices

### Use Plugin-Based When:
- ✅ Building reusable components
- ✅ Working with multiple plugins
- ✅ Want clean separation of concerns
- ✅ Building for teams/libraries

### Use Action-Based When:
- ✅ Prototyping quickly
- ✅ One-off scripts
- ✅ Need mixed actions in same node
- ✅ Want explicit control

### General Tips:
- **Be consistent** - Pick one approach per graph when possible
- **Document your choice** - Help future maintainers understand
- **Test both** - Ensure your plugin works in both modes
- **Consider your audience** - Library authors should support both

## Migration

### From Action-Based to Plugin-Based

```typescript
// Before
.node('fetch', {
  execute: [
    createHttpAction('fetch', httpGet('https://api.example.com/data'))
  ]
})

// After
.use(mcgHttpPlugin)  // Add this once at top
.node('fetch', {
  type: 'httpnode',  // Add type
  meta: {
    http: httpGet('https://api.example.com/data')  // Move to meta
  }
})
```

### From Plugin-Based to Action-Based

```typescript
// Before
.use(mcgHttpPlugin)
.node('fetch', {
  type: 'httpnode',
  meta: {
    http: httpGet('https://api.example.com/data')
  }
})

// After
.node('fetch', {
  execute: [
    createHttpAction('fetch', httpGet('https://api.example.com/data'))
  ]
})
```

## Examples

See the examples directory for complete working examples:

- `examples/basic-usage.ts` - Action-based approach
- `examples/plugin-based-usage.ts` - Plugin-based approach  
- `examples/advanced-workflow.ts` - Action-based complex workflows

## Summary

Both approaches are valid and supported. Choose based on your needs:

| Feature | Plugin-Based | Action-Based |
|---------|-------------|--------------|
| Setup | `.use()` + `type` | `createHttpAction()` |
| Verbosity | Less verbose | More explicit |
| Flexibility | Fixed pattern | Mix with other actions |
| Best for | Libraries, templates | Prototypes, one-offs |
| Learning curve | Understand plugins | Direct and simple |

**The plugin system is powerful and recommended for production use, while the action-based approach is great for getting started quickly.**
