# MCG Overview

## What is MCG?

MCG (Managed Cyclic Graph) is a TypeScript framework for building stateful, event-driven workflows using directed graphs. It provides a declarative API for defining nodes, edges, and execution logic with built-in support for error handling, retries, and state management.

## Core Concepts

### Graphs
A graph is a collection of nodes connected by edges. Each node represents a step in your workflow, and edges define the flow between steps.

### Nodes
Nodes are the building blocks of your workflow. Each node can:
- Execute custom logic
- Transform data
- Make decisions
- Trigger side effects

### Edges
Edges connect nodes and define the execution flow. They can be:
- Conditional (with guards)
- Weighted (for priority)
- Dynamic (computed at runtime)

## Key Features

### Plugin System
MCG supports a powerful plugin system that allows you to extend functionality:
- **Execution Plugins** - Add custom node types (HTTP, timers, LLM calls)
- **Infrastructure Plugins** - Provide services (secrets, storage, vectors)

### Service Architecture
Services are accessed via `ctx.services` for portability and testability:
```typescript
const handler = async ({ ctx }) => {
  const apiKey = await ctx.services.secrets.resolve('env:API_KEY');
  return ctx;
};
```

### Type Safety
Full TypeScript support with generic types for context and services:
```typescript
interface MyServices {
  secrets: SecretsAdapter;
  vectors: VectorAdapter;
}

const graph = new ManagedCyclicGraph<unknown, unknown, MyServices>()
  .use({ services: { secrets, vectors } });
```

## Use Cases

- **AI Workflows** - RAG, agent orchestration, multi-step reasoning
- **Data Pipelines** - ETL, transformation, enrichment
- **Business Processes** - Approval workflows, state machines
- **Integration Automation** - API orchestration, event handling

## Getting Started

```typescript
import { ManagedCyclicGraph } from '@quarry-systems/managed-cyclic-graph';

const graph = new ManagedCyclicGraph()
  .node('start', {
    execute: [async (ctx) => {
      console.log('Hello, MCG!');
      return ctx;
    }]
  })
  .start('start')
  .build();

const manager = graph.createManager();
await manager.start({});
```
