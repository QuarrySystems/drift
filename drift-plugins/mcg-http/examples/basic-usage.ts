/**
 * Basic HTTP Plugin Usage Examples
 */

import { ManagedCyclicGraph, Manager } from '@quarry-systems/drift-core';
import { mcgHttpPlugin, httpGet, httpPost, withAuth, withRetry, createHttpAction } from '../src/index';

// ============================================================================
// Example 1: Simple GET Request
// ============================================================================

export function simpleGetExample() {
  const graph = new ManagedCyclicGraph('simpleGet')
    .use(mcgHttpPlugin)
    
    .node('fetchData', {
      label: 'Fetch Data',
      execute: [
        createHttpAction('fetchData', httpGet('https://jsonplaceholder.typicode.com/posts/1'))
      ]
    })
    
    .node('end', { label: 'End', isEndpoint: true })
    
    .edge('fetchData', 'end', 'any')
    .start('fetchData')
    .build();

  return graph;
}

// ============================================================================
// Example 2: POST Request with Body
// ============================================================================

export function postRequestExample() {
  const graph = new ManagedCyclicGraph('postRequest')
    .use(mcgHttpPlugin)
    
    .node('createPost', {
      label: 'Create Post',
      execute: [
        createHttpAction('createPost', httpPost('https://jsonplaceholder.typicode.com/posts', {
          title: 'My New Post',
          body: 'This is the content',
          userId: 1
        }))
      ]
    })
    
    .node('end', { label: 'End', isEndpoint: true })
    
    .edge('createPost', 'end', 'any')
    .start('createPost')
    .build();

  return graph;
}

// ============================================================================
// Example 3: Dynamic URL with Context Data
// ============================================================================

export function dynamicUrlExample() {
  const graph = new ManagedCyclicGraph<{}, { userId: number }>('dynamicUrl')
    .use(mcgHttpPlugin)
    
    .node('fetchUser', {
      label: 'Fetch User',
      execute: [
        createHttpAction('fetchUser', {
          url: 'https://jsonplaceholder.typicode.com/users/${injected.userId}',
          method: 'GET'
        })
      ]
    })
    
    .node('fetchUserPosts', {
      label: 'Fetch User Posts',
      execute: [
        createHttpAction('fetchUserPosts', {
          url: 'https://jsonplaceholder.typicode.com/users/${injected.userId}/posts',
          method: 'GET',
          queryParams: {
            _limit: 5
          }
        })
      ]
    })
    
    .node('end', { label: 'End', isEndpoint: true })
    
    .edge('fetchUser', 'fetchUserPosts', 'any')
    .edge('fetchUserPosts', 'end', 'any')
    .start('fetchUser')
    .build();

  return graph;
}

// ============================================================================
// Example 4: Authentication
// ============================================================================

export function authenticationExample() {
  const graph = new ManagedCyclicGraph<{ apiToken: string }, {}>('authenticated')
    .use(mcgHttpPlugin)
    
    .node('fetchProtected', {
      label: 'Fetch Protected Resource',
      execute: [
        createHttpAction('fetchProtected', withAuth(
          httpGet('https://api.example.com/protected'),
          '${global.apiToken}',
          'Bearer'
        ))
      ]
    })
    
    .node('end', { label: 'End', isEndpoint: true })
    
    .edge('fetchProtected', 'end', 'any')
    .start('fetchProtected')
    .build();

  return graph;
}

// ============================================================================
// Example 5: Retry Logic
// ============================================================================

export function retryExample() {
  const graph = new ManagedCyclicGraph('withRetry')
    .use(mcgHttpPlugin)
    
    .node('unreliableEndpoint', {
      label: 'Fetch from Unreliable Endpoint',
      execute: [
        createHttpAction('unreliableEndpoint', withRetry(
          httpGet('https://api.example.com/unreliable'),
          3,      // 3 retries
          2000    // 2 second delay between retries
        ))
      ]
    })
    
    .node('end', { label: 'End', isEndpoint: true })
    
    .edge('unreliableEndpoint', 'end', 'any')
    .start('unreliableEndpoint')
    .build();

  return graph;
}

// ============================================================================
// Example 6: Request and Response Transformation
// ============================================================================

export function transformationExample() {
  const graph = new ManagedCyclicGraph('transformation')
    .use(mcgHttpPlugin)
    
    .node('transformedRequest', {
      label: 'Transformed Request',
      execute: [
        createHttpAction('transformedRequest', {
          url: 'https://jsonplaceholder.typicode.com/posts',
          method: 'POST',
          body: {
            rawTitle: 'my post',
            rawContent: 'some content'
          },
          transformRequest: (body: any) => ({
            title: body.rawTitle.toUpperCase(),
            body: body.rawContent,
            userId: 1,
            timestamp: Date.now()
          }),
          transformResponse: (body: any) => ({
            postId: body.id,
            createdAt: new Date().toISOString()
          }),
          responseStorePath: 'data.createdPost'
        })
      ]
    })
    
    .node('end', { label: 'End', isEndpoint: true })
    
    .edge('transformedRequest', 'end', 'any')
    .start('transformedRequest')
    .build();

  return graph;
}

// ============================================================================
// Example 7: Response Validation
// ============================================================================

export function validationExample() {
  const graph = new ManagedCyclicGraph('validation')
    .use(mcgHttpPlugin)
    
    .node('validatedRequest', {
      label: 'Validated Request',
      execute: [
        createHttpAction('validatedRequest', {
          url: 'https://jsonplaceholder.typicode.com/posts/1',
          method: 'GET',
          validateResponse: (response: { ok: any; status: any; body: any; }) => {
            if (!response.ok) {
              return `Request failed with status ${response.status}`;
            }
            
            const body = response.body as any;
            if (!body || !body.id || !body.title) {
              return 'Invalid response structure';
            }
            
            return true; // Validation passed
          }
        })
      ]
    })
    
    .node('end', { label: 'End', isEndpoint: true })
    
    .edge('validatedRequest', 'end', 'any')
    .start('validatedRequest')
    .build();

  return graph;
}

// ============================================================================
// Example 8: Complete Workflow
// ============================================================================

export function completeWorkflowExample() {
  const graph = new ManagedCyclicGraph<{ apiKey: string }, { userId: number }>('completeWorkflow')
    .use(mcgHttpPlugin)
    
    // Step 1: Fetch user data
    .node('fetchUser', {
      label: 'Fetch User',
      execute: [
        createHttpAction('fetchUser', withAuth(
          httpGet('https://jsonplaceholder.typicode.com/users/${injected.userId}'),
          '${global.apiKey}'
        ))
      ]
    })
    
    // Step 2: Fetch user's posts
    .node('fetchPosts', {
      label: 'Fetch Posts',
      execute: [
        createHttpAction('fetchPosts', {
          url: 'https://jsonplaceholder.typicode.com/users/${injected.userId}/posts',
          method: 'GET',
          queryParams: {
            _limit: 10
          }
        })
      ]
    })
    
    // Step 3: Create a summary post
    .node('createSummary', {
      label: 'Create Summary',
      execute: [
        createHttpAction('createSummary', {
          url: 'https://jsonplaceholder.typicode.com/posts',
          method: 'POST',
          transformRequest: (_: any, ctx: any) => {
            const user = ctx.data.http?.fetchUser?.response?.body as any;
            const posts = ctx.data.http?.fetchPosts?.response?.body as any[];
            
            return {
              title: `Summary for ${user?.name}`,
              body: `User has ${posts?.length || 0} posts`,
              userId: ctx.injected.userId
            };
          },
          responseStorePath: 'data.summary'
        })
      ]
    })
    
    .node('end', { label: 'End', isEndpoint: true })
    
    .edge('fetchUser', 'fetchPosts', 'any')
    .edge('fetchPosts', 'createSummary', 'any')
    .edge('createSummary', 'end', 'any')
    .start('fetchUser')
    .build();

  return graph;
}

// ============================================================================
// Running Examples
// ============================================================================

async function runExample(name: string, graph: any, injected: any = {}, global: any = {}) {
  console.log(`\n${'='.repeat(60)}`);
  console.log(`Running: ${name}`);
  console.log('='.repeat(60));
  
  const manager = new Manager(graph);
  const runId = await manager.start({ 
    initialContext: {
      global,
      injected
    } as any
  });
  
  const snapshot = await manager.getSnapshot(runId);
  console.log('\nFinal Context:');
  console.log(JSON.stringify(snapshot?.ctx, null, 2));
  
  return snapshot;
}

// Run all examples
if (require.main === module) {
  (async () => {
    try {
      // Example 1: Simple GET
      await runExample('Simple GET', simpleGetExample());
      
      // Example 2: POST Request
      await runExample('POST Request', postRequestExample());
      
      // Example 3: Dynamic URL
      await runExample('Dynamic URL', dynamicUrlExample(), { userId: 1 });
      
      // Example 6: Transformation
      await runExample('Transformation', transformationExample());
      
      // Example 7: Validation
      await runExample('Validation', validationExample());
      
      // Example 8: Complete Workflow
      await runExample(
        'Complete Workflow',
        completeWorkflowExample(),
        { userId: 1 },
        { apiKey: 'demo-key' }
      );
      
    } catch (error) {
      console.error('Error running examples:', error);
    }
  })();
}
