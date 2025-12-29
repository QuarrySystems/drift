import 'dotenv/config';
import { ManagedCyclicGraph, Manager, propose } from '@quarry-systems/managed-cyclic-graph';

async function main() {
  console.log('Testing simple workflow...\n');

  const testGraph = new ManagedCyclicGraph('test-graph')
    .node('step1', {
      execute: [
        {
          id: 'test-action-1',
          run: async (ctx) => {
            console.log('Step 1 executing...');
            return propose(ctx, {
              op: 'set',
              path: 'data.value1',
              value: 'hello',
              ts: Date.now(),
              by: 'step1'
            });
          }
        }
      ]
    })
    .node('step2', {
      execute: [
        {
          id: 'test-action-2',
          run: async (ctx) => {
            console.log('Step 2 executing...');
            console.log('Value from step1:', ctx.data.value1);
            return propose(ctx, {
              op: 'set',
              path: 'data.value2',
              value: 'world',
              ts: Date.now(),
              by: 'step2'
            });
          }
        }
      ]
    })
    .edge('step1', 'step2')
    .start('step1')
    .build();

  const manager = new Manager(testGraph);
  
  try {
    console.log('Starting workflow...');
    const runId = await manager.start({
      initialContext: { data: { input: 'test' } }
    });
    
    console.log('Workflow completed!');
    const snapshot = await manager.getSnapshot(runId);
    console.log('Final data:', JSON.stringify(snapshot?.ctx?.data, null, 2));
  } catch (error) {
    console.error('Error:', error);
  }
}

main();
