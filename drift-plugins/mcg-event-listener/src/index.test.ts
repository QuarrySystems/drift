import { describe, it, expect, vi } from 'vitest';
import {
  webhook,
  poll,
  pubsub,
  custom,
  EventListenerConfig,
} from './index';

describe('mcg-event-listener helpers', () => {
  describe('webhook', () => {
    it('should create webhook listener config', () => {
      const config = webhook('/webhooks/payment');
      
      expect(config.source).toBe('webhook');
      expect((config.sourceConfig as any).path).toBe('/webhooks/payment');
    });

    it('should include method option', () => {
      const config = webhook('/webhooks/payment', { method: 'POST' });
      
      expect((config.sourceConfig as any).method).toBe('POST');
    });
  });

  describe('poll', () => {
    it('should create poll config', () => {
      const condition = (res: any) => res.status === 'complete';
      const config = poll('https://api.example.com/status', condition, 5000);
      
      expect(config.source).toBe('poll');
      expect((config.sourceConfig as any).url).toBe('https://api.example.com/status');
      expect((config.sourceConfig as any).intervalMs).toBe(5000);
      expect((config.sourceConfig as any).condition).toBe(condition);
    });

    it('should default interval to 1000ms', () => {
      const condition = (res: any) => res.done;
      const config = poll('https://api.example.com/status', condition);
      
      expect((config.sourceConfig as any).intervalMs).toBe(1000);
    });
  });

  describe('pubsub', () => {
    it('should create pubsub config', () => {
      const config = pubsub('orders.created');
      
      expect(config.source).toBe('pubsub');
      expect((config.sourceConfig as any).topic).toBe('orders.created');
      expect((config.sourceConfig as any).provider).toBe('memory');
    });

    it('should allow custom provider', () => {
      const config = pubsub('orders.created', 'redis');
      
      expect((config.sourceConfig as any).provider).toBe('redis');
    });
  });

  describe('custom', () => {
    it('should create custom listener config', () => {
      const listenFn = vi.fn().mockResolvedValue({ data: 'test' });
      const config = custom(listenFn);
      
      expect(config.source).toBe('custom');
      expect((config.sourceConfig as any).listen).toBe(listenFn);
    });
  });

  describe('EventListenerConfig options', () => {
    it('should support filter option', () => {
      const filterFn = (event: any) => event.data.valid;
      const config: EventListenerConfig = {
        source: 'webhook',
        sourceConfig: { path: '/test' },
        filter: filterFn,
      };
      
      expect(config.filter).toBe(filterFn);
    });

    it('should support transform option', () => {
      const transformFn = (event: any) => event.data;
      const config: EventListenerConfig = {
        source: 'webhook',
        sourceConfig: { path: '/test' },
        transform: transformFn,
      };
      
      expect(config.transform).toBe(transformFn);
    });

    it('should support timeout option', () => {
      const config: EventListenerConfig = {
        source: 'webhook',
        sourceConfig: { path: '/test' },
        timeoutMs: 30000,
      };
      
      expect(config.timeoutMs).toBe(30000);
    });
  });
});
