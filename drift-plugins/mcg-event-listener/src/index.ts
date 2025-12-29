/**
 * MCG Event Listener Plugin
 * 
 * Provides event listening capabilities for Managed Cyclic Graph nodes.
 * Supports webhooks, pub/sub, polling, and custom event sources.
 */

import { Plugin, NodeHandler } from '@quarry-systems/drift-core';

// ============================================================================
// Types
// ============================================================================

type AnyCtx = any;

export type EventSourceType = 'webhook' | 'poll' | 'pubsub' | 'custom';

export interface EventListenerConfig {
  /** Type of event source */
  source: EventSourceType;
  
  /** Configuration specific to the event source type */
  sourceConfig: WebhookConfig | PollConfig | PubSubConfig | CustomConfig;
  
  /** Timeout in milliseconds (0 = no timeout) */
  timeoutMs?: number;
  
  /** Filter function to validate events */
  filter?: (event: any) => boolean;
  
  /** Transform function to process event payload */
  transform?: (event: any, ctx: AnyCtx) => any;
  
  /** Custom path to store event data (default: data.events.{nodeId}) */
  storePath?: string;
  
  /** Callback when event is received */
  onEvent?: (event: any, ctx: AnyCtx) => void | Promise<void>;
  
  /** Callback on timeout */
  onTimeout?: (ctx: AnyCtx) => void | Promise<void>;
}

export interface WebhookConfig {
  /** Webhook endpoint path */
  path: string;
  
  /** HTTP method to listen for */
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  
  /** Port to listen on (optional, uses existing server if available) */
  port?: number;
  
  /** Secret for webhook validation */
  secret?: string;
  
  /** Header name for secret validation */
  secretHeader?: string;
}

export interface PollConfig {
  /** URL to poll */
  url: string;
  
  /** Polling interval in milliseconds */
  intervalMs: number;
  
  /** Maximum number of poll attempts (0 = infinite) */
  maxAttempts?: number;
  
  /** HTTP method */
  method?: 'GET' | 'POST';
  
  /** Request headers */
  headers?: Record<string, string>;
  
  /** Condition to check if event is ready */
  condition: (response: any) => boolean;
}

export interface PubSubConfig {
  /** Topic/channel to subscribe to */
  topic: string;
  
  /** Pub/Sub provider ('memory' | 'redis' | 'custom') */
  provider?: 'memory' | 'redis' | 'custom';
  
  /** Custom subscriber function */
  subscribe?: (topic: string, callback: (event: any) => void) => () => void;
}

export interface CustomConfig {
  /** Custom event listener function */
  listen: (ctx: AnyCtx) => Promise<any>;
}

export interface EventNode {
  id: string;
  meta: {
    event: EventListenerConfig;
  };
}

export interface EventMetadata {
  source: EventSourceType;
  receivedAt: number;
  event: any;
  timedOut: boolean;
  attempts?: number;
}

// ============================================================================
// In-Memory Event Bus (Simple Implementation)
// ============================================================================

class SimpleEventBus {
  private subscribers = new Map<string, Set<(event: any) => void>>();
  
  subscribe(topic: string, callback: (event: any) => void): () => void {
    if (!this.subscribers.has(topic)) {
      this.subscribers.set(topic, new Set());
    }
    
    this.subscribers.get(topic)!.add(callback);
    
    // Return unsubscribe function
    return () => {
      this.subscribers.get(topic)?.delete(callback);
    };
  }
  
  publish(topic: string, event: any): void {
    const callbacks = this.subscribers.get(topic);
    if (callbacks) {
      callbacks.forEach(cb => cb(event));
    }
  }
}

const globalEventBus = new SimpleEventBus();

// ============================================================================
// Event Source Implementations
// ============================================================================

/**
 * Listen for webhook events
 */
async function listenWebhook(config: WebhookConfig, timeoutMs: number): Promise<any> {
  return new Promise((resolve, reject) => {
    const topic = `webhook:${config.path}`;
    let timeoutId: NodeJS.Timeout | null = null;
    
    const unsubscribe = globalEventBus.subscribe(topic, (event) => {
      // Validate secret if provided
      if (config.secret && config.secretHeader) {
        const providedSecret = event.headers?.[config.secretHeader];
        if (providedSecret !== config.secret) {
          return; // Invalid secret, ignore event
        }
      }
      
      // Validate method if specified
      if (config.method && event.method !== config.method) {
        return; // Wrong method, ignore event
      }
      
      if (timeoutId) clearTimeout(timeoutId);
      unsubscribe();
      resolve(event.body || event);
    });
    
    if (timeoutMs > 0) {
      timeoutId = setTimeout(() => {
        unsubscribe();
        reject(new Error(`Webhook timeout after ${timeoutMs}ms`));
      }, timeoutMs);
    }
  });
}

/**
 * Poll an endpoint until condition is met
 */
async function listenPoll(config: PollConfig, timeoutMs: number): Promise<any> {
  const startTime = Date.now();
  const maxAttempts = config.maxAttempts || 0;
  let attempts = 0;
  
  while (true) {
    attempts++;
    
    try {
      // Make HTTP request
      const response = await fetch(config.url, {
        method: config.method || 'GET',
        headers: config.headers
      });
      
      const data = await response.json();
      
      // Check condition
      if (config.condition(data)) {
        return data;
      }
    } catch (error) {
      // Continue polling on error
    }
    
    // Check timeout
    if (timeoutMs > 0 && Date.now() - startTime >= timeoutMs) {
      throw new Error(`Poll timeout after ${timeoutMs}ms`);
    }
    
    // Check max attempts
    if (maxAttempts > 0 && attempts >= maxAttempts) {
      throw new Error(`Max poll attempts (${maxAttempts}) reached`);
    }
    
    // Wait before next poll
    await new Promise(resolve => setTimeout(resolve, config.intervalMs));
  }
}

/**
 * Listen to pub/sub topic
 */
async function listenPubSub(config: PubSubConfig, timeoutMs: number): Promise<any> {
  return new Promise((resolve, reject) => {
    let timeoutId: NodeJS.Timeout | null = null;
    let unsubscribe: (() => void) | null = null;
    
    const handleEvent = (event: any) => {
      if (timeoutId) clearTimeout(timeoutId);
      if (unsubscribe) unsubscribe();
      resolve(event);
    };
    
    // Use custom subscriber or default to memory bus
    if (config.subscribe) {
      unsubscribe = config.subscribe(config.topic, handleEvent);
    } else {
      unsubscribe = globalEventBus.subscribe(config.topic, handleEvent);
    }
    
    if (timeoutMs > 0) {
      timeoutId = setTimeout(() => {
        if (unsubscribe) unsubscribe();
        reject(new Error(`PubSub timeout after ${timeoutMs}ms`));
      }, timeoutMs);
    }
  });
}

/**
 * Execute custom event listener
 */
async function listenCustom(config: CustomConfig, ctx: AnyCtx, timeoutMs: number): Promise<any> {
  if (timeoutMs > 0) {
    return Promise.race([
      config.listen(ctx),
      new Promise((_, reject) => 
        setTimeout(() => reject(new Error(`Custom listener timeout after ${timeoutMs}ms`)), timeoutMs)
      )
    ]);
  }
  
  return config.listen(ctx);
}

// ============================================================================
// Plugin Handler
// ============================================================================

const eventnode: NodeHandler<AnyCtx, EventNode> = async ({ ctx, node }: { ctx: AnyCtx; node: EventNode }) => {
  const config = node.meta?.event;
  
  if (!config) {
    throw new Error(`Event listener node "${node.id}" missing event configuration in meta.event`);
  }
  
  const timeoutMs = config.timeoutMs ?? 0;
  const receivedAt = Date.now();
  let event: any;
  let timedOut = false;
  let attempts: number | undefined;
  
  try {
    // Listen based on source type
    switch (config.source) {
      case 'webhook':
        event = await listenWebhook(config.sourceConfig as WebhookConfig, timeoutMs);
        break;
        
      case 'poll':
        const pollConfig = config.sourceConfig as PollConfig;
        event = await listenPoll(pollConfig, timeoutMs);
        attempts = pollConfig.maxAttempts;
        break;
        
      case 'pubsub':
        event = await listenPubSub(config.sourceConfig as PubSubConfig, timeoutMs);
        break;
        
      case 'custom':
        event = await listenCustom(config.sourceConfig as CustomConfig, ctx, timeoutMs);
        break;
        
      default:
        throw new Error(`Unknown event source type: ${config.source}`);
    }
    
    // Apply filter if provided
    if (config.filter && !config.filter(event)) {
      throw new Error('Event filtered out');
    }
    
    // Apply transformation if provided
    if (config.transform) {
      event = config.transform(event, ctx);
    }
    
    // Call onEvent callback
    if (config.onEvent) {
      await config.onEvent(event, ctx);
    }
    
  } catch (error: any) {
    if (error.message?.includes('timeout')) {
      timedOut = true;
      event = null;
      
      // Call onTimeout callback
      if (config.onTimeout) {
        await config.onTimeout(ctx);
      }
    } else {
      throw error;
    }
  }
  
  // Store metadata in context
  const metadata: EventMetadata = {
    source: config.source,
    receivedAt,
    event,
    timedOut,
    attempts
  };
  
  const storePath = config.storePath || `data.events.${node.id}`;
  const pathParts = storePath.split('.');
  
  let target: any = ctx;
  for (let i = 0; i < pathParts.length - 1; i++) {
    const part = pathParts[i];
    if (!target[part]) {
      target[part] = {};
    }
    target = target[part];
  }
  
  const finalKey = pathParts[pathParts.length - 1];
  target[finalKey] = metadata;
  
  return ctx;
};

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Create webhook listener configuration
 */
export function webhook(path: string, options?: Partial<WebhookConfig>): EventListenerConfig {
  return {
    source: 'webhook',
    sourceConfig: {
      path,
      method: options?.method || 'POST',
      ...options
    }
  };
}

/**
 * Create polling listener configuration
 */
export function poll(url: string, condition: (response: any) => boolean, intervalMs: number = 1000): EventListenerConfig {
  return {
    source: 'poll',
    sourceConfig: {
      url,
      condition,
      intervalMs,
      method: 'GET'
    }
  };
}

/**
 * Create pub/sub listener configuration
 */
export function pubsub(topic: string, provider: 'memory' | 'redis' | 'custom' = 'memory'): EventListenerConfig {
  return {
    source: 'pubsub',
    sourceConfig: {
      topic,
      provider
    }
  };
}

/**
 * Create custom listener configuration
 */
export function custom(listen: (ctx: AnyCtx) => Promise<any>): EventListenerConfig {
  return {
    source: 'custom',
    sourceConfig: {
      listen
    }
  };
}

// ============================================================================
// Action Creator (Convenience Wrapper)
// ============================================================================

/**
 * Create an execute action that listens for an event
 * 
 * @param nodeId - The node ID (used for storing event data in context)
 * @param config - Event listener configuration
 * 
 * @example
 * ```typescript
 * .node('waitForWebhook', {
 *   execute: [
 *     createEventAction('waitForWebhook', webhook('/payment-complete'))
 *   ]
 * })
 * ```
 */
export function createEventAction(nodeId: string, config: EventListenerConfig) {
  return {
    id: `event-${nodeId}`,
    description: `Event Listener: ${config.source}`,
    run: async (ctx: AnyCtx): Promise<AnyCtx> => {
      const tempNode: EventNode = {
        id: nodeId,
        meta: { event: config }
      };
      
      return await eventnode({
        ctx,
        node: tempNode,
        runId: 'inline-action',
        step: 0
      });
    }
  };
}

// ============================================================================
// Plugin Export
// ============================================================================

/**
 * MCG Event Listener Plugin
 * 
 * Register this plugin to enable event listener nodes.
 * 
 * @example
 * ```typescript
 * const graph = new ManagedCyclicGraph()
 *   .use(mcgEventListenerPlugin)
 *   .node('waitForEvent', {
 *     type: 'eventnode',
 *     meta: {
 *       event: pubsub('order-completed')
 *     }
 *   })
 * ```
 */
export const mcgEventListenerPlugin: Plugin<AnyCtx, EventNode> = {
  nodes: {
    eventnode,
  },
};

export default mcgEventListenerPlugin;

// Export the global event bus for testing/integration
export { globalEventBus };
