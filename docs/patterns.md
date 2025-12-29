# Common Patterns

This guide covers proven patterns for building robust workflows with Drift.

---

## Table of Contents

- [Retry with Exponential Backoff](#retry-with-exponential-backoff)
- [Multi-Path Remediation](#multi-path-remediation)
- [Approval Workflows](#approval-workflows)
- [Parallel Processing](#parallel-processing)
- [State Machine Patterns](#state-machine-patterns)
- [Circuit Breaker](#circuit-breaker)
- [Saga Pattern](#saga-pattern)

---

## Retry with Exponential Backoff

Handle transient failures with intelligent retry logic:

```typescript
interface RetryData {
  attempts: number;
  lastError?: string;
  backoffMs: number;
}

const graph = new ManagedCyclicGraph<RetryData>('retry-with-backoff')
  .guard('canRetry', ctx => ctx.data.attempts < 5)
  .guard('shouldBackoff', ctx => ctx.data.attempts > 0)
  
  .rule('incrementAttempt', ctx => ({
    ...ctx,
    data: {
      ...ctx.data,
      attempts: ctx.data.attempts + 1,
      backoffMs: Math.min(1000 * Math.pow(2, ctx.data.attempts), 30000)
    }
  }))
  
  .node('execute', { label: 'Execute Operation' })
  .node('backoff', { label: 'Wait Before Retry' })
  .node('verify', { label: 'Verify Success' })
  .node('success', { label: 'Success', isEndpoint: true })
  .node('failed', { label: 'Failed', isEndpoint: true })
  
  .edge({ from: 'execute', to: 'verify' })
  .edge({ from: 'verify', to: 'success', guards: ['success'] })
  .edge({ from: 'verify', to: 'backoff', guards: ['!success', 'canRetry', 'shouldBackoff'] })
  .edge({ from: 'verify', to: 'execute', guards: ['!success', 'canRetry', '!shouldBackoff'] })
  .edge({ from: 'verify', to: 'failed', guards: ['!success', '!canRetry'] })
  .edge({ from: 'backoff', to: 'execute', rules: ['incrementAttempt'] })
  
  .start('execute')
  .build();

// Handler with backoff
async function backoffHandler(ctx: Ctx<RetryData>) {
  await new Promise(resolve => setTimeout(resolve, ctx.data.backoffMs));
  console.log(`Waited ${ctx.data.backoffMs}ms before retry`);
  return { data: ctx.data };
}
```

---

## Multi-Path Remediation

Different strategies based on error type:

```typescript
interface RemediationData {
  errorType: 'network' | 'auth' | 'data' | 'unknown';
  severity: 'low' | 'medium' | 'high';
  autoFixAttempts: number;
}

const graph = new ManagedCyclicGraph<RemediationData>('remediation')
  .guard('isNetworkError', ctx => ctx.data.errorType === 'network')
  .guard('isAuthError', ctx => ctx.data.errorType === 'auth')
  .guard('isDataError', ctx => ctx.data.errorType === 'data')
  .guard('isHighSeverity', ctx => ctx.data.severity === 'high')
  .guard('canAutoFix', ctx => ctx.data.autoFixAttempts < 3)
  
  .node('detect', { label: 'Detect Error' })
  .node('classify', { label: 'Classify Error' })
  .node('networkFix', { label: 'Network Remediation' })
  .node('authFix', { label: 'Auth Remediation' })
  .node('dataFix', { label: 'Data Remediation' })
  .node('manualReview', { label: 'Manual Review' })
  .node('escalate', { label: 'Escalate', isEndpoint: true })
  .node('resolved', { label: 'Resolved', isEndpoint: true })
  
  .edge({ from: 'detect', to: 'classify' })
  .edge({ from: 'classify', to: 'networkFix', guards: ['isNetworkError', 'canAutoFix'] })
  .edge({ from: 'classify', to: 'authFix', guards: ['isAuthError', 'canAutoFix'] })
  .edge({ from: 'classify', to: 'dataFix', guards: ['isDataError', 'canAutoFix'] })
  .edge({ from: 'classify', to: 'manualReview', guards: ['isHighSeverity'] })
  .edge({ from: 'classify', to: 'escalate', guards: ['!canAutoFix'] })
  
  .edge({ from: 'networkFix', to: 'resolved' })
  .edge({ from: 'authFix', to: 'resolved' })
  .edge({ from: 'dataFix', to: 'resolved' })
  .edge({ from: 'manualReview', to: 'escalate' })
  
  .start('detect')
  .build();
```

---

## Approval Workflows

Human-in-the-loop patterns:

```typescript
interface ApprovalData {
  requestId: string;
  approver?: string;
  approved?: boolean;
  comments?: string;
}

const graph = new ManagedCyclicGraph<ApprovalData>('approval-flow')
  .guard('isApproved', ctx => ctx.data.approved === true)
  .guard('isRejected', ctx => ctx.data.approved === false)
  
  .node('submit', { label: 'Submit Request' })
  .node('review', { label: 'Awaiting Review' })
  .node('approved', { label: 'Process Approved', isEndpoint: true })
  .node('rejected', { label: 'Rejected', isEndpoint: true })
  
  .edge({ from: 'submit', to: 'review' })
  .edge({ from: 'review', to: 'approved', guards: ['isApproved'] })
  .edge({ from: 'review', to: 'rejected', guards: ['isRejected'] })
  
  .start('submit')
  .build();

// Handler that waits for external approval
async function reviewHandler(ctx: Ctx<ApprovalData>) {
  // In real implementation, this would:
  // 1. Persist the workflow state
  // 2. Send notification to approver
  // 3. Wait for webhook/callback with decision
  
  console.log(`Waiting for approval on request: ${ctx.data.requestId}`);
  
  // Simulate async approval
  const approval = await waitForApproval(ctx.data.requestId);
  
  return {
    data: {
      ...ctx.data,
      approved: approval.approved,
      approver: approval.approver,
      comments: approval.comments
    }
  };
}
```

---

## Parallel Processing

Process multiple items concurrently:

```typescript
interface BatchData {
  items: string[];
  results: Record<string, unknown>;
  processed: number;
}

const graph = new ManagedCyclicGraph<BatchData>('batch-processor')
  .guard('hasMore', ctx => ctx.data.processed < ctx.data.items.length)
  
  .node('start', { label: 'Start Batch' })
  .node('process', { label: 'Process Item' })
  .node('aggregate', { label: 'Aggregate Results' })
  .node('complete', { label: 'Complete', isEndpoint: true })
  
  .edge({ from: 'start', to: 'process' })
  .edge({ from: 'process', to: 'process', guards: ['hasMore'] })
  .edge({ from: 'process', to: 'aggregate', guards: ['!hasMore'] })
  .edge({ from: 'aggregate', to: 'complete' })
  
  .start('start')
  .build();

// Process handler with concurrency
async function processHandler(ctx: Ctx<BatchData>) {
  const batchSize = 5;
  const startIdx = ctx.data.processed;
  const batch = ctx.data.items.slice(startIdx, startIdx + batchSize);
  
  // Process batch in parallel
  const results = await Promise.all(
    batch.map(item => processItem(item))
  );
  
  // Merge results
  const newResults = { ...ctx.data.results };
  batch.forEach((item, idx) => {
    newResults[item] = results[idx];
  });
  
  return {
    data: {
      ...ctx.data,
      results: newResults,
      processed: startIdx + batch.length
    }
  };
}
```

---

## State Machine Patterns

Implement finite state machines:

```typescript
type OrderState = 'pending' | 'processing' | 'shipped' | 'delivered' | 'cancelled';

interface OrderData {
  orderId: string;
  state: OrderState;
  canCancel: boolean;
}

const graph = new ManagedCyclicGraph<OrderData>('order-fsm')
  .guard('isPending', ctx => ctx.data.state === 'pending')
  .guard('isProcessing', ctx => ctx.data.state === 'processing')
  .guard('isShipped', ctx => ctx.data.state === 'shipped')
  .guard('canCancel', ctx => ctx.data.canCancel)
  
  .node('pending', { label: 'Pending' })
  .node('processing', { label: 'Processing' })
  .node('shipped', { label: 'Shipped' })
  .node('delivered', { label: 'Delivered', isEndpoint: true })
  .node('cancelled', { label: 'Cancelled', isEndpoint: true })
  
  // Valid state transitions
  .edge({ from: 'pending', to: 'processing' })
  .edge({ from: 'pending', to: 'cancelled', guards: ['canCancel'] })
  .edge({ from: 'processing', to: 'shipped' })
  .edge({ from: 'processing', to: 'cancelled', guards: ['canCancel'] })
  .edge({ from: 'shipped', to: 'delivered' })
  
  .start('pending')
  .build();
```

---

## Circuit Breaker

Prevent cascading failures:

```typescript
interface CircuitData {
  failures: number;
  lastFailureTime?: number;
  circuitOpen: boolean;
  successCount: number;
}

const FAILURE_THRESHOLD = 5;
const RESET_TIMEOUT_MS = 60000;

const graph = new ManagedCyclicGraph<CircuitData>('circuit-breaker')
  .guard('circuitClosed', ctx => !ctx.data.circuitOpen)
  .guard('circuitOpen', ctx => ctx.data.circuitOpen)
  .guard('shouldOpenCircuit', ctx => ctx.data.failures >= FAILURE_THRESHOLD)
  .guard('canRetry', ctx => {
    if (!ctx.data.lastFailureTime) return false;
    return Date.now() - ctx.data.lastFailureTime > RESET_TIMEOUT_MS;
  })
  
  .rule('recordFailure', ctx => ({
    ...ctx,
    data: {
      ...ctx.data,
      failures: ctx.data.failures + 1,
      lastFailureTime: Date.now(),
      circuitOpen: ctx.data.failures + 1 >= FAILURE_THRESHOLD
    }
  }))
  
  .rule('recordSuccess', ctx => ({
    ...ctx,
    data: {
      ...ctx.data,
      successCount: ctx.data.successCount + 1,
      failures: 0,
      circuitOpen: false
    }
  }))
  
  .node('execute', { label: 'Execute' })
  .node('success', { label: 'Success', isEndpoint: true })
  .node('failed', { label: 'Failed' })
  .node('circuitOpen', { label: 'Circuit Open' })
  .node('halfOpen', { label: 'Half Open - Testing' })
  
  .edge({ from: 'execute', to: 'success', guards: ['circuitClosed', 'success'], rules: ['recordSuccess'] })
  .edge({ from: 'execute', to: 'failed', guards: ['circuitClosed', '!success'], rules: ['recordFailure'] })
  .edge({ from: 'failed', to: 'circuitOpen', guards: ['shouldOpenCircuit'] })
  .edge({ from: 'circuitOpen', to: 'halfOpen', guards: ['canRetry'] })
  .edge({ from: 'halfOpen', to: 'execute' })
  
  .start('execute')
  .build();
```

---

## Saga Pattern

Distributed transaction with compensating actions:

```typescript
interface SagaData {
  steps: string[];
  completedSteps: string[];
  failedStep?: string;
  compensating: boolean;
}

const graph = new ManagedCyclicGraph<SagaData>('saga-pattern')
  .guard('hasMoreSteps', ctx => ctx.data.completedSteps.length < ctx.data.steps.length)
  .guard('needsCompensation', ctx => ctx.data.compensating)
  
  .node('executeStep', { label: 'Execute Step' })
  .node('recordSuccess', { label: 'Record Success' })
  .node('compensate', { label: 'Compensate' })
  .node('complete', { label: 'Complete', isEndpoint: true })
  .node('failed', { label: 'Failed', isEndpoint: true })
  
  .edge({ from: 'executeStep', to: 'recordSuccess', guards: ['success'] })
  .edge({ from: 'executeStep', to: 'compensate', guards: ['!success'] })
  .edge({ from: 'recordSuccess', to: 'executeStep', guards: ['hasMoreSteps'] })
  .edge({ from: 'recordSuccess', to: 'complete', guards: ['!hasMoreSteps'] })
  .edge({ from: 'compensate', to: 'failed' })
  
  .start('executeStep')
  .build();

// Execute step handler
async function executeStepHandler(ctx: Ctx<SagaData>) {
  const currentIdx = ctx.data.completedSteps.length;
  const step = ctx.data.steps[currentIdx];
  
  try {
    await performStep(step);
    return {
      data: {
        ...ctx.data,
        completedSteps: [...ctx.data.completedSteps, step]
      }
    };
  } catch (error) {
    return {
      data: {
        ...ctx.data,
        failedStep: step,
        compensating: true
      }
    };
  }
}

// Compensate handler
async function compensateHandler(ctx: Ctx<SagaData>) {
  // Rollback completed steps in reverse order
  for (const step of [...ctx.data.completedSteps].reverse()) {
    await compensateStep(step);
  }
  
  return { data: ctx.data };
}
```

---

## Best Practices

### 1. **Keep Handlers Pure**
Handlers should be deterministic and side-effect free when possible:

```typescript
// ✅ Good - pure transformation
async function handler(ctx: Ctx) {
  return {
    data: {
      ...ctx.data,
      processed: true
    }
  };
}

// ❌ Avoid - mutating context
async function handler(ctx: Ctx) {
  ctx.data.processed = true; // Don't mutate!
  return { data: ctx.data };
}
```

### 2. **Use Guards for Business Logic**
Keep edge conditions in guards, not handlers:

```typescript
// ✅ Good - logic in guard
.guard('isEligible', ctx => 
  ctx.data.age >= 18 && ctx.data.verified
)
.edge({ from: 'check', to: 'approve', guards: ['isEligible'] })

// ❌ Avoid - logic in handler
async function handler(ctx: Ctx) {
  if (ctx.data.age >= 18 && ctx.data.verified) {
    return { goto: 'approve' };
  }
  return { goto: 'reject' };
}
```

### 3. **Name Nodes and Guards Clearly**
Use descriptive names that explain intent:

```typescript
// ✅ Good
.node('validatePayment', { label: 'Validate Payment Method' })
.guard('hasValidPayment', ctx => ctx.data.payment?.valid === true)

// ❌ Avoid
.node('step3', { label: 'Step 3' })
.guard('check1', ctx => ctx.data.x === true)
```

### 4. **Handle All Edge Cases**
Ensure every node has a path to an endpoint:

```typescript
// ✅ Good - all paths covered
.edge({ from: 'process', to: 'success', guards: ['success'] })
.edge({ from: 'process', to: 'retry', guards: ['!success', 'canRetry'] })
.edge({ from: 'process', to: 'failed', guards: ['!success', '!canRetry'] })
```

---

## Next Steps

- **[Testing Guide](./testing.md)** - Test these patterns
- **[Architecture](./architecture.md)** - Understand the internals
- **[API Reference](../index.html)** - Explore all options
