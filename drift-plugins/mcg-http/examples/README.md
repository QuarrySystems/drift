# MCG HTTP Plugin Examples

This directory contains examples demonstrating various use cases of the MCG HTTP plugin.

## Files

### `basic-usage.ts`
Simple examples covering fundamental HTTP operations:
- **Simple GET Request** - Basic data fetching
- **POST Request** - Creating resources
- **Dynamic URLs** - Using context data in URLs
- **Authentication** - Adding auth headers
- **Retry Logic** - Handling unreliable endpoints
- **Transformations** - Request/response transformations
- **Validation** - Response validation
- **Complete Workflow** - Multi-step workflow

### `advanced-workflow.ts`
Complex real-world scenarios:
- **User Onboarding** - Multi-step user registration flow
- **E-commerce Order Processing** - Inventory, payment, shipment workflow
- **Data Aggregation** - Parallel API calls with synchronization
- **Webhook Processing** - Webhook validation and retry logic

## Running Examples

### Run Basic Examples
```bash
npx ts-node examples/basic-usage.ts
```

### Run Advanced Examples
```bash
npx ts-node examples/advanced-workflow.ts
```

### Run Specific Example
```typescript
import { simpleGetExample } from './examples/basic-usage';
import { Manager } from '@quarry-systems/managed-cyclic-graph';

const graph = simpleGetExample();
const manager = new Manager(graph);
const runId = await manager.start();
```

## Example Patterns

### 1. Basic HTTP Request
```typescript
.node('fetchData', {
  label: 'Fetch Data',
  execute: [
    createHttpAction('fetchData', httpGet('https://api.example.com/data'))
  ]
})
```

### 2. With Authentication
```typescript
.node('fetchProtected', {
  label: 'Fetch Protected',
  execute: [
    createHttpAction('fetchProtected', withAuth(
      httpGet('https://api.example.com/protected'),
      '${global.apiToken}',
      'Bearer'
    ))
  ]
})
```

### 3. With Retry Logic
```typescript
.node('unreliableEndpoint', {
  label: 'Fetch with Retry',
  execute: [
    createHttpAction('unreliableEndpoint', withRetry(
      httpGet('https://api.example.com/unreliable'),
      3,      // retries
      2000    // delay ms
    ))
  ]
})
```

### 4. Request Transformation
```typescript
.node('transformedRequest', {
  label: 'Transformed Request',
  execute: [
    createHttpAction('transformedRequest', {
      url: 'https://api.example.com/data',
      method: 'POST',
      transformRequest: (body, ctx) => ({
        ...body,
        timestamp: Date.now(),
        userId: ctx.injected.userId
      })
    })
  ]
})
```

### 5. Response Validation
```typescript
.node('validatedRequest', {
  label: 'Validated Request',
  execute: [
    createHttpAction('validatedRequest', {
      url: 'https://api.example.com/data',
      method: 'GET',
      validateResponse: (response) => {
        if (!response.ok) {
          return `Request failed: ${response.status}`;
        }
        return true;
      }
    })
  ]
})
```

### 6. Parallel Requests with Synchronization
```typescript
// Create guard to wait for all parallel requests
.guard('allDataFetched', {
  id: 'allDataFetched',
  evaluate: (ctx: any) => {
    const hasData1 = !!ctx.data.http?.fetch1?.response;
    const hasData2 = !!ctx.data.http?.fetch2?.response;
    const hasData3 = !!ctx.data.http?.fetch3?.response;
    
    return hasData1 && hasData2 && hasData3
      ? { ok: true }
      : { ok: false, reason: 'Waiting for all data' };
  }
})

// Trigger parallel requests
.edge('start', 'fetch1', 'any')
.edge('start', 'fetch2', 'any')
.edge('start', 'fetch3', 'any')

// Synchronize before continuing
.edge('fetch1', 'aggregate', 'allDataFetched')
.edge('fetch2', 'aggregate', 'allDataFetched')
.edge('fetch3', 'aggregate', 'allDataFetched')
```

### 7. Using Context Data in URLs
```typescript
// Template variables are resolved at runtime
.node('fetchUser', {
  execute: [
    createHttpAction('fetchUser', {
      url: 'https://api.example.com/users/${injected.userId}',
      method: 'GET'
    })
  ]
})
```

### 8. Chaining Requests with Data Dependencies
```typescript
// First request
.node('fetchUser', {
  execute: [
    createHttpAction('fetchUser', httpGet('https://api.example.com/users/1'))
  ]
})

// Second request uses data from first
.node('fetchUserPosts', {
  execute: [
    createHttpAction('fetchUserPosts', {
      url: 'https://api.example.com/users/${data.http.fetchUser.response.body.id}/posts',
      method: 'GET'
    })
  ]
})

.edge('fetchUser', 'fetchUserPosts', 'any')
```

## Response Data Structure

HTTP responses are stored in the context at `data.http.{nodeId}`:

```typescript
{
  request: {
    url: string,
    method: string,
    headers: Record<string, string>,
    body?: any,
    runId: string,
    step: number,
    ts: number
  },
  response: {
    status: number,
    ok: boolean,
    statusText: string,
    headers: Record<string, string>,
    body: any
  },
  meta: {
    attempts: number,
    duration: number,
    success: boolean
  },
  error?: {
    message: string,
    code: string,
    status?: number
  }
}
```

## Tips

1. **Use meaningful node IDs** - They determine where responses are stored
2. **Add retry logic** for external APIs - Networks are unreliable
3. **Set timeouts** - Prevent hanging requests
4. **Validate responses** - Catch issues early
5. **Use transformations** - Keep your data clean
6. **Leverage context data** - Build dynamic workflows
7. **Handle errors gracefully** - Use error handlers and guards

## Testing with Mock APIs

The examples use JSONPlaceholder (https://jsonplaceholder.typicode.com) for testing, which provides free fake REST API endpoints.

For production use, replace with your actual API endpoints.

## Need Help?

- Check the main [README](../README.md) for detailed API documentation
- Review the [source code](../src/index.ts) for implementation details
- Open an issue on GitHub for questions or bugs
