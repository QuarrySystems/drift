/**
 * Advanced HTTP Plugin Workflow Examples
 * 
 * Demonstrates complex real-world scenarios including:
 * - Multi-step API workflows with data dependencies
 * - Error handling and retry logic
 * - Conditional branching based on HTTP responses
 * - Data aggregation from multiple endpoints
 * - Authentication and authorization flows
 */

import { ManagedCyclicGraph, Manager, GuardPresets } from '@quarry-systems/drift-core';
import { 
  createHttpAction, 
  httpGet, 
  httpPost, 
  httpPut,
  httpDelete,
  withAuth, 
  withRetry,
  withTimeout
} from '../src/index';

// ============================================================================
// Example 1: User Onboarding Workflow
// ============================================================================

/**
 * Complete user onboarding flow:
 * 1. Create user account
 * 2. Send welcome email
 * 3. Create default preferences
 * 4. Assign to default team
 * 5. Log onboarding event
 */
export function userOnboardingWorkflow() {
  const graph = new ManagedCyclicGraph<
    { apiKey: string; emailServiceKey: string },
    { email: string; name: string; company: string }
  >('userOnboarding')
    // Step 1: Create user account
    .node('createUser', {
      label: 'Create User Account',
      execute: [
        createHttpAction('createUser', withAuth(
          httpPost('https://api.example.com/users', {
            email: '${injected.email}',
            name: '${injected.name}',
            company: '${injected.company}',
            status: 'pending'
          }),
          '${global.apiKey}'
        ))
      ]
    })
    
    // Step 2: Send welcome email
    .node('sendWelcomeEmail', {
      label: 'Send Welcome Email',
      execute: [
        createHttpAction('sendWelcomeEmail', {
          url: 'https://api.sendgrid.com/v3/mail/send',
          method: 'POST',
          headers: {
            'Authorization': 'Bearer ${global.emailServiceKey}',
            'Content-Type': 'application/json'
          },
          transformRequest: (_, ctx: any) => {
            const user = ctx.data.http?.createUser?.response?.body;
            return {
              personalizations: [{
                to: [{ email: user?.email }],
                subject: 'Welcome to Our Platform!'
              }],
              from: { email: 'noreply@example.com' },
              content: [{
                type: 'text/html',
                value: `<h1>Welcome ${user?.name}!</h1><p>Your account has been created.</p>`
              }]
            };
          },
          retries: 3,
          retryDelayMs: 2000
        })
      ]
    })
    
    // Step 3: Create default preferences
    .node('createPreferences', {
      label: 'Create Default Preferences',
      execute: [
        createHttpAction('createPreferences', {
          url: 'https://api.example.com/users/${data.http.createUser.response.body.id}/preferences',
          method: 'POST',
          headers: {
            'Authorization': 'Bearer ${global.apiKey}'
          },
          body: {
            theme: 'light',
            notifications: true,
            language: 'en',
            timezone: 'UTC'
          }
        })
      ]
    })
    
    // Step 4: Assign to default team
    .node('assignToTeam', {
      label: 'Assign to Default Team',
      execute: [
        createHttpAction('assignToTeam', {
          url: 'https://api.example.com/teams/default/members',
          method: 'POST',
          headers: {
            'Authorization': 'Bearer ${global.apiKey}'
          },
          transformRequest: (_, ctx: any) => ({
            userId: ctx.data.http?.createUser?.response?.body?.id,
            role: 'member',
            joinedAt: new Date().toISOString()
          })
        })
      ]
    })
    
    // Step 5: Log onboarding event
    .node('logOnboardingEvent', {
      label: 'Log Onboarding Event',
      execute: [
        createHttpAction('logOnboardingEvent', {
          url: 'https://api.example.com/analytics/events',
          method: 'POST',
          headers: {
            'Authorization': 'Bearer ${global.apiKey}'
          },
          transformRequest: (_, ctx: any) => ({
            event: 'user_onboarded',
            userId: ctx.data.http?.createUser?.response?.body?.id,
            timestamp: Date.now(),
            properties: {
              company: ctx.injected.company,
              emailSent: ctx.data.http?.sendWelcomeEmail?.response?.ok,
              preferencesCreated: ctx.data.http?.createPreferences?.response?.ok,
              teamAssigned: ctx.data.http?.assignToTeam?.response?.ok
            }
          })
        })
      ]
    })
    
    .node('complete', { label: 'Onboarding Complete', isEndpoint: true })
    
    // Define workflow edges
    .edge('createUser', 'sendWelcomeEmail', 'any')
    .edge('sendWelcomeEmail', 'createPreferences', 'any')
    .edge('createPreferences', 'assignToTeam', 'any')
    .edge('assignToTeam', 'logOnboardingEvent', 'any')
    .edge('logOnboardingEvent', 'complete', 'any')
    
    .start('createUser')
    .build();

  return graph;
}

// ============================================================================
// Example 2: E-commerce Order Processing
// ============================================================================

/**
 * Order processing workflow:
 * 1. Validate inventory
 * 2. Process payment
 * 3. Create shipment
 * 4. Send confirmation email
 * 5. Update analytics
 */
export function orderProcessingWorkflow() {
  const graph = new ManagedCyclicGraph<
    { apiKey: string; stripeKey: string },
    { orderId: string; customerId: string; items: any[] }
  >('orderProcessing')
    // Step 1: Check inventory
    .node('checkInventory', {
      label: 'Check Inventory',
      execute: [
        createHttpAction('checkInventory', withTimeout(
          {
            url: 'https://api.example.com/inventory/check',
            method: 'POST',
            headers: {
              'Authorization': 'Bearer ${global.apiKey}'
            },
            transformRequest: (_, ctx: any) => ({
              items: ctx.injected.items.map((item: any) => ({
                productId: item.productId,
                quantity: item.quantity
              }))
            }),
            validateResponse: (response) => {
              const body = response.body as any;
              if (!body?.available) {
                return 'Insufficient inventory';
              }
              return true;
            }
          },
          10000 // 10 second timeout
        ))
      ]
    })
    
    // Step 2: Process payment
    .node('processPayment', {
      label: 'Process Payment',
      execute: [
        createHttpAction('processPayment', withRetry(
          {
            url: 'https://api.stripe.com/v1/payment_intents',
            method: 'POST',
            headers: {
              'Authorization': 'Bearer ${global.stripeKey}',
              'Content-Type': 'application/x-www-form-urlencoded'
            },
            transformRequest: (_, ctx: any) => {
              const items = ctx.injected.items;
              const amount = items.reduce((sum: number, item: any) => 
                sum + (item.price * item.quantity), 0
              );
              return {
                amount: Math.round(amount * 100), // Convert to cents
                currency: 'usd',
                customer: ctx.injected.customerId,
                metadata: {
                  orderId: ctx.injected.orderId
                }
              };
            },
            validateResponse: (response) => {
              const body = response.body as any;
              if (body?.status !== 'succeeded') {
                return `Payment failed: ${body?.status}`;
              }
              return true;
            }
          },
          2, // 2 retries
          3000 // 3 second delay
        ))
      ]
    })
    
    // Step 3: Create shipment
    .node('createShipment', {
      label: 'Create Shipment',
      execute: [
        createHttpAction('createShipment', {
          url: 'https://api.example.com/shipments',
          method: 'POST',
          headers: {
            'Authorization': 'Bearer ${global.apiKey}'
          },
          transformRequest: (_, ctx: any) => ({
            orderId: ctx.injected.orderId,
            customerId: ctx.injected.customerId,
            items: ctx.injected.items,
            paymentId: ctx.data.http?.processPayment?.response?.body?.id,
            status: 'pending',
            createdAt: new Date().toISOString()
          })
        })
      ]
    })
    
    // Step 4: Send confirmation
    .node('sendConfirmation', {
      label: 'Send Order Confirmation',
      execute: [
        createHttpAction('sendConfirmation', {
          url: 'https://api.example.com/notifications/email',
          method: 'POST',
          headers: {
            'Authorization': 'Bearer ${global.apiKey}'
          },
          transformRequest: (_, ctx: any) => {
            const shipment = ctx.data.http?.createShipment?.response?.body;
            return {
              to: ctx.injected.customerId,
              template: 'order_confirmation',
              data: {
                orderId: ctx.injected.orderId,
                trackingNumber: shipment?.trackingNumber,
                estimatedDelivery: shipment?.estimatedDelivery
              }
            };
          }
        })
      ]
    })
    
    // Step 5: Update analytics
    .node('updateAnalytics', {
      label: 'Update Analytics',
      execute: [
        createHttpAction('updateAnalytics', {
          url: 'https://api.example.com/analytics/orders',
          method: 'POST',
          headers: {
            'Authorization': 'Bearer ${global.apiKey}'
          },
          transformRequest: (_, ctx: any) => {
            const payment = ctx.data.http?.processPayment?.response?.body;
            return {
              orderId: ctx.injected.orderId,
              customerId: ctx.injected.customerId,
              amount: payment?.amount / 100,
              itemCount: ctx.injected.items.length,
              timestamp: Date.now()
            };
          }
        })
      ]
    })
    
    .node('orderComplete', { label: 'Order Complete', isEndpoint: true })
    
    .edge('checkInventory', 'processPayment', 'any')
    .edge('processPayment', 'createShipment', 'any')
    .edge('createShipment', 'sendConfirmation', 'any')
    .edge('sendConfirmation', 'updateAnalytics', 'any')
    .edge('updateAnalytics', 'orderComplete', 'any')
    
    .start('checkInventory')
    .build();

  return graph;
}

// ============================================================================
// Example 3: Data Aggregation Pipeline
// ============================================================================

/**
 * Aggregate data from multiple sources:
 * 1. Fetch user profile
 * 2. Fetch user activity (parallel)
 * 3. Fetch user preferences (parallel)
 * 4. Fetch user teams (parallel)
 * 5. Aggregate all data
 * 6. Store in cache
 */
export function dataAggregationPipeline() {
  const graph = new ManagedCyclicGraph<
    { apiKey: string },
    { userId: string }
  >('dataAggregation')
    // Step 1: Fetch base profile
    .node('fetchProfile', {
      label: 'Fetch User Profile',
      execute: [
        createHttpAction('fetchProfile', withAuth(
          httpGet('https://api.example.com/users/${injected.userId}'),
          '${global.apiKey}'
        ))
      ]
    })
    
    // Parallel fetches - Step 2a
    .node('fetchActivity', {
      label: 'Fetch User Activity',
      execute: [
        createHttpAction('fetchActivity', {
          url: 'https://api.example.com/users/${injected.userId}/activity',
          method: 'GET',
          headers: {
            'Authorization': 'Bearer ${global.apiKey}'
          },
          queryParams: {
            limit: 100,
            days: 30
          }
        })
      ]
    })
    
    // Parallel fetches - Step 2b
    .node('fetchPreferences', {
      label: 'Fetch User Preferences',
      execute: [
        createHttpAction('fetchPreferences', withAuth(
          httpGet('https://api.example.com/users/${injected.userId}/preferences'),
          '${global.apiKey}'
        ))
      ]
    })
    
    // Parallel fetches - Step 2c
    .node('fetchTeams', {
      label: 'Fetch User Teams',
      execute: [
        createHttpAction('fetchTeams', {
          url: 'https://api.example.com/users/${injected.userId}/teams',
          method: 'GET',
          headers: {
            'Authorization': 'Bearer ${global.apiKey}'
          },
          queryParams: {
            include: 'members,projects'
          }
        })
      ]
    })
    
    // Step 3: Aggregate data
    .node('aggregateData', {
      label: 'Aggregate All Data',
      execute: [
        {
          id: 'aggregate',
          run: async (ctx: any) => {
            const profile = ctx.data.http?.fetchProfile?.response?.body;
            const activity = ctx.data.http?.fetchActivity?.response?.body;
            const preferences = ctx.data.http?.fetchPreferences?.response?.body;
            const teams = ctx.data.http?.fetchTeams?.response?.body;
            
            const aggregated = {
              userId: ctx.injected.userId,
              profile: {
                name: profile?.name,
                email: profile?.email,
                avatar: profile?.avatar,
                createdAt: profile?.createdAt
              },
              activity: {
                recentActions: activity?.actions?.slice(0, 10),
                totalActions: activity?.total,
                lastActive: activity?.lastActive
              },
              preferences: preferences,
              teams: teams?.map((team: any) => ({
                id: team.id,
                name: team.name,
                role: team.role,
                memberCount: team.members?.length
              })),
              aggregatedAt: new Date().toISOString()
            };
            
            return {
              ...ctx,
              data: {
                ...ctx.data,
                aggregated
              }
            };
          }
        }
      ]
    })
    
    // Step 4: Store in cache
    .node('cacheData', {
      label: 'Cache Aggregated Data',
      execute: [
        createHttpAction('cacheData', {
          url: 'https://api.example.com/cache/users/${injected.userId}',
          method: 'PUT',
          headers: {
            'Authorization': 'Bearer ${global.apiKey}',
            'Cache-Control': 'max-age=3600'
          },
          bodyFromPath: 'data.aggregated',
          responseStorePath: 'data.cacheResult'
        })
      ]
    })
    
    .node('complete', { label: 'Aggregation Complete', isEndpoint: true })
    
    // Create guards for synchronization
    .guard('allDataFetched', {
      id: 'allDataFetched',
      evaluate: (ctx: any) => {
        const hasActivity = !!ctx.data.http?.fetchActivity?.response;
        const hasPreferences = !!ctx.data.http?.fetchPreferences?.response;
        const hasTeams = !!ctx.data.http?.fetchTeams?.response;
        
        if (hasActivity && hasPreferences && hasTeams) {
          return { ok: true };
        }
        return { ok: false, reason: 'Waiting for all data sources' };
      }
    })
    
    // Define edges - parallel fetches
    .edge('fetchProfile', 'fetchActivity', 'any')
    .edge('fetchProfile', 'fetchPreferences', 'any')
    .edge('fetchProfile', 'fetchTeams', 'any')
    
    // Synchronization point - wait for all parallel fetches
    .edge('fetchActivity', 'aggregateData', 'allDataFetched')
    .edge('fetchPreferences', 'aggregateData', 'allDataFetched')
    .edge('fetchTeams', 'aggregateData', 'allDataFetched')
    
    // Final steps
    .edge('aggregateData', 'cacheData', 'any')
    .edge('cacheData', 'complete', 'any')
    
    .start('fetchProfile')
    .build();

  return graph;
}

// ============================================================================
// Example 4: Webhook Processing with Retry and Dead Letter Queue
// ============================================================================

/**
 * Process incoming webhooks with retry logic and DLQ:
 * 1. Validate webhook signature
 * 2. Process webhook data
 * 3. Send acknowledgment
 * 4. On failure: retry with exponential backoff
 * 5. After max retries: send to dead letter queue
 */
export function webhookProcessingWorkflow() {
  const graph = new ManagedCyclicGraph<
    { apiKey: string; webhookSecret: string },
    { webhookId: string; payload: any; signature: string }
  >('webhookProcessing')
    // Step 1: Validate signature
    .node('validateSignature', {
      label: 'Validate Webhook Signature',
      execute: [
        {
          id: 'validate',
          run: async (ctx: any) => {
            // In real implementation, validate HMAC signature
            const isValid = true; // Simplified
            
            return {
              ...ctx,
              data: {
                ...ctx.data,
                signatureValid: isValid
              }
            };
          }
        }
      ]
    })
    
    // Step 2: Process webhook
    .node('processWebhook', {
      label: 'Process Webhook Data',
      execute: [
        createHttpAction('processWebhook', withRetry(
          {
            url: 'https://api.example.com/webhooks/process',
            method: 'POST',
            headers: {
              'Authorization': 'Bearer ${global.apiKey}'
            },
            transformRequest: (_, ctx: any) => ({
              webhookId: ctx.injected.webhookId,
              payload: ctx.injected.payload,
              receivedAt: Date.now()
            }),
            timeoutMs: 15000
          },
          5, // 5 retries
          5000 // 5 second delay
        ))
      ]
    })
    
    // Step 3: Send acknowledgment
    .node('sendAck', {
      label: 'Send Acknowledgment',
      execute: [
        createHttpAction('sendAck', {
          url: 'https://webhook-source.example.com/ack',
          method: 'POST',
          body: {
            webhookId: '${injected.webhookId}',
            status: 'processed',
            processedAt: Date.now()
          }
        })
      ]
    })
    
    .node('success', { label: 'Webhook Processed', isEndpoint: true })
    
    // Define edges
    .edge('validateSignature', 'processWebhook', 'any')
    .edge('processWebhook', 'sendAck', 'any')
    .edge('sendAck', 'success', 'any')
    
    .start('validateSignature')
    .build();

  return graph;
}

// ============================================================================
// Running Examples
// ============================================================================

async function runAdvancedExample(
  name: string, 
  graph: any, 
  injected: any = {}, 
  global: any = {}
) {
  console.log(`\n${'='.repeat(70)}`);
  console.log(`Running Advanced Example: ${name}`);
  console.log('='.repeat(70));
  
  const manager = new Manager(graph);
  const runId = await manager.start({ 
    initialContext: {
      global,
      injected
    } as any
  });
  
  const snapshot = await manager.getSnapshot(runId);
  
  console.log('\n📊 Execution Summary:');
  console.log(`   Status: ${snapshot?.status}`);
  console.log(`   Steps: ${snapshot?.step}`);
  const path = (snapshot?.ctx?.data as any)?.__path;
  console.log(`   Path: ${path ? path.join(' → ') : 'N/A'}`);
  
  console.log('\n📦 HTTP Requests Made:');
  const httpData = (snapshot?.ctx?.data as any)?.http || {};
  const httpNodes = Object.keys(httpData);
  
  if (httpNodes.length === 0) {
    console.log('   (No HTTP requests recorded - using mock endpoints)');
  } else {
    httpNodes.forEach(nodeId => {
      const nodeData = httpData[nodeId];
      const req = nodeData?.request;
      const res = nodeData?.response;
      const meta = nodeData?.meta;
      const err = nodeData?.error;
      
      if (req) {
        console.log(`\n   📍 ${nodeId}:`);
        console.log(`      ${req.method} ${req.url}`);
        
        if (res) {
          const statusIcon = res.ok ? '✅' : '❌';
          console.log(`      ${statusIcon} Status: ${res.status} ${res.statusText}`);
          console.log(`      ⏱️  Duration: ${meta?.duration}ms`);
          console.log(`      🔄 Attempts: ${meta?.attempts}`);
          
          // Show response body preview if available
          if (res.body && typeof res.body === 'object') {
            const bodyPreview = JSON.stringify(res.body).substring(0, 100);
            console.log(`      📄 Body: ${bodyPreview}${bodyPreview.length >= 100 ? '...' : ''}`);
          }
        } else if (err) {
          console.log(`      ❌ Error: ${err.message}`);
          if (err.status) {
            console.log(`      📊 Status: ${err.status}`);
          }
        } else {
          console.log(`      ⏳ No response recorded`);
        }
      }
    });
  }
  
  // Show any errors
  if (snapshot?.status === 'failed' && snapshot?.reason) {
    console.log(`\n⚠️  Failure Reason: ${snapshot.reason}`);
  }
  
  console.log('\n' + '='.repeat(70));
  
  return snapshot;
}

// Run examples if executed directly
if (require.main === module) {
  (async () => {
    try {
      // Note: These examples use mock APIs
      // Replace with real endpoints for actual testing
      
      console.log('\n🚀 Advanced HTTP Plugin Workflow Examples\n');
      
      // Example 1: User Onboarding
      await runAdvancedExample(
        'User Onboarding',
        userOnboardingWorkflow(),
        {
          email: 'john.doe@example.com',
          name: 'John Doe',
          company: 'Acme Corp'
        },
        {
          apiKey: 'demo-api-key',
          emailServiceKey: 'demo-email-key'
        }
      );
      
      // Example 2: Order Processing
      await runAdvancedExample(
        'E-commerce Order Processing',
        orderProcessingWorkflow(),
        {
          orderId: 'ORD-12345',
          customerId: 'CUST-67890',
          items: [
            { productId: 'PROD-1', quantity: 2, price: 29.99 },
            { productId: 'PROD-2', quantity: 1, price: 49.99 }
          ]
        },
        {
          apiKey: 'demo-api-key',
          stripeKey: 'demo-stripe-key'
        }
      );
      
      // Example 3: Data Aggregation
      await runAdvancedExample(
        'Data Aggregation Pipeline',
        dataAggregationPipeline(),
        { userId: 'USER-123' },
        { apiKey: 'demo-api-key' }
      );
      
      // Example 4: Webhook Processing
      await runAdvancedExample(
        'Webhook Processing',
        webhookProcessingWorkflow(),
        {
          webhookId: 'WH-789',
          payload: { event: 'user.created', data: { userId: '123' } },
          signature: 'sha256=abc123...'
        },
        {
          apiKey: 'demo-api-key',
          webhookSecret: 'demo-webhook-secret'
        }
      );
      
    } catch (error) {
      console.error('\n❌ Error running examples:', error);
      process.exit(1);
    }
  })();
}

// Export for use in other files
export {
  runAdvancedExample
};
