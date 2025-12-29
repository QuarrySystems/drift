# Managed Cyclic Graph (MCG)

A comprehensive TypeScript library for building and executing **managed cyclic graphs** with guards, rules, actions, events, and persistence. MCG enables controlled iteration with convergence detection, bounded loops, and intelligent remediation—capabilities that traditional DAGs and unmanaged cyclic graphs cannot provide.

## What Makes MCG Different?

### **Traditional Approaches Fall Short:**

| Feature | DAG | Cyclic Graph | **MCG** |
|---------|-----|--------------|---------|
| Loops/Iteration | ❌ | ✅ | ✅ |
| Convergence Detection | ❌ | ❌ | ✅ |
| Bounded Retries | ❌ | ❌ | ✅ |
| Auto-Escalation | ❌ | ❌ | ✅ |
| State Tracking | ❌ | ❌ | ✅ |
| Multi-Path Remediation | ❌ | ❌ | ✅ |

**MCG solves real-world problems:**
- ✅ **Iterative processes** that need to loop until a condition is met
- ✅ **Convergence detection** to auto-stop when stable
- ✅ **Bounded retries** with max attempts before escalation
- ✅ **Multi-path remediation** with different strategies per failure type
- ✅ **Full audit trail** of all execution paths and decisions

## Features

- **Fluent Graph Builder**: Intuitive API for constructing complex graphs
- **Guard System**: Conditional edge traversal with custom logic
- **Bounded Loops**: Max iterations + convergence detection prevents infinite cycles
- **Multi-Path Remediation**: Different recovery strategies per failure type
- **Execution Manager**: Orchestrate graph execution with lifecycle management
- **Snapshot Persistence**: Save and resume execution state
- **Event System**: Monitor execution with graph and node events
- **Visualization Tools**: Generate Mermaid and DOT diagrams
- **Type-Safe**: Full TypeScript support with generic context types
- **Modular Architecture**: Clean separation of concerns

## Installation

```bash
npm install @your-username/managed-cyclic-graph
```

## Quick Start

```typescript
import { ManagedCyclicGraph, GuardPresets, Manager } from 'managed-cyclic-graph';

// Build a graph
const graph = new ManagedCyclicGraph('userOnboarding')
  .guard('any', GuardPresets.any())
  .guard('isStudent', GuardPresets.fieldEquals('data.role', 'student'))
  
  .node('welcome', { label: 'Welcome', autoGuard: true })
  .node('role', { label: 'Select Role', autoGuard: true })
  .node('school', { label: 'School Info', autoGuard: true })
  .node('complete', { label: 'Complete', isEndpoint: true })
  
  .edge('welcome', 'role', 'any')
  .branch('role', { when: 'isStudent', then: 'school', priority: 10 })
  .edge('role', 'complete', 'any', 5)
  .edge('school', 'complete', 'any')
  
  .start('welcome')
  .build();

// Execute the graph
const manager = new Manager(graph, {
  maxSteps: 1000,
  snapshotEvery: 10
});

const runId = await manager.start({
  initialContext: { data: { userId: '123' } }
});
```

## Real-World Example: AI Hyperparameter Tuning

Here's a complete example showing MCG's unique capabilities for iterative ML training:

```typescript
import { ManagedCyclicGraph, Manager } from 'managed-cyclic-graph';

interface TrainingData {
  hyperparams: {
    learningRate: number;
    batchSize: number;
  };
  currentLoss: number;
  previousLoss: number | null;
  bestLoss: number;
  iteration: number;
  maxIterations: number;
  threshold: number;
  converged: boolean;
}

// Build the training graph
const graph = new ManagedCyclicGraph<TrainingData>('hyperparameter-tuner')
  // Guards for convergence detection
  .guard('any', () => true)
  .guard('notConverged', ctx => 
    !ctx.data.converged && ctx.data.iteration < ctx.data.maxIterations
  )
  .guard('converged', ctx => 
    ctx.data.converged || ctx.data.iteration >= ctx.data.maxIterations
  )
  
  // Nodes
  .node('initialize', {
    label: 'Initialize Training',
    execute: [ctx => {
      ctx.data.iteration = 0;
      ctx.data.bestLoss = Infinity;
      ctx.data.converged = false;
      return ctx;
    }]
  })
  
  .node('trainModel', {
    label: 'Train Model',
    execute: [ctx => {
      ctx.data.iteration++;
      // Simulate training (in real scenario, train actual model)
      ctx.data.currentLoss = simulateTraining(ctx.data.hyperparams);
      return ctx;
    }]
  })
  
  .node('evaluate', {
    label: 'Evaluate Performance',
    execute: [ctx => {
      // Track best model
      if (ctx.data.currentLoss < ctx.data.bestLoss) {
        ctx.data.bestLoss = ctx.data.currentLoss;
      }
      return ctx;
    }]
  })
  
  .node('checkConvergence', {
    label: 'Check Convergence',
    execute: [ctx => {
      if (ctx.data.previousLoss !== null) {
        const improvement = 
          ((ctx.data.previousLoss - ctx.data.currentLoss) / ctx.data.previousLoss) * 100;
        
        // Auto-stop when improvement plateaus
        if (Math.abs(improvement) < ctx.data.threshold) {
          ctx.data.converged = true;
        }
      }
      ctx.data.previousLoss = ctx.data.currentLoss;
      return ctx;
    }]
  })
  
  .node('adjustHyperparams', {
    label: 'Adjust Hyperparameters',
    execute: [ctx => {
      // Adaptive learning rate adjustment
      ctx.data.hyperparams.learningRate *= 0.95;
      return ctx;
    }]
  })
  
  .node('complete', {
    label: 'Training Complete',
    isEndpoint: true
  })
  
  // Edges - Creates the iterative loop
  .edge({ from: 'initialize', to: 'trainModel' })
  .edge({ from: 'trainModel', to: 'evaluate' })
  .edge({ from: 'evaluate', to: 'checkConvergence' })
  .edge({ from: 'checkConvergence', to: 'adjustHyperparams', guards: ['notConverged'] })
  .edge({ from: 'adjustHyperparams', to: 'trainModel' }) // Loop back!
  .edge({ from: 'checkConvergence', to: 'complete', guards: ['converged'] })
  
  .start('initialize')
  .build();

// Execute the training
const manager = new Manager(graph, { maxSteps: 1000 });
const runId = await manager.start({
  initialContext: {
    data: {
      hyperparams: { learningRate: 0.01, batchSize: 32 },
      currentLoss: 0,
      previousLoss: null,
      bestLoss: Infinity,
      iteration: 0,
      maxIterations: 50,
      threshold: 0.5,
      converged: false
    }
  }
});
```

**Why MCG is Perfect for This:**
- ✅ **Iterates until convergence** - Loops back to training until improvement plateaus
- ✅ **Bounded loops** - Max 50 iterations prevents infinite training
- ✅ **Adaptive** - Adjusts learning rate based on performance
- ✅ **State tracking** - Remembers best model across all iterations
- ✅ **Auto-stops** - Detects convergence and stops automatically

**Traditional approaches fail:**
- ❌ **DAG** - Can't loop back for iterative training
- ❌ **Cyclic Graph** - Would train forever without convergence detection

## Architecture

The library is organized into three main modules:

### Core (`src/core/`)
Fundamental types and utilities:
- `Ctx<G, I>` - Generic context type
- `Graph`, `NodeDef`, `EdgeDef` - Graph structure types
- `Guard`, `Rule`, `Action` - Behavior interfaces
- Event types and event bus
- Centralized type definitions in `core/types/`
- Shared utilities in `core/utils/`

### Builder (`src/builder/`)
Fluent API for constructing graphs:
- `ManagedCyclicGraph` - Main builder class with method chaining
- `GuardPresets` - Factory functions for common guards
- `GraphVisualizer` - Generate Mermaid, DOT, and analysis
- Simplified edge API with overload support
- Branch and retry flow helpers
- Plugin system for extensibility

### Manager (`src/manager/`)
Execution orchestration:
- `Manager` - High-level lifecycle management
- `Traverser` - Pure execution engine
- `SnapshotStore` - Persistence implementations
- Event emission and monitoring

## Use Cases

1. **Multi-Step Forms** - Dynamic forms with conditional branching
2. **Workflow Automation** - Business process orchestration
3. **State Machines** - Complex state management with persistence
4. **Approval Flows** - Multi-stage approval with retry logic
5. **Onboarding Flows** - User onboarding with role-based paths

## Documentation

- [File Structure](./FILE_STRUCTURE.md) - Detailed architecture overview
- [Builder Guide](./src/builder/README.md) - Building graphs with ManagedCyclicGraph
- [Manager Guide](./src/manager/README.md) - Executing graphs
- [Examples](./examples/) - Working examples

## Examples

### **Advanced MCG Demonstrations**

The `examples/` directory contains real-world MCG implementations showcasing unique capabilities:

#### **Production-Ready Examples:**
- **`trading-risk-manager/`** - Real-time risk monitoring with bounded auto-adjustments
  - Demonstrates: Multi-level alerts, max 3 auto-fixes before escalation, P&L tracking
  
- **`ai-hyperparameter-tuner/`** - Iterative ML training with convergence detection
  - Demonstrates: Adaptive learning rate, auto-stop when improvement plateaus, best model tracking
  
- **`devops-auto-healer/`** - Self-healing infrastructure with multi-path remediation
  - Demonstrates: 5 different fix strategies, bounded retries, automatic incident creation

#### **Interactive Examples:**
- `advanced-form.html` - Complex form with conditional branching
- `approval-workflow.html` - Multi-stage approval with revision limits
- `quality-control.html` - QA workflow with remediation
- `physics-engine.html` - Iterative physics calculations
- `financial-calc.html` - Loan amortization calculator
- `event-test.html` - Event system demonstration

All examples include:
- 🎨 Live Mermaid graph visualization
- 📊 Real-time state tracking
- 📝 Complete audit trail
- 🔧 Dev mode for debugging

## Development

```bash
# Install dependencies
npm install

# Build the project
npm run build

# Watch mode for development
npm run dev

# Generate API documentation
npm run docs

# Watch mode for documentation
npm run docs:watch

# Publish documentation to GitHub Pages
npm run docs:publish
```

### **Documentation:**

- **Local**: The `docs` command generates comprehensive API documentation from TSDoc comments into the `docs/` directory. Open `docs/index.html` in your browser to view.
- **GitHub Pages**: Run `npm run docs:publish` to deploy documentation to GitHub Pages. It will be available at:
  - `https://brettnye.github.io/managed-cyclic-graph/`

## License

MCG is **dual-licensed** to balance open-source community growth with sustainable commercial development:

### Option 1: AGPL-3.0 (Free & Open Source)

Use MCG for free under the [GNU Affero General Public License v3.0](LICENSE-AGPL):

✅ **Perfect for:**
- Internal tools and automation
- Open-source projects
- Self-hosted deployments
- Research and education

⚠️ **Requirements:**
- Must open-source modifications (copyleft)
- Must open-source if deployed as SaaS (network copyleft)

### Option 2: Commercial License (Paid)

Use MCG without copyleft restrictions under our [Commercial License](LICENSE-COMMERCIAL.md):

✅ **Perfect for:**
- Proprietary SaaS products
- Closed-source commercial software
- Products embedding MCG
- Organizations requiring support

💰 **Pricing:**
- **Startup:** $99/month (up to 5 developers)
- **Pro:** $499/month (up to 25 developers)
- **Enterprise:** Custom (unlimited, custom SLA)

📧 **Contact:** licensing@quarry-systems.com

### License Comparison

| Feature | AGPL (Free) | Commercial (Paid) |
|---------|-------------|-------------------|
| Use in internal tools | ✅ | ✅ |
| Modify source code | ✅ | ✅ |
| Self-host | ✅ | ✅ |
| Build proprietary SaaS | ❌ Must open-source | ✅ |
| Keep modifications private | ❌ Must share | ✅ |
| Support & SLA | ❌ | ✅ |

See [LICENSE_STRATEGY.md](LICENSE_STRATEGY.md) for detailed information.

## Contributing

We welcome contributions! Before contributing, please:

1. Read our [Contributing Guide](CONTRIBUTING.md)
2. Sign the Contributor License Agreement (CLA)
3. Follow our code style and testing guidelines

By contributing, you agree that your contributions will be licensed under the same dual-license terms as MCG.

**Questions?** Open an issue or contact us at hello@quarry-systems.com
