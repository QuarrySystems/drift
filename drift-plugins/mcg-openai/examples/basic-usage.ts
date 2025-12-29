/**
 * Basic Usage Example - MCG OpenAI Plugin
 * 
 * Demonstrates simple LLM integration with MCG.
 */

import { ManagedCyclicGraph, Manager } from '@quarry-systems/drift-core';
import { 
  mcgOpenAIPlugin, 
  gpt4o, 
  gpt4oMini,
  withJsonSchema,
  precise
} from '../src';

// Example 1: Simple Chat Completion
async function simpleChat() {
  console.log('\n=== Simple Chat Example ===\n');

  const graph = new ManagedCyclicGraph('simple-chat')
    .use(mcgOpenAIPlugin)
    
    .node('greet', {
      type: 'llmnode',
      meta: {
        llm: gpt4oMini({
          systemPrompt: 'You are a friendly assistant. Keep responses brief.',
          userPrompt: 'Hello! What can you help me with today?'
        })
      }
    })
    
    .node('complete', { 
      label: 'Complete',
      isEndpoint: true 
    })
    
    .edge('greet', 'complete', 'any')
    .start('greet')
    .build();

  const manager = new Manager(graph, { maxSteps: 10 });
  
  const runId = await manager.start({
    initialContext: {
      data: {}
    }
  });

  // Wait for completion
  await new Promise(resolve => setTimeout(resolve, 5000));
  
  const snapshot = await manager.getSnapshot(runId);
  console.log('Response:', snapshot?.ctx?.data?.llm?.greet?.response?.content);
  console.log('Tokens used:', snapshot?.ctx?.data?.llm?.greet?.meta?.usage?.totalTokens);
}

// Example 2: Structured Output with JSON Schema
async function structuredOutput() {
  console.log('\n=== Structured Output Example ===\n');

  const graph = new ManagedCyclicGraph('structured-output')
    .use(mcgOpenAIPlugin)
    
    .node('extract', {
      type: 'llmnode',
      meta: {
        llm: withJsonSchema(
          precise(gpt4oMini({
            systemPrompt: 'Extract contact information from the text.',
            userPrompt: 'My name is John Smith, I work at Acme Corp, and you can reach me at john@acme.com or 555-1234.'
          })),
          'ContactInfo',
          {
            type: 'object',
            properties: {
              name: { type: 'string', description: 'Full name' },
              company: { type: 'string', description: 'Company name' },
              email: { type: 'string', description: 'Email address' },
              phone: { type: 'string', description: 'Phone number' }
            },
            required: ['name', 'email']
          }
        )
      }
    })
    
    .node('complete', { isEndpoint: true })
    
    .edge('extract', 'complete', 'any')
    .start('extract')
    .build();

  const manager = new Manager(graph, { maxSteps: 10 });
  
  const runId = await manager.start({
    initialContext: { data: {} }
  });

  await new Promise(resolve => setTimeout(resolve, 5000));
  
  const snapshot = await manager.getSnapshot(runId);
  console.log('Extracted:', snapshot?.ctx?.data?.llm?.extract?.response?.parsed);
}

// Example 3: Dynamic Prompt from Context
async function dynamicPrompt() {
  console.log('\n=== Dynamic Prompt Example ===\n');

  const graph = new ManagedCyclicGraph('dynamic-prompt')
    .use(mcgOpenAIPlugin)
    
    .node('analyze', {
      type: 'llmnode',
      meta: {
        llm: gpt4oMini({
          systemPrompt: 'You are a sentiment analyzer. Respond with: positive, negative, or neutral.',
          userPromptPath: 'data.textToAnalyze'  // Pull from context
        })
      }
    })
    
    .node('complete', { isEndpoint: true })
    
    .edge('analyze', 'complete', 'any')
    .start('analyze')
    .build();

  const manager = new Manager(graph, { maxSteps: 10 });
  
  const runId = await manager.start({
    initialContext: {
      data: {
        textToAnalyze: 'I absolutely love this product! Best purchase ever!'
      }
    }
  });

  await new Promise(resolve => setTimeout(resolve, 5000));
  
  const snapshot = await manager.getSnapshot(runId);
  console.log('Sentiment:', snapshot?.ctx?.data?.llm?.analyze?.response?.content);
}

// Run examples
async function main() {
  try {
    await simpleChat();
    await structuredOutput();
    await dynamicPrompt();
  } catch (error) {
    console.error('Error:', error);
  }
}

main();
