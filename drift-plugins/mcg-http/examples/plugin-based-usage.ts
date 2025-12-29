/**
 * Plugin-Based HTTP Usage Examples
 * 
 * Demonstrates using the HTTP plugin via the .use() method and node types.
 * This is the recommended approach for consistent HTTP handling across nodes.
 */

import { ManagedCyclicGraph, Manager } from '@quarry-systems/drift-core';
import { 
  mcgHttpPlugin,
  httpGet, 
  httpPost, 
  withAuth, 
  withRetry 
} from '../src/index';

// ============================================================================
// Example 1: Simple GET Request (Plugin-Based)
// ============================================================================

export function pluginBasedGetExample() {
  const graph = new ManagedCyclicGraph('pluginGet')
    .use(mcgHttpPlugin)  // Register the plugin
    
    .node('fetchData', {
      label: 'Fetch Data',
      type: 'httpnode',  // Specify node type to trigger plugin handler
      meta: {
        http: httpGet('https://jsonplaceholder.typicode.com/posts/1')
      }
    })
    
    .node('end', { label: 'End', isEndpoint: true })
    
    .edge('fetchData', 'end', 'any')
    .start('fetchData')
    .build();

  return graph;
}

// ============================================================================
// Example 2: POST Request (Plugin-Based)
// ============================================================================

export function pluginBasedPostExample() {
  const graph = new ManagedCyclicGraph('pluginPost')
    .use(mcgHttpPlugin)
    
    .node('createPost', {
      label: 'Create Post',
      type: 'httpnode',
      meta: {
        http: httpPost('https://jsonplaceholder.typicode.com/posts', {
          title: 'My New Post',
          body: 'This is the content',
          userId: 1
        })
      }
    })
    
    .node('end', { label: 'End', isEndpoint: true })
    
    .edge('createPost', 'end', 'any')
    .start('createPost')
    .build();

  return graph;
}

// ============================================================================
// Example 3: Multi-Step Workflow (Plugin-Based)
// ============================================================================

export function pluginBasedWorkflowExample() {
  const graph = new ManagedCyclicGraph<
    { apiKey: string },
    { userId: number }
  >('pluginWorkflow')
    .use(mcgHttpPlugin)
    
    // Step 1: Fetch user
    .node('fetchUser', {
      label: 'Fetch User',
      type: 'httpnode',
      meta: {
        http: withAuth(
          httpGet('https://jsonplaceholder.typicode.com/users/${injected.userId}'),
          '${global.apiKey}'
        )
      }
    })
    
    // Step 2: Fetch user's posts
    .node('fetchPosts', {
      label: 'Fetch Posts',
      type: 'httpnode',
      meta: {
        http: {
          url: 'https://jsonplaceholder.typicode.com/users/${injected.userId}/posts',
          method: 'GET',
          queryParams: {
            _limit: 5
          }
        }
      }
    })
    
    // Step 3: Create summary
    .node('createSummary', {
      label: 'Create Summary',
      type: 'httpnode',
      meta: {
        http: {
          url: 'https://jsonplaceholder.typicode.com/posts',
          method: 'POST',
          transformRequest: (_: any, ctx: any) => {
            const user = ctx.data.http?.fetchUser?.response?.body;
            const posts = ctx.data.http?.fetchPosts?.response?.body;
            
            return {
              title: `Summary for ${user?.name}`,
              body: `User has ${posts?.length || 0} posts`,
              userId: ctx.injected.userId
            };
          }
        }
      }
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
// Example 4: With Retry Logic (Plugin-Based)
// ============================================================================

export function pluginBasedRetryExample() {
  const graph = new ManagedCyclicGraph('pluginRetry')
    .use(mcgHttpPlugin)
    
    .node('unreliableEndpoint', {
      label: 'Fetch from Unreliable Endpoint',
      type: 'httpnode',
      meta: {
        http: withRetry(
          httpGet('https://jsonplaceholder.typicode.com/posts/1'),
          3,      // 3 retries
          2000    // 2 second delay
        )
      }
    })
    
    .node('end', { label: 'End', isEndpoint: true })
    
    .edge('unreliableEndpoint', 'end', 'any')
    .start('unreliableEndpoint')
    .build();

  return graph;
}

// ============================================================================
// Example 5: Response Validation (Plugin-Based)
// ============================================================================

export function pluginBasedValidationExample() {
  const graph = new ManagedCyclicGraph('pluginValidation')
    .use(mcgHttpPlugin)
    
    .node('validatedRequest', {
      label: 'Validated Request',
      type: 'httpnode',
      meta: {
        http: {
          url: 'https://jsonplaceholder.typicode.com/posts/1',
          method: 'GET',
          validateResponse: (response: any) => {
            if (!response.ok) {
              return `Request failed with status ${response.status}`;
            }
            
            const body = response.body;
            if (!body || !body.id || !body.title) {
              return 'Invalid response structure';
            }
            
            return true;
          }
        }
      }
    })
    
    .node('end', { label: 'End', isEndpoint: true })
    
    .edge('validatedRequest', 'end', 'any')
    .start('validatedRequest')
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
  
  console.log('\n📊 Status:', snapshot?.status);
  console.log('📍 Path:', (snapshot?.ctx?.data as any)?.__path?.join(' → '));
  
  // Show HTTP responses
  const httpData = (snapshot?.ctx?.data as any)?.http || {};
  const httpNodes = Object.keys(httpData);
  
  if (httpNodes.length > 0) {
    console.log('\n📦 HTTP Responses:');
    httpNodes.forEach(nodeId => {
      const res = httpData[nodeId]?.response;
      if (res) {
        console.log(`\n   ${nodeId}:`);
        console.log(`   Status: ${res.status} ${res.statusText}`);
        if (res.body) {
          const preview = JSON.stringify(res.body).substring(0, 100);
          console.log(`   Body: ${preview}${preview.length >= 100 ? '...' : ''}`);
        }
      }
    });
  }
  
  console.log('\n' + '='.repeat(60));
  
  return snapshot;
}

// Run examples if executed directly
if (require.main === module) {
  (async () => {
    try {
      console.log('\n🔌 Plugin-Based HTTP Usage Examples\n');
      
      // Example 1: Simple GET
      await runExample(
        'Simple GET Request (Plugin-Based)',
        pluginBasedGetExample()
      );
      
      // Example 2: POST Request
      await runExample(
        'POST Request (Plugin-Based)',
        pluginBasedPostExample()
      );
      
      // Example 3: Multi-step workflow
      await runExample(
        'Multi-Step Workflow (Plugin-Based)',
        pluginBasedWorkflowExample(),
        { userId: 1 },
        { apiKey: 'demo-key' }
      );
      
      // Example 4: With retry
      await runExample(
        'With Retry Logic (Plugin-Based)',
        pluginBasedRetryExample()
      );
      
      // Example 5: With validation
      await runExample(
        'Response Validation (Plugin-Based)',
        pluginBasedValidationExample()
      );
      
    } catch (error) {
      console.error('\n❌ Error:', error);
      process.exit(1);
    }
  })();
}

export { runExample };
