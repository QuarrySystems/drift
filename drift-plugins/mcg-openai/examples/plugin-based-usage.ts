/**
 * Plugin-Based Usage Example - MCG OpenAI Plugin
 * 
 * Demonstrates advanced patterns with the plugin system.
 */

import { ManagedCyclicGraph, Manager } from '@quarry-systems/drift-core';
import { 
  mcgOpenAIPlugin, 
  gpt4o, 
  gpt4oMini,
  withJsonSchema,
  withTools,
  tool,
  creative,
  precise,
  createLLMAction
} from '../src';

// Example 1: Multi-Agent Workflow
async function multiAgentWorkflow() {
  console.log('\n=== Multi-Agent Workflow ===\n');

  const graph = new ManagedCyclicGraph('multi-agent')
    .use(mcgOpenAIPlugin)
    
    // Agent 1: Researcher
    .node('researcher', {
      type: 'llmnode',
      label: 'Research Agent',
      meta: {
        llm: gpt4o({
          systemPrompt: `You are a research analyst. Given a topic, provide 3-5 key facts 
            that would be useful for writing an article. Be concise and factual.`,
          userPromptPath: 'data.topic'
        })
      }
    })
    
    // Agent 2: Writer
    .node('writer', {
      type: 'llmnode',
      label: 'Writer Agent',
      meta: {
        llm: creative(gpt4o({
          systemPrompt: `You are a content writer. Based on the research provided, 
            write a short, engaging article (2-3 paragraphs).`,
          userPromptPath: 'data.llm.researcher.response.content'
        }))
      }
    })
    
    // Agent 3: Editor
    .node('editor', {
      type: 'llmnode',
      label: 'Editor Agent',
      meta: {
        llm: precise(gpt4oMini({
          systemPrompt: `You are an editor. Review the article and make minor 
            improvements for clarity and grammar. Return the polished version.`,
          userPromptPath: 'data.llm.writer.response.content'
        }))
      }
    })
    
    .node('complete', { 
      label: 'Complete',
      isEndpoint: true 
    })
    
    .edge('researcher', 'writer', 'any')
    .edge('writer', 'editor', 'any')
    .edge('editor', 'complete', 'any')
    .start('researcher')
    .build();

  const manager = new Manager(graph, { maxSteps: 20 });
  
  const runId = await manager.start({
    initialContext: {
      data: {
        topic: 'The benefits of TypeScript for large-scale applications'
      }
    }
  });

  // Wait for completion
  await new Promise(resolve => setTimeout(resolve, 30000));
  
  const snapshot = await manager.getSnapshot(runId);
  
  console.log('Research:', snapshot?.ctx?.data?.llm?.researcher?.response?.content?.slice(0, 200) + '...');
  console.log('\nFinal Article:', snapshot?.ctx?.data?.llm?.editor?.response?.content);
}

// Example 2: AI-Driven Branching with Convergence
async function aiDrivenBranching() {
  console.log('\n=== AI-Driven Branching ===\n');

  const graph = new ManagedCyclicGraph('ai-branching')
    .use(mcgOpenAIPlugin)
    
    // Guards based on LLM classification
    .guard('isQuestion', ctx => 
      ctx.data.llm?.classify?.response?.parsed?.type === 'question'
    )
    .guard('isComplaint', ctx => 
      ctx.data.llm?.classify?.response?.parsed?.type === 'complaint'
    )
    .guard('isFeedback', ctx => 
      ctx.data.llm?.classify?.response?.parsed?.type === 'feedback'
    )
    
    // Classify the input
    .node('classify', {
      type: 'llmnode',
      label: 'Classify Input',
      meta: {
        llm: withJsonSchema(
          precise(gpt4oMini({
            systemPrompt: 'Classify the customer message into one of: question, complaint, feedback',
            userPromptPath: 'data.customerMessage'
          })),
          'Classification',
          {
            type: 'object',
            properties: {
              type: { 
                type: 'string', 
                enum: ['question', 'complaint', 'feedback'] 
              },
              confidence: { type: 'number' }
            },
            required: ['type', 'confidence']
          }
        )
      }
    })
    
    // Handle question
    .node('answerQuestion', {
      type: 'llmnode',
      label: 'Answer Question',
      meta: {
        llm: gpt4o({
          systemPrompt: 'You are a helpful customer service agent. Answer the question clearly.',
          userPromptPath: 'data.customerMessage'
        })
      }
    })
    
    // Handle complaint
    .node('handleComplaint', {
      type: 'llmnode',
      label: 'Handle Complaint',
      meta: {
        llm: gpt4o({
          systemPrompt: `You are a customer service agent handling a complaint. 
            Be empathetic, apologize, and offer a solution.`,
          userPromptPath: 'data.customerMessage'
        })
      }
    })
    
    // Handle feedback
    .node('acknowledgeFeedback', {
      type: 'llmnode',
      label: 'Acknowledge Feedback',
      meta: {
        llm: gpt4oMini({
          systemPrompt: 'Thank the customer for their feedback and let them know it will be considered.',
          userPromptPath: 'data.customerMessage'
        })
      }
    })
    
    .node('complete', { 
      label: 'Complete',
      isEndpoint: true 
    })
    
    // Branching based on classification
    .branch('classify', { when: 'isQuestion', then: 'answerQuestion', priority: 10 })
    .branch('classify', { when: 'isComplaint', then: 'handleComplaint', priority: 10 })
    .branch('classify', { when: 'isFeedback', then: 'acknowledgeFeedback', priority: 10 })
    
    // All paths lead to complete
    .edge('answerQuestion', 'complete', 'any')
    .edge('handleComplaint', 'complete', 'any')
    .edge('acknowledgeFeedback', 'complete', 'any')
    
    .start('classify')
    .build();

  const manager = new Manager(graph, { maxSteps: 20 });
  
  // Test with a complaint
  const runId = await manager.start({
    initialContext: {
      data: {
        customerMessage: 'I ordered a product 2 weeks ago and it still hasnt arrived. This is unacceptable!'
      }
    }
  });

  await new Promise(resolve => setTimeout(resolve, 15000));
  
  const snapshot = await manager.getSnapshot(runId);
  
  console.log('Classification:', snapshot?.ctx?.data?.llm?.classify?.response?.parsed);
  console.log('\nResponse:', snapshot?.ctx?.data?.llm?.handleComplaint?.response?.content);
}

// Example 3: Action-Based with Mixed Actions
async function actionBasedUsage() {
  console.log('\n=== Action-Based Usage ===\n');

  const graph = new ManagedCyclicGraph('action-based')
    .use(mcgOpenAIPlugin)
    
    .node('process', {
      label: 'Process Data',
      execute: [
        // Pre-processing action
        {
          id: 'preprocess',
          description: 'Prepare data for LLM',
          run: async (ctx: any) => {
            ctx.data.preparedInput = `Analyze this data: ${JSON.stringify(ctx.data.rawData)}`;
            return ctx;
          }
        },
        
        // LLM action
        createLLMAction('analyze', gpt4oMini({
          systemPrompt: 'You are a data analyst. Summarize the key insights.',
          userPromptPath: 'data.preparedInput'
        })),
        
        // Post-processing action
        {
          id: 'postprocess',
          description: 'Format the result',
          run: async (ctx: any) => {
            ctx.data.finalResult = {
              summary: ctx.data.llm?.analyze?.response?.content,
              processedAt: new Date().toISOString()
            };
            return ctx;
          }
        }
      ]
    })
    
    .node('complete', { isEndpoint: true })
    
    .edge('process', 'complete', 'any')
    .start('process')
    .build();

  const manager = new Manager(graph, { maxSteps: 10 });
  
  const runId = await manager.start({
    initialContext: {
      data: {
        rawData: {
          sales: [100, 150, 200, 180, 220],
          region: 'North America',
          quarter: 'Q4 2024'
        }
      }
    }
  });

  await new Promise(resolve => setTimeout(resolve, 10000));
  
  const snapshot = await manager.getSnapshot(runId);
  console.log('Final Result:', snapshot?.ctx?.data?.finalResult);
}

// Run examples
async function main() {
  try {
    // Uncomment the example you want to run
    // await multiAgentWorkflow();
    // await aiDrivenBranching();
    await actionBasedUsage();
  } catch (error) {
    console.error('Error:', error);
  }
}

main();
