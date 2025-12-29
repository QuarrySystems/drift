/**
 * Basic Event Listener Plugin Usage Examples
 * 
 * Demonstrates using the Event Listener plugin with the action-based approach.
 */

import { ManagedCyclicGraph, Manager } from '@quarry-systems/drift-core';
import { 
  createEventAction,
  webhook,
  poll,
  pubsub,
  custom,
  globalEventBus
} from '../src/index';

// ============================================================================
// Example 1: Pub/Sub Event Listening
// ============================================================================

async function pubsubExample() {
  const graph = new ManagedCyclicGraph('pubsub-example')
    .node('start', {
      label: 'Start Process',
      execute: [
        {
          id: 'init',
          run: async (ctx: any) => {
            console.log('📡 Waiting for order-completed event...');
            
            // Simulate publishing an event after 2 seconds
            setTimeout(() => {
              console.log('📤 Publishing order-completed event');
              globalEventBus.publish('order-completed', {
                orderId: '12345',
                total: 99.99,
                items: 3
              });
            }, 2000);
            
            return ctx;
          }
        }
      ]
    })
    
    .node('waitForEvent', {
      label: 'Wait for Order Completed',
      execute: [
        createEventAction('waitForEvent', pubsub('order-completed'))
      ]
    })
    
    .node('processOrder', {
      label: 'Process Order',
      execute: [
        {
          id: 'process',
          run: async (ctx: any) => {
            const eventData = ctx.data.events.waitForEvent.event;
            console.log('✅ Event received:', eventData);
            console.log(`   Order ID: ${eventData.orderId}`);
            console.log(`   Total: $${eventData.total}`);
            return ctx;
          }
        }
      ]
    })
    
    .node('end', { label: 'End', isEndpoint: true })
    
    .edge('start', 'waitForEvent', 'any')
    .edge('waitForEvent', 'processOrder', 'any')
    .edge('processOrder', 'end', 'any')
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
// Example 2: Webhook Listening
// ============================================================================

async function webhookExample() {
  const graph = new ManagedCyclicGraph('webhook-example')
    .node('start', {
      label: 'Start',
      execute: [
        {
          id: 'init',
          run: async (ctx: any) => {
            console.log('🌐 Waiting for webhook at /payment-complete...');
            
            // Simulate webhook call after 1.5 seconds
            setTimeout(() => {
              console.log('📥 Webhook received');
              globalEventBus.publish('webhook:/payment-complete', {
                method: 'POST',
                headers: { 'X-Webhook-Secret': 'my-secret' },
                body: {
                  paymentId: 'pay_123',
                  status: 'succeeded',
                  amount: 5000
                }
              });
            }, 1500);
            
            return ctx;
          }
        }
      ]
    })
    
    .node('waitForWebhook', {
      label: 'Wait for Payment Webhook',
      execute: [
        createEventAction('waitForWebhook', webhook('/payment-complete', {
          secret: 'my-secret',
          secretHeader: 'X-Webhook-Secret'
        }))
      ]
    })
    
    .node('confirmPayment', {
      label: 'Confirm Payment',
      execute: [
        {
          id: 'confirm',
          run: async (ctx: any) => {
            const payment = ctx.data.events.waitForWebhook.event;
            console.log('💳 Payment confirmed:', payment);
            return ctx;
          }
        }
      ]
    })
    
    .node('end', { label: 'End', isEndpoint: true })
    
    .edge('start', 'waitForWebhook', 'any')
    .edge('waitForWebhook', 'confirmPayment', 'any')
    .edge('confirmPayment', 'end', 'any')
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
// Example 3: Custom Event Listener
// ============================================================================

async function customListenerExample() {
  const graph = new ManagedCyclicGraph('custom-listener')
    .node('start', {
      label: 'Start',
      execute: [
        {
          id: 'init',
          run: async (ctx: any) => {
            console.log('🔧 Using custom event listener...');
            return ctx;
          }
        }
      ]
    })
    
    .node('waitForCustomEvent', {
      label: 'Wait for Custom Event',
      execute: [
        createEventAction('waitForCustomEvent', custom(async (ctx: any) => {
          console.log('⏳ Custom listener waiting...');
          
          // Simulate custom event source
          return new Promise((resolve) => {
            setTimeout(() => {
              console.log('📨 Custom event triggered');
              resolve({
                type: 'custom-event',
                data: 'Custom event data',
                timestamp: Date.now()
              });
            }, 1000);
          });
        }))
      ]
    })
    
    .node('processEvent', {
      label: 'Process Event',
      execute: [
        {
          id: 'process',
          run: async (ctx: any) => {
            const event = ctx.data.events.waitForCustomEvent.event;
            console.log('✅ Custom event processed:', event);
            return ctx;
          }
        }
      ]
    })
    
    .node('end', { label: 'End', isEndpoint: true })
    
    .edge('start', 'waitForCustomEvent', 'any')
    .edge('waitForCustomEvent', 'processEvent', 'any')
    .edge('processEvent', 'end', 'any')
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
// Example 4: Event with Timeout
// ============================================================================

async function timeoutExample() {
  const graph = new ManagedCyclicGraph('timeout-example')
    .guard('timedOut', (ctx: any) => ctx.data.events?.waitForEvent?.timedOut === true)
    
    .node('start', {
      label: 'Start',
      execute: [
        {
          id: 'init',
          run: async (ctx: any) => {
            console.log('⏱️  Waiting for event with 2 second timeout...');
            console.log('   (Event will NOT be published - timeout expected)');
            return ctx;
          }
        }
      ]
    })
    
    .node('waitForEvent', {
      label: 'Wait for Event',
      execute: [
        createEventAction('waitForEvent', {
          ...pubsub('never-published'),
          timeoutMs: 2000,
          onTimeout: () => {
            console.log('⏰ Timeout occurred!');
          }
        })
      ]
    })
    
    .node('eventReceived', {
      label: 'Event Received',
      execute: [
        {
          id: 'received',
          run: async (ctx: any) => {
            console.log('✅ Event was received');
            return ctx;
          }
        }
      ]
    })
    
    .node('handleTimeout', {
      label: 'Handle Timeout',
      execute: [
        {
          id: 'handle',
          run: async (ctx: any) => {
            console.log('🔄 Handling timeout - implementing fallback logic');
            return ctx;
          }
        }
      ]
    })
    
    .node('end', { label: 'End', isEndpoint: true })
    
    .edge('start', 'waitForEvent', 'any')
    .edge('waitForEvent', 'eventReceived', '!timedOut')
    .edge('waitForEvent', 'handleTimeout', 'timedOut')
    .edge('eventReceived', 'end', 'any')
    .edge('handleTimeout', 'end', 'any')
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
// Example 5: Event Filtering and Transformation
// ============================================================================

async function filterTransformExample() {
  const graph = new ManagedCyclicGraph('filter-transform')
    .node('start', {
      label: 'Start',
      execute: [
        {
          id: 'init',
          run: async (ctx: any) => {
            console.log('🔍 Waiting for filtered event...');
            
            // Publish multiple events, only one will pass filter
            setTimeout(() => {
              console.log('📤 Publishing invalid event (will be filtered)');
              globalEventBus.publish('data-update', {
                type: 'user-update',
                userId: 123
              });
            }, 500);
            
            setTimeout(() => {
              console.log('📤 Publishing valid event (will be accepted)');
              globalEventBus.publish('data-update', {
                type: 'order-update',
                orderId: 456,
                status: 'shipped',
                trackingNumber: 'TRACK123'
              });
            }, 1000);
            
            return ctx;
          }
        }
      ]
    })
    
    .node('waitForEvent', {
      label: 'Wait for Order Update',
      execute: [
        createEventAction('waitForEvent', {
          ...pubsub('data-update'),
          filter: (event: any) => {
            console.log(`   Filtering event type: ${event.type}`);
            return event.type === 'order-update';
          },
          transform: (event: any) => {
            console.log('   Transforming event data');
            return {
              orderId: event.orderId,
              status: event.status,
              tracking: event.trackingNumber,
              processedAt: new Date().toISOString()
            };
          },
          onEvent: (event: any) => {
            console.log('✅ Event accepted and transformed');
          }
        })
      ]
    })
    
    .node('processUpdate', {
      label: 'Process Update',
      execute: [
        {
          id: 'process',
          run: async (ctx: any) => {
            const transformed = ctx.data.events.waitForEvent.event;
            console.log('📦 Processed order update:', transformed);
            return ctx;
          }
        }
      ]
    })
    
    .node('end', { label: 'End', isEndpoint: true })
    
    .edge('start', 'waitForEvent', 'any')
    .edge('waitForEvent', 'processUpdate', 'any')
    .edge('processUpdate', 'end', 'any')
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
  console.log('\n📡 Event Listener Plugin Examples\n');
  
  console.log('============================================================');
  console.log('Example 1: Pub/Sub Event Listening');
  console.log('============================================================\n');
  await pubsubExample();
  
  console.log('============================================================');
  console.log('Example 2: Webhook Listening');
  console.log('============================================================\n');
  await webhookExample();
  
  console.log('============================================================');
  console.log('Example 3: Custom Event Listener');
  console.log('============================================================\n');
  await customListenerExample();
  
  console.log('============================================================');
  console.log('Example 4: Event with Timeout');
  console.log('============================================================\n');
  await timeoutExample();
  
  console.log('============================================================');
  console.log('Example 5: Event Filtering and Transformation');
  console.log('============================================================\n');
  await filterTransformExample();
  
  console.log('✅ All examples completed!\n');
}

// Run if executed directly
if (require.main === module) {
  runAllExamples().catch(console.error);
}
