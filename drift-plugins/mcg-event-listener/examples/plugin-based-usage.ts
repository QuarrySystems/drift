/**
 * Plugin-Based Event Listener Usage Examples
 * 
 * Demonstrates using the Event Listener plugin with the plugin-based approach.
 */

import { ManagedCyclicGraph, Manager } from '@quarry-systems/drift-core';
import { 
  mcgEventListenerPlugin,
  webhook,
  poll,
  pubsub,
  custom,
  globalEventBus
} from '../src/index';

// ============================================================================
// Example 1: Payment Processing Workflow
// ============================================================================

async function paymentWorkflowExample() {
  const graph = new ManagedCyclicGraph('payment-workflow')
    .use(mcgEventListenerPlugin as any)
    
    .node('createOrder', {
      label: 'Create Order',
      execute: [
        {
          id: 'create',
          run: async (ctx: any) => {
            console.log('🛒 Creating order...');
            ctx.data.orderId = 'ORD-12345';
            ctx.data.amount = 99.99;
            
            // Simulate payment webhook after 2 seconds
            setTimeout(() => {
              console.log('💳 Payment webhook received');
              globalEventBus.publish('webhook:/stripe-payment', {
                method: 'POST',
                body: {
                  orderId: 'ORD-12345',
                  status: 'succeeded',
                  amount: 9999
                }
              });
            }, 2000);
            
            return ctx;
          }
        }
      ]
    })
    
    .node('waitForPayment', {
      label: 'Wait for Payment Confirmation',
      type: 'eventnode',
      meta: {
        event: {
          ...webhook('/stripe-payment'),
          timeoutMs: 300000,  // 5 minute timeout
          filter: (event: any) => event.status === 'succeeded',
          onEvent: (event: any) => {
            console.log('✅ Payment confirmed');
          },
          onTimeout: () => {
            console.log('⏰ Payment timeout - canceling order');
          }
        }
      }
    })
    
    .node('fulfillOrder', {
      label: 'Fulfill Order',
      execute: [
        {
          id: 'fulfill',
          run: async (ctx: any) => {
            console.log('📦 Fulfilling order...');
            return ctx;
          }
        }
      ]
    })
    
    .node('end', { label: 'End', isEndpoint: true })
    
    .edge('createOrder', 'waitForPayment', 'any')
    .edge('waitForPayment', 'fulfillOrder', 'any')
    .edge('fulfillOrder', 'end', 'any')
    .start('createOrder')
    .build();

  const manager = new Manager(graph);
  await manager.start({
    initialContext: {
      global: {},
      injected: {}
    }
  });
  
  console.log('✅ Payment workflow completed\n');
}

// ============================================================================
// Example 2: Inventory Management
// ============================================================================

async function inventoryManagementExample() {
  const graph = new ManagedCyclicGraph('inventory-management')
    .use(mcgEventListenerPlugin as any)
    
    .node('checkInventory', {
      label: 'Check Inventory',
      execute: [
        {
          id: 'check',
          run: async (ctx: any) => {
            console.log('📊 Checking inventory levels...');
            ctx.data.productId = 'PROD-456';
            ctx.data.requiredQuantity = 10;
            
            // Simulate inventory update after 1.5 seconds
            setTimeout(() => {
              console.log('📥 Inventory update received');
              globalEventBus.publish('inventory-restocked', {
                productId: 'PROD-456',
                quantity: 50,
                warehouse: 'WH-001'
              });
            }, 1500);
            
            return ctx;
          }
        }
      ]
    })
    
    .node('waitForRestock', {
      label: 'Wait for Restock Event',
      type: 'eventnode',
      meta: {
        event: {
          ...pubsub('inventory-restocked'),
          filter: (event: any) => event.productId === 'PROD-456' && event.quantity >= 10,
          transform: (event: any) => ({
            productId: event.productId,
            availableQuantity: event.quantity,
            source: event.warehouse
          })
        }
      }
    })
    
    .node('processOrder', {
      label: 'Process Order',
      execute: [
        {
          id: 'process',
          run: async (ctx: any) => {
            const inventory = ctx.data.events.waitForRestock.event;
            console.log('✅ Inventory available:', inventory);
            console.log('🎯 Processing order...');
            return ctx;
          }
        }
      ]
    })
    
    .node('end', { label: 'End', isEndpoint: true })
    
    .edge('checkInventory', 'waitForRestock', 'any')
    .edge('waitForRestock', 'processOrder', 'any')
    .edge('processOrder', 'end', 'any')
    .start('checkInventory')
    .build();

  const manager = new Manager(graph);
  await manager.start({
    initialContext: {
      global: {},
      injected: {}
    }
  });
  
  console.log('\n');
}

// ============================================================================
// Example 3: Approval Workflow
// ============================================================================

async function approvalWorkflowExample() {
  const graph = new ManagedCyclicGraph('approval-workflow')
    .use(mcgEventListenerPlugin as any)
    .guard('approved', (ctx: any) => ctx.data.events?.waitForApproval?.event?.decision === 'approved')
    
    .node('submitRequest', {
      label: 'Submit Request',
      execute: [
        {
          id: 'submit',
          run: async (ctx: any) => {
            console.log('📝 Submitting approval request...');
            ctx.data.requestId = 'REQ-789';
            
            // Simulate approval after 2 seconds
            setTimeout(() => {
              console.log('👤 Manager reviewed request');
              globalEventBus.publish('approval-decision', {
                requestId: 'REQ-789',
                decision: 'approved',
                approver: 'manager@company.com',
                comments: 'Looks good!'
              });
            }, 2000);
            
            return ctx;
          }
        }
      ]
    })
    
    .node('waitForApproval', {
      label: 'Wait for Manager Approval',
      type: 'eventnode',
      meta: {
        event: {
          ...pubsub('approval-decision'),
          timeoutMs: 86400000,  // 24 hour timeout
          filter: (event: any) => event.requestId === 'REQ-789',
          onEvent: (event: any, ctx: any) => {
            console.log(`📨 Decision: ${event.decision}`);
          }
        }
      }
    })
    
    .node('executeApproved', {
      label: 'Execute Approved Action',
      execute: [
        {
          id: 'execute',
          run: async (ctx: any) => {
            console.log('✅ Request approved - executing action');
            return ctx;
          }
        }
      ]
    })
    
    .node('handleRejection', {
      label: 'Handle Rejection',
      execute: [
        {
          id: 'handle',
          run: async (ctx: any) => {
            console.log('❌ Request rejected');
            return ctx;
          }
        }
      ]
    })
    
    .node('end', { label: 'End', isEndpoint: true })
    
    .edge('submitRequest', 'waitForApproval', 'any')
    .edge('waitForApproval', 'executeApproved', 'approved')
    .edge('waitForApproval', 'handleRejection', '!approved')
    .edge('executeApproved', 'end', 'any')
    .edge('handleRejection', 'end', 'any')
    .start('submitRequest')
    .build();

  const manager = new Manager(graph);
  await manager.start({
    initialContext: {
      global: {},
      injected: {}
    }
  });
  
  console.log('\n');
}

// ============================================================================
// Example 4: Multi-Event Coordination
// ============================================================================

async function multiEventExample() {
  const graph = new ManagedCyclicGraph('multi-event')
    .use(mcgEventListenerPlugin as any)
    
    .node('initiate', {
      label: 'Initiate Process',
      execute: [
        {
          id: 'init',
          run: async (ctx: any) => {
            console.log('🚀 Initiating multi-event process...');
            
            // Simulate events
            setTimeout(() => {
              console.log('📦 Inventory event published');
              globalEventBus.publish('inventory-check', { available: true });
            }, 1000);
            
            setTimeout(() => {
              console.log('💳 Payment event published');
              globalEventBus.publish('payment-check', { verified: true });
            }, 1500);
            
            return ctx;
          }
        }
      ]
    })
    
    .node('waitForInventory', {
      label: 'Wait for Inventory',
      type: 'eventnode',
      meta: {
        event: pubsub('inventory-check')
      }
    })
    
    .node('waitForPayment', {
      label: 'Wait for Payment',
      type: 'eventnode',
      meta: {
        event: pubsub('payment-check')
      }
    })
    
    .node('processOrder', {
      label: 'Process Order',
      execute: [
        {
          id: 'process',
          run: async (ctx: any) => {
            console.log('✅ Both events received - processing order');
            return ctx;
          }
        }
      ]
    })
    
    .node('end', { label: 'End', isEndpoint: true })
    
    .edge('initiate', 'waitForInventory', 'any')
    .edge('waitForInventory', 'waitForPayment', 'any')
    .edge('waitForPayment', 'processOrder', 'any')
    .edge('processOrder', 'end', 'any')
    .start('initiate')
    .build();

  const manager = new Manager(graph);
  await manager.start({
    initialContext: {
      global: {},
      injected: {}
    }
  });
  
  console.log('\n');
}

// ============================================================================
// Example 5: Custom Event Source Integration
// ============================================================================

async function customEventSourceExample() {
  const graph = new ManagedCyclicGraph('custom-event-source')
    .use(mcgEventListenerPlugin as any)
    
    .node('start', {
      label: 'Start',
      execute: [
        {
          id: 'init',
          run: async (ctx: any) => {
            console.log('🔧 Starting custom event source workflow...');
            return ctx;
          }
        }
      ]
    })
    
    .node('waitForCustomEvent', {
      label: 'Wait for Custom Event',
      type: 'eventnode',
      meta: {
        event: custom(async (ctx: any) => {
          console.log('⏳ Custom event source listening...');
          
          // Simulate connecting to external system
          return new Promise((resolve) => {
            setTimeout(() => {
              console.log('📨 External system event received');
              resolve({
                source: 'external-api',
                eventType: 'data-sync-complete',
                recordsProcessed: 1250,
                timestamp: new Date().toISOString()
              });
            }, 1800);
          });
        })
      }
    })
    
    .node('processData', {
      label: 'Process Data',
      execute: [
        {
          id: 'process',
          run: async (ctx: any) => {
            const event = ctx.data.events.waitForCustomEvent.event;
            console.log('✅ Processing external data:', event);
            console.log(`   Records: ${event.recordsProcessed}`);
            return ctx;
          }
        }
      ]
    })
    
    .node('end', { label: 'End', isEndpoint: true })
    
    .edge('start', 'waitForCustomEvent', 'any')
    .edge('waitForCustomEvent', 'processData', 'any')
    .edge('processData', 'end', 'any')
    .start('start')
    .build();

  const manager = new Manager(graph);
  await manager.start({
    initialContext: {
      global: {},
      injected: {}
    }
  });
  
  console.log('\n');
}

// ============================================================================
// Run All Examples
// ============================================================================

async function runAllExamples() {
  console.log('\n🔌 Plugin-Based Event Listener Examples\n');
  
  console.log('============================================================');
  console.log('Example 1: Payment Processing Workflow');
  console.log('============================================================\n');
  await paymentWorkflowExample();
  
  console.log('============================================================');
  console.log('Example 2: Inventory Management');
  console.log('============================================================\n');
  await inventoryManagementExample();
  
  console.log('============================================================');
  console.log('Example 3: Approval Workflow');
  console.log('============================================================\n');
  await approvalWorkflowExample();
  
  console.log('============================================================');
  console.log('Example 4: Multi-Event Coordination');
  console.log('============================================================\n');
  await multiEventExample();
  
  console.log('============================================================');
  console.log('Example 5: Custom Event Source Integration');
  console.log('============================================================\n');
  await customEventSourceExample();
  
  console.log('✅ All plugin-based examples completed!\n');
}

// Run if executed directly
if (require.main === module) {
  runAllExamples().catch(console.error);
}
