# MCG Common Patterns - AI Agent Reference

**Focus:** Production-ready patterns and best practices for common MCG use cases

---

## 🎯 Pattern Categories

1. **RAG (Retrieval-Augmented Generation)**
2. **Iterative Workflows**
3. **Multi-Path Remediation**
4. **Approval Workflows**
5. **Data Processing Pipelines**
6. **State Machines**
7. **Agentic Workflows**

---

## 📚 Pattern 1: RAG (Retrieval-Augmented Generation)

### Complete RAG Pipeline

```typescript
import { ManagedCyclicGraph, Manager, propose } from '@quarry-systems/managed-cyclic-graph';
import { mcgOpenAIPlugin, gpt4o, getOpenAIEmbeddingAdapter, configureOpenAI } from '@quarry-systems/mcg-openai';
import { createChromaVector } from '@quarry-systems/mcg-vector-chroma';
import { defaultSecretsAdapter } from '@quarry-systems/mcg-secrets';

async function createRAGWorkflow() {
  // Initialize services
  const secrets = defaultSecretsAdapter();
  const vectors = await createChromaVector({ 
    collection: 'docs',
    url: process.env.CHROMA_URL 
  });
  const embeddings = getOpenAIEmbeddingAdapter();
  
  const apiKey = await secrets.resolve('env:OPENAI_API_KEY');
  configureOpenAI({ apiKey });

  // Create services plugin
  const servicesPlugin = {
    name: 'rag-services',
    services: { secrets, vectors, embeddings }
  };

  // Build RAG graph
  const graph = new ManagedCyclicGraph('rag-workflow')
    .use(mcgOpenAIPlugin)
    .use(servicesPlugin as any)
    
    // Step 1: Embed query
    .node('embedQuery', {
      label: 'Embed User Query',
      execute: [{
        id: 'embed-query',
        run: async (ctx) => {
          const query = ctx.data.query as string;
          const services = (ctx as any).services;
          
          const result = await services.embeddings.embed({
            input: query,
            model: 'text-embedding-3-small'
          });
          
          return propose(ctx, {
            op: 'set',
            path: 'data.queryEmbedding',
            value: result.embeddings[0],
            ts: Date.now(),
            by: 'embed-query'
          });
        }
      }]
    })
    
    // Step 2: Search vector DB
    .node('searchDocs', {
      label: 'Search Documents',
      execute: [{
        id: 'search-docs',
        run: async (ctx) => {
          const embedding = ctx.data.queryEmbedding as number[];
          const services = (ctx as any).services;
          
          const results = await services.vectors.query(embedding, {
            topK: 5,
            minScore: 0.7
          });
          
          return propose(ctx, {
            op: 'set',
            path: 'data.retrievedDocs',
            value: results,
            ts: Date.now(),
            by: 'search-docs'
          });
        }
      }]
    })
    
    // Step 3: Generate answer with LLM
    .node('generateAnswer', {
      label: 'Generate Answer',
      type: 'llmnode',
      execute: [{
        id: 'build-prompt',
        run: async (ctx) => {
          const query = ctx.data.query as string;
          const docs = ctx.data.retrievedDocs as any[];
          
          const context = docs
            .map((doc, i) => `[Document ${i + 1}]\n${doc.document}`)
            .join('\n\n');
          
          const prompt = `Question: ${query}\n\nContext:\n${context}\n\nAnswer:`;
          
          return propose(ctx, {
            op: 'set',
            path: 'data.userPrompt',
            value: prompt,
            ts: Date.now(),
            by: 'build-prompt'
          });
        }
      }],
      meta: {
        llm: gpt4o({
          systemPrompt: 'Answer based ONLY on provided context. If insufficient info, say so.',
          userPromptPath: 'data.userPrompt',
          temperature: 0.3,
          maxTokens: 500,
          responseStorePath: 'data.answer'
        })
      }
    })
    
    .edge('embedQuery', 'searchDocs')
    .edge('searchDocs', 'generateAnswer')
    .start('embedQuery')
    .build();

  return { graph, services };
}

// Usage
const { graph } = await createRAGWorkflow();
const manager = new Manager(graph);

const runId = await manager.start({
  initialContext: {
    data: { query: 'What is MCG?' }
  }
});

const snapshot = await manager.getSnapshot(runId);
const answer = snapshot?.ctx.data.answer;
console.log('Answer:', answer);
```

---

## 🔄 Pattern 2: Iterative Workflows

### Convergence Detection

```typescript
const iterativeGraph = new ManagedCyclicGraph('iterative-process')
  .guard('notConverged', {
    id: 'notConverged',
    evaluate: (ctx) => {
      const iteration = ctx.data.iteration as number || 0;
      const maxIterations = ctx.data.maxIterations as number || 50;
      const converged = ctx.data.converged as boolean || false;
      
      return { ok: !converged && iteration < maxIterations };
    }
  })
  .guard('converged', {
    id: 'converged',
    evaluate: (ctx) => {
      const iteration = ctx.data.iteration as number || 0;
      const maxIterations = ctx.data.maxIterations as number || 50;
      const converged = ctx.data.converged as boolean || false;
      
      return { ok: converged || iteration >= maxIterations };
    }
  })
  
  .node('initialize', {
    execute: [{
      id: 'init',
      run: async (ctx) => {
        return propose(ctx, {
          op: 'set',
          path: 'data',
          value: {
            ...ctx.data,
            iteration: 0,
            converged: false,
            previousValue: null,
            threshold: 0.01
          },
          ts: Date.now(),
          by: 'init'
        });
      }
    }]
  })
  
  .node('iterate', {
    execute: [{
      id: 'compute',
      run: async (ctx) => {
        const iteration = (ctx.data.iteration as number) + 1;
        const previousValue = ctx.data.currentValue as number | null;
        
        // Compute new value
        const currentValue = await computeIteration(ctx.data);
        
        // Check convergence
        let converged = false;
        if (previousValue !== null) {
          const change = Math.abs(currentValue - previousValue);
          const threshold = ctx.data.threshold as number;
          converged = change < threshold;
        }
        
        return propose(ctx, {
          op: 'set',
          path: 'data',
          value: {
            ...ctx.data,
            iteration,
            currentValue,
            previousValue,
            converged
          },
          ts: Date.now(),
          by: 'compute'
        });
      }
    }]
  })
  
  .node('complete', { isEndpoint: true })
  
  .edge('initialize', 'iterate')
  .edge('iterate', 'iterate', ['notConverged'])  // Loop back
  .edge('iterate', 'complete', ['converged'])    // Exit
  
  .start('initialize')
  .build();
```

### Bounded Retry Loop

```typescript
const retryGraph = new ManagedCyclicGraph('retry-workflow')
  .guard('canRetry', {
    id: 'canRetry',
    evaluate: (ctx) => {
      const retries = ctx.data.retries as number || 0;
      const maxRetries = ctx.data.maxRetries as number || 3;
      return { ok: retries < maxRetries };
    }
  })
  .guard('exhausted', {
    id: 'exhausted',
    evaluate: (ctx) => {
      const retries = ctx.data.retries as number || 0;
      const maxRetries = ctx.data.maxRetries as number || 3;
      return { ok: retries >= maxRetries };
    }
  })
  
  .node('attempt', {
    execute: [{
      id: 'try-operation',
      run: async (ctx) => {
        try {
          const result = await riskyOperation();
          
          return propose(ctx, {
            op: 'set',
            path: 'data.result',
            value: result,
            ts: Date.now(),
            by: 'try-operation'
          });
        } catch (error) {
          const retries = (ctx.data.retries as number || 0) + 1;
          
          return propose(ctx, {
            op: 'set',
            path: 'data.retries',
            value: retries,
            ts: Date.now(),
            by: 'try-operation'
          });
        }
      }
    }]
  })
  
  .node('backoff', {
    execute: [{
      id: 'wait',
      run: async (ctx) => {
        const retries = ctx.data.retries as number;
        const delay = Math.pow(2, retries) * 1000; // Exponential backoff
        
        await new Promise(resolve => setTimeout(resolve, delay));
        return ctx;
      }
    }]
  })
  
  .node('success', { isEndpoint: true })
  .node('failure', { isEndpoint: true })
  
  .edge('attempt', 'success')  // Success path
  .edge('attempt', 'backoff', ['canRetry'])
  .edge('backoff', 'attempt')  // Retry
  .edge('attempt', 'failure', ['exhausted'])
  
  .start('attempt')
  .build();
```

---

## 🔀 Pattern 3: Multi-Path Remediation

### Tiered Error Handling

```typescript
const remediationGraph = new ManagedCyclicGraph('remediation')
  .guard('canAutoFix', {
    id: 'canAutoFix',
    evaluate: (ctx) => ({
      ok: ctx.data.errorType === 'transient' && ctx.data.autoFixAttempts < 3
    })
  })
  .guard('needsManualReview', {
    id: 'needsManualReview',
    evaluate: (ctx) => ({
      ok: ctx.data.errorType === 'validation' || ctx.data.autoFixAttempts >= 3
    })
  })
  .guard('critical', {
    id: 'critical',
    evaluate: (ctx) => ({
      ok: ctx.data.errorType === 'critical'
    })
  })
  
  .node('process', {
    execute: [{
      id: 'main-process',
      run: async (ctx) => {
        try {
          const result = await processData(ctx.data.input);
          
          return propose(ctx, {
            op: 'set',
            path: 'data.result',
            value: result,
            ts: Date.now(),
            by: 'main-process'
          });
        } catch (error: any) {
          // Classify error
          const errorType = classifyError(error);
          
          return propose(ctx, {
            op: 'set',
            path: 'data',
            value: {
              ...ctx.data,
              error: error.message,
              errorType,
              autoFixAttempts: 0
            },
            ts: Date.now(),
            by: 'main-process'
          });
        }
      }
    }]
  })
  
  .node('autoFix', {
    execute: [{
      id: 'auto-fix',
      run: async (ctx) => {
        const attempts = (ctx.data.autoFixAttempts as number) + 1;
        
        // Attempt automatic fix
        await attemptAutoFix(ctx.data.error);
        
        return propose(ctx, {
          op: 'set',
          path: 'data.autoFixAttempts',
          value: attempts,
          ts: Date.now(),
          by: 'auto-fix'
        });
      }
    }]
  })
  
  .node('manualReview', {
    execute: [{
      id: 'create-ticket',
      run: async (ctx) => {
        const ticket = await createSupportTicket({
          error: ctx.data.error,
          context: ctx.data
        });
        
        return propose(ctx, {
          op: 'set',
          path: 'data.ticket',
          value: ticket,
          ts: Date.now(),
          by: 'create-ticket'
        });
      }
    }]
  })
  
  .node('escalate', {
    execute: [{
      id: 'alert',
      run: async (ctx) => {
        await sendCriticalAlert({
          error: ctx.data.error,
          context: ctx.data
        });
        
        return ctx;
      }
    }]
  })
  
  .node('success', { isEndpoint: true })
  .node('pending', { isEndpoint: true })
  .node('critical', { isEndpoint: true })
  
  .edge('process', 'success')  // Happy path
  .edge('process', 'autoFix', ['canAutoFix'])
  .edge('autoFix', 'process')  // Retry after fix
  .edge('process', 'manualReview', ['needsManualReview'])
  .edge('manualReview', 'pending')
  .edge('process', 'escalate', ['critical'])
  .edge('escalate', 'critical')
  
  .start('process')
  .build();
```

---

## ✅ Pattern 4: Approval Workflows

### Multi-Stage Approval

```typescript
const approvalGraph = new ManagedCyclicGraph('approval-workflow')
  .guard('needsManagerApproval', {
    id: 'needsManagerApproval',
    evaluate: (ctx) => ({
      ok: (ctx.data.amount as number) > 1000
    })
  })
  .guard('needsDirectorApproval', {
    id: 'needsDirectorApproval',
    evaluate: (ctx) => ({
      ok: (ctx.data.amount as number) > 10000
    })
  })
  .guard('approved', {
    id: 'approved',
    evaluate: (ctx) => ({
      ok: ctx.data.status === 'approved'
    })
  })
  .guard('rejected', {
    id: 'rejected',
    evaluate: (ctx) => ({
      ok: ctx.data.status === 'rejected'
    })
  })
  
  .node('submit', {
    execute: [{
      id: 'validate-submission',
      run: async (ctx) => {
        const request = ctx.data.request as any;
        
        // Validate request
        if (!request.amount || !request.purpose) {
          throw new Error('Invalid request');
        }
        
        return propose(ctx, {
          op: 'set',
          path: 'data',
          value: {
            ...ctx.data,
            amount: request.amount,
            status: 'pending',
            approvals: []
          },
          ts: Date.now(),
          by: 'validate-submission'
        });
      }
    }]
  })
  
  .node('managerApproval', {
    execute: [{
      id: 'request-manager-approval',
      run: async (ctx) => {
        // Send approval request
        await sendApprovalRequest({
          type: 'manager',
          request: ctx.data.request
        });
        
        // Wait for approval (in real app, this would be async)
        const approval = await waitForApproval('manager');
        
        let updatedCtx = propose(ctx, {
          op: 'push-uniq',
          path: 'data.approvals',
          value: { level: 'manager', status: approval.status },
          ts: Date.now(),
          by: 'request-manager-approval'
        });
        
        updatedCtx = propose(updatedCtx, {
          op: 'set',
          path: 'data.status',
          value: approval.status,
          ts: Date.now(),
          by: 'request-manager-approval'
        });
        
        return updatedCtx;
      }
    }]
  })
  
  .node('directorApproval', {
    execute: [{
      id: 'request-director-approval',
      run: async (ctx) => {
        await sendApprovalRequest({
          type: 'director',
          request: ctx.data.request
        });
        
        const approval = await waitForApproval('director');
        
        let updatedCtx = propose(ctx, {
          op: 'push-uniq',
          path: 'data.approvals',
          value: { level: 'director', status: approval.status },
          ts: Date.now(),
          by: 'request-director-approval'
        });
        
        updatedCtx = propose(updatedCtx, {
          op: 'set',
          path: 'data.status',
          value: approval.status,
          ts: Date.now(),
          by: 'request-director-approval'
        });
        
        return updatedCtx;
      }
    }]
  })
  
  .node('autoApprove', {
    execute: [{
      id: 'auto-approve',
      run: async (ctx) => {
        return propose(ctx, {
          op: 'set',
          path: 'data.status',
          value: 'approved',
          ts: Date.now(),
          by: 'auto-approve'
        });
      }
    }]
  })
  
  .node('approved', { isEndpoint: true })
  .node('rejected', { isEndpoint: true })
  
  .edge('submit', 'autoApprove')  // Default: auto-approve
  .edge('submit', 'managerApproval', ['needsManagerApproval'])
  .edge('managerApproval', 'approved', ['approved'])
  .edge('managerApproval', 'rejected', ['rejected'])
  .edge('managerApproval', 'directorApproval', ['needsDirectorApproval', 'approved'])
  .edge('directorApproval', 'approved', ['approved'])
  .edge('directorApproval', 'rejected', ['rejected'])
  .edge('autoApprove', 'approved')
  
  .start('submit')
  .build();
```

---

## 🔄 Pattern 5: Data Processing Pipeline

### ETL Pipeline

```typescript
const etlGraph = new ManagedCyclicGraph('etl-pipeline')
  .node('extract', {
    label: 'Extract Data',
    execute: [{
      id: 'fetch-data',
      run: async (ctx) => {
        const source = ctx.data.source as string;
        const rawData = await fetchFromSource(source);
        
        return propose(ctx, {
          op: 'set',
          path: 'data.rawData',
          value: rawData,
          ts: Date.now(),
          by: 'fetch-data'
        });
      }
    }]
  })
  
  .node('transform', {
    label: 'Transform Data',
    execute: [{
      id: 'clean-data',
      run: async (ctx) => {
        const raw = ctx.data.rawData as any[];
        
        // Clean and transform
        const cleaned = raw
          .filter(item => item.valid)
          .map(item => ({
            id: item.id,
            value: normalizeValue(item.value),
            timestamp: new Date(item.timestamp)
          }));
        
        return propose(ctx, {
          op: 'set',
          path: 'data.cleanedData',
          value: cleaned,
          ts: Date.now(),
          by: 'clean-data'
        });
      }
    }],
    policy: {
      timeoutMs: 60000,  // 1 minute timeout
      retries: 2
    }
  })
  
  .node('validate', {
    label: 'Validate Data',
    execute: [{
      id: 'validate-schema',
      run: async (ctx) => {
        const data = ctx.data.cleanedData as any[];
        
        const errors = [];
        for (const item of data) {
          const validation = validateSchema(item);
          if (!validation.valid) {
            errors.push({ id: item.id, errors: validation.errors });
          }
        }
        
        return propose(ctx, {
          op: 'set',
          path: 'data.validationErrors',
          value: errors,
          ts: Date.now(),
          by: 'validate-schema'
        });
      }
    }]
  })
  
  .node('load', {
    label: 'Load Data',
    execute: [{
      id: 'batch-insert',
      run: async (ctx) => {
        const data = ctx.data.cleanedData as any[];
        const destination = ctx.data.destination as string;
        
        // Batch insert
        const batchSize = 100;
        for (let i = 0; i < data.length; i += batchSize) {
          const batch = data.slice(i, i + batchSize);
          await insertBatch(destination, batch);
        }
        
        return propose(ctx, {
          op: 'set',
          path: 'data.recordsLoaded',
          value: data.length,
          ts: Date.now(),
          by: 'batch-insert'
        });
      }
    }]
  })
  
  .node('complete', { isEndpoint: true })
  
  .edge('extract', 'transform')
  .edge('transform', 'validate')
  .edge('validate', 'load')
  .edge('load', 'complete')
  
  .start('extract')
  .build();
```

---

## 🤖 Pattern 6: Agentic Workflow

### Multi-Agent Collaboration

```typescript
const agenticGraph = new ManagedCyclicGraph('agent-workflow')
  .use(mcgOpenAIPlugin)
  
  .node('planner', {
    type: 'llmnode',
    execute: [{
      id: 'create-plan',
      run: async (ctx) => {
        const task = ctx.data.task as string;
        const prompt = `Create a step-by-step plan for: ${task}`;
        
        return propose(ctx, {
          op: 'set',
          path: 'data.userPrompt',
          value: prompt,
          ts: Date.now(),
          by: 'create-plan'
        });
      }
    }],
    meta: {
      llm: gpt4o({
        systemPrompt: 'You are a planning agent. Create detailed, actionable plans.',
        userPromptPath: 'data.userPrompt',
        responseStorePath: 'data.plan'
      })
    }
  })
  
  .node('executor', {
    execute: [{
      id: 'execute-steps',
      run: async (ctx) => {
        const plan = ctx.data.plan as any;
        const steps = parsePlan(plan);
        
        const results = [];
        for (const step of steps) {
          const result = await executeStep(step);
          results.push(result);
        }
        
        return propose(ctx, {
          op: 'set',
          path: 'data.executionResults',
          value: results,
          ts: Date.now(),
          by: 'execute-steps'
        });
      }
    }]
  })
  
  .node('reviewer', {
    type: 'llmnode',
    execute: [{
      id: 'review-results',
      run: async (ctx) => {
        const results = ctx.data.executionResults as any[];
        const prompt = `Review these results and provide feedback:\n${JSON.stringify(results, null, 2)}`;
        
        return propose(ctx, {
          op: 'set',
          path: 'data.userPrompt',
          value: prompt,
          ts: Date.now(),
          by: 'review-results'
        });
      }
    }],
    meta: {
      llm: gpt4o({
        systemPrompt: 'You are a review agent. Evaluate results and suggest improvements.',
        userPromptPath: 'data.userPrompt',
        responseStorePath: 'data.review'
      })
    }
  })
  
  .node('complete', { isEndpoint: true })
  
  .edge('planner', 'executor')
  .edge('executor', 'reviewer')
  .edge('reviewer', 'complete')
  
  .start('planner')
  .build();
```

---

## 📚 Best Practices Summary

### ✅ DO:

1. **Use descriptive node IDs and labels**
2. **Add error handling at every node**
3. **Use guards for conditional logic**
4. **Implement bounded loops with max iterations**
5. **Add convergence detection for iterative processes**
6. **Use node-local state to avoid collisions**
7. **Implement idempotency for external calls**
8. **Add comprehensive logging**
9. **Use timeouts and retries appropriately**
10. **Test workflows with mocked services**

### ❌ DON'T:

1. **Don't create infinite loops without bounds**
2. **Don't mutate context directly**
3. **Don't ignore errors silently**
4. **Don't hardcode configuration**
5. **Don't skip validation**
6. **Don't forget to clean up resources**
7. **Don't use blocking operations without timeouts**
8. **Don't skip testing edge cases**

---

## 📚 Related Documentation

- **Main Guide**: `./ai_agent.md`
- **Context Management**: `./ai_agent_context.md`
- **Plugin System**: `./ai_agent_plugins.md`
- **Execution**: `./ai_agent_execution.md`

---

**Last Updated:** 2025-12-22  
**For:** AI Agents implementing MCG patterns
