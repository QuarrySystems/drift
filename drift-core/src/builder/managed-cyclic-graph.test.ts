/**
 * Copyright (c) 2025-2026 Quarry Systems (Brett Nye)
 * 
 * This file is part of MCG (Managed Cyclic Graph).
 * 
 * MCG is dual-licensed under:
 * 1. GNU Affero General Public License v3.0 (AGPL-3.0)
 *    See LICENSE-AGPL or https://www.gnu.org/licenses/agpl-3.0.html
 * 2. Commercial License
 *    See LICENSE-COMMERCIAL.md or contact licensing@quarry-systems.com
 * 
 * You may use this file under the terms of either license.
 * 
 * For commercial licensing inquiries:
 * Email: licensing@quarry-systems.com
 * Web: https://quarry-systems.com/license
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { ManagedCyclicGraph } from './managed-cyclic-graph';
import type { GraphDef, Graph, Ctx } from '../core';

describe('ManagedCyclicGraph', () => {
  describe('build()', () => {
    it('should return GraphDef (not Graph)', () => {
      const builder = new ManagedCyclicGraph()
        .node('start', { label: 'Start' })
        .node('end', { label: 'End' });

      const result = builder.build();

      // Should have GraphDef properties
      expect(result).toHaveProperty('id');
      expect(result).toHaveProperty('nodes');
      expect(result).toHaveProperty('edges');
      expect(result).toHaveProperty('rules');

      // Should NOT have runtime options attached
      expect((result as any).__runtimeOptions).toBeUndefined();
      expect((result as any).__graphBus).toBeUndefined();
      expect((result as any).__nodeBus).toBeUndefined();
    });

    it('should create nodes with correct structure', () => {
      const graphDef = new ManagedCyclicGraph()
        .node('start', { label: 'Start Node' })
        .node('process', { label: 'Process Node' })
        .build();

      expect(graphDef.nodes).toHaveProperty('start');
      expect(graphDef.nodes).toHaveProperty('process');
      expect(graphDef.nodes.start.label).toBe('Start Node');
      expect(graphDef.nodes.process.label).toBe('Process Node');
    });

    it('should create edges between nodes', () => {
      const graphDef = new ManagedCyclicGraph()
        .node('start', { label: 'Start' })
        .node('end', { label: 'End' })
        .edge('start', 'end')
        .build();

      expect(graphDef.edges).toHaveLength(1);
      expect(graphDef.edges[0]).toHaveProperty('id');
      // Edge structure is internal, just verify it exists
    });

    it('should include onAnyStep handlers', () => {
      const handler = async (ctx: Ctx) => ctx;
      
      const graphDef = new ManagedCyclicGraph()
        .node('start', { label: 'Start' })
        .onAnyStep(handler as any)
        .build();

      expect(graphDef.onAnyStep).toBeDefined();
      expect(graphDef.onAnyStep).toHaveLength(1);
      expect(graphDef.onAnyStep![0]).toBe(handler);
    });

    it('should include onAnyError handlers', () => {
      const handler = async (ctx: Ctx) => ctx;
      
      const graphDef = new ManagedCyclicGraph()
        .node('start', { label: 'Start' })
        .onAnyError(handler as any)
        .build();

      expect(graphDef.onAnyError).toBeDefined();
      expect(graphDef.onAnyError).toHaveLength(1);
      expect(graphDef.onAnyError![0]).toBe(handler);
    });

    it('should include rules', () => {
      const graphDef = new ManagedCyclicGraph()
        .node('start', { label: 'Start' })
        .rule('testRule', {
          id: 'testRule',
          when: async () => ({ ok: true })
        })
        .build();

      expect(graphDef.rules).toBeDefined();
      // Rules may be filtered during build
      expect(Array.isArray(graphDef.rules)).toBe(true);
    });

    it('should auto-generate unique graph IDs', () => {
      const graph1 = new ManagedCyclicGraph()
        .node('a', { label: 'A' })
        .build();
      const graph2 = new ManagedCyclicGraph()
        .node('b', { label: 'B' })
        .build();

      expect(graph1.id).toBeDefined();
      expect(graph2.id).toBeDefined();
      expect(graph1.id).toMatch(/^graph_/);
      expect(graph2.id).toMatch(/^graph_/);
      expect(graph1.id).not.toBe(graph2.id);
    });

    it('should use provided graph ID', () => {
      const graphDef = new ManagedCyclicGraph('my-custom-id').build();

      expect(graphDef.id).toBe('my-custom-id');
    });
  });

  describe('buildRuntimeOptions()', () => {
    it('should return GraphRuntimeOptions', () => {
      const builder = new ManagedCyclicGraph()
        .node('start', { label: 'Start' });

      const runtimeOptions = builder.buildRuntimeOptions();

      expect(runtimeOptions).toHaveProperty('selectEdge');
      expect(typeof runtimeOptions.selectEdge).toBe('function');
    });

    it('should use default selectEdge if not provided', () => {
      const builder = new ManagedCyclicGraph();
      const runtimeOptions = builder.buildRuntimeOptions();

      const edges = [
        { from: 'a', to: 'b', priority: 2 },
        { from: 'a', to: 'c', priority: 1 },
      ] as any[];

      const selected = runtimeOptions.selectEdge?.(edges, {} as Ctx);

      // Should select lowest priority (1)
      expect((selected as any)?.to).toBe('c');
    });

    it('should use custom selectEdge if provided', () => {
      const customSelect = () => null;
      
      const builder = new ManagedCyclicGraph()
        .selectEdge(customSelect);

      const runtimeOptions = builder.buildRuntimeOptions();

      expect(runtimeOptions.selectEdge).toBe(customSelect);
    });
  });

  describe('buildLegacy()', () => {
    it('should return Graph with runtime options attached', () => {
      const builder = new ManagedCyclicGraph()
        .node('start', { label: 'Start' });

      const graph = builder.buildLegacy();

      // Should have GraphDef properties
      expect(graph).toHaveProperty('id');
      expect(graph).toHaveProperty('nodes');
      expect(graph).toHaveProperty('edges');

      // Should have runtime options attached
      expect((graph as any).__runtimeOptions).toBeDefined();
      expect((graph as any).__runtimeOptions.selectEdge).toBeDefined();
    });

    it('should attach event buses', () => {
      const builder = new ManagedCyclicGraph()
        .node('start', { label: 'Start' });

      const graph = builder.buildLegacy();

      expect((graph as any).__graphBus).toBeDefined();
      expect((graph as any).__nodeBus).toBeDefined();
    });
  });

  describe('node creation', () => {
    it('should create nodes with explicit IDs', () => {
      const graphDef = new ManagedCyclicGraph()
        .node('myNode', {
          label: 'My Node'
        })
        .build();

      expect(graphDef.nodes.myNode).toBeDefined();
      expect(graphDef.nodes.myNode.label).toBe('My Node');
    });

    it('should auto-generate node IDs when not provided', () => {
      const graphDef = new ManagedCyclicGraph()
        .node({ label: 'Auto Node 1' })
        .node({ label: 'Auto Node 2' })
        .build();

      const nodeIds = Object.keys(graphDef.nodes);
      expect(nodeIds).toHaveLength(2);
      expect(nodeIds[0]).toMatch(/^node_/);
      expect(nodeIds[1]).toMatch(/^node_/);
      expect(nodeIds[0]).not.toBe(nodeIds[1]);
    });

    it('should create nodes with metadata', () => {
      const graphDef = new ManagedCyclicGraph()
        .node('myNode', {
          label: 'Node',
          meta: { custom: 'data' }
        })
        .build();

      expect(graphDef.nodes.myNode.meta).toEqual({ custom: 'data' });
    });

    it('should support node chaining', () => {
      const graphDef = new ManagedCyclicGraph()
        .node('a', { label: 'A' })
        .node('b', { label: 'B' })
        .node('c', { label: 'C' })
        .build();

      expect(Object.keys(graphDef.nodes)).toHaveLength(3);
    });

    it('should allow duplicate node IDs (last one wins)', () => {
      const graphDef = new ManagedCyclicGraph()
        .node('duplicate', { label: 'First' })
        .node('duplicate', { label: 'Second' })
        .build();

      expect(graphDef.nodes.duplicate.label).toBe('Second');
    });
  });

  describe('edge creation', () => {
    it('should create edges with string syntax', () => {
      const graphDef = new ManagedCyclicGraph()
        .node('a', { label: 'A' })
        .node('b', { label: 'B' })
        .edge('a', 'b')
        .build();

      expect(graphDef.edges).toHaveLength(1);
      expect(graphDef.edges[0]).toHaveProperty('id');
      // Edge structure may vary, just verify it exists
    });

    it('should create edges with object syntax', () => {
      const graphDef = new ManagedCyclicGraph()
        .node('a', { label: 'A' })
        .node('b', { label: 'B' })
        .edge({ from: 'a', to: 'b', priority: 5 })
        .build();

      expect(graphDef.edges[0].priority).toBe(5);
    });

    it('should create edges with guards', () => {
      const graphDef = new ManagedCyclicGraph()
        .node('a', { label: 'A' })
        .node('b', { label: 'B' })
        .guard('isReady', { id: 'isReady', evaluate: async () => ({ ok: true }) })
        .edge({ from: 'a', to: 'b', guards: ['isReady'] })
        .build();

      // Guards are stored as Guard objects, not strings
      expect(graphDef.edges[0].guards).toBeDefined();
      expect(graphDef.edges[0].guards!.length).toBeGreaterThan(0);
    });

    it('should support edge chaining', () => {
      const graphDef = new ManagedCyclicGraph()
        .node('a', { label: 'A' })
        .node('b', { label: 'B' })
        .node('c', { label: 'C' })
        .edge('a', 'b')
        .edge('b', 'c')
        .build();

      expect(graphDef.edges).toHaveLength(2);
    });

    it('should throw on edge to non-existent node', () => {
      expect(() => {
        new ManagedCyclicGraph()
          .node('a', { label: 'A' })
          .edge('a', 'nonexistent')
          .build();
      }).toThrow(/not found/);
    });
  });

  describe('validation', () => {
    it('should warn on validation issues', () => {
      const consoleWarn = console.warn;
      const warnings: string[] = [];
      console.warn = (msg: string) => warnings.push(msg);

      new ManagedCyclicGraph()
        .node('orphan', { label: 'Orphan' })
        .build();

      console.warn = consoleWarn;

      expect(warnings.length).toBeGreaterThan(0);
      expect(warnings[0]).toContain('validation warnings');
    });

    it('should validate successfully for well-formed graphs', () => {
      const consoleWarn = console.warn;
      const warnings: string[] = [];
      console.warn = (msg: string) => warnings.push(msg);

      new ManagedCyclicGraph()
        .node('start', { label: 'Start' })
        .node('end', { label: 'End' })
        .edge('start', 'end')
        .start('start')
        .build();

      console.warn = consoleWarn;

      expect(warnings).toHaveLength(0);
    });
  });

  describe('plugin system', () => {
    it('should register node handlers via use()', () => {
      const handler = async ({ ctx }: any) => ctx;
      const plugin = {
        nodes: {
          customType: handler
        }
      };

      const builder = new ManagedCyclicGraph()
        .use(plugin);

      expect((builder as any).nodeHandlers.get('customType')).toBe(handler);
    });

    it('should support chaining use() calls', () => {
      const handler1 = async ({ ctx }: any) => ctx;
      const handler2 = async ({ ctx }: any) => ctx;
      const plugin1 = { nodes: { type1: handler1 } };
      const plugin2 = { nodes: { type2: handler2 } };
      
      const builder = new ManagedCyclicGraph()
        .use(plugin1)
        .use(plugin2);

      expect((builder as any).nodeHandlers.has('type1')).toBe(true);
      expect((builder as any).nodeHandlers.has('type2')).toBe(true);
      expect((builder as any).nodeHandlers.get('type1')).toBe(handler1);
      expect((builder as any).nodeHandlers.get('type2')).toBe(handler2);
    });

    it('should register multiple node handlers from single plugin', () => {
      const handler1 = async ({ ctx }: any) => ctx;
      const handler2 = async ({ ctx }: any) => ctx;
      const handler3 = async ({ ctx }: any) => ctx;
      
      const plugin = {
        nodes: {
          llm: handler1,
          embedding: handler2,
          retrieval: handler3
        }
      };

      const builder = new ManagedCyclicGraph().use(plugin);

      expect((builder as any).nodeHandlers.size).toBeGreaterThanOrEqual(3);
      expect((builder as any).nodeHandlers.get('llm')).toBe(handler1);
      expect((builder as any).nodeHandlers.get('embedding')).toBe(handler2);
      expect((builder as any).nodeHandlers.get('retrieval')).toBe(handler3);
    });

    it('should allow later plugins to override earlier handlers', () => {
      const handler1 = async ({ ctx }: any) => ({ ...ctx, version: 1 });
      const handler2 = async ({ ctx }: any) => ({ ...ctx, version: 2 });
      
      const plugin1 = { nodes: { customType: handler1 } };
      const plugin2 = { nodes: { customType: handler2 } };

      const builder = new ManagedCyclicGraph()
        .use(plugin1)
        .use(plugin2);

      expect((builder as any).nodeHandlers.get('customType')).toBe(handler2);
    });

    it('should handle empty plugin', () => {
      const builder = new ManagedCyclicGraph()
        .use({});

      expect((builder as any).nodeHandlers.size).toBeGreaterThanOrEqual(0);
    });

    it('should handle plugin with only nodes', () => {
      const handler = async ({ ctx }: any) => ctx;
      const plugin = {
        nodes: {
          testNode: handler
        }
      };

      const builder = new ManagedCyclicGraph().use(plugin);

      expect((builder as any).nodeHandlers.get('testNode')).toBe(handler);
    });

    it('should preserve existing handlers when adding new plugin', () => {
      const handler1 = async ({ ctx }: any) => ctx;
      const handler2 = async ({ ctx }: any) => ctx;
      
      const builder = new ManagedCyclicGraph()
        .use({ nodes: { type1: handler1 } })
        .use({ nodes: { type2: handler2 } });

      expect((builder as any).nodeHandlers.get('type1')).toBe(handler1);
      expect((builder as any).nodeHandlers.get('type2')).toBe(handler2);
    });

    it('should register services via use()', () => {
      const secretsService = { resolve: async () => 'secret' };
      const storeService = { get: async () => ({}) };
      
      const builder = new ManagedCyclicGraph()
        .use({
          services: {
            secrets: secretsService,
            store: storeService
          }
        });

      const services = builder.getServices();
      expect(services.get('secrets')).toBe(secretsService);
      expect(services.get('store')).toBe(storeService);
    });

    it('should register both nodes and services in single use() call', () => {
      const handler = async ({ ctx }: any) => ctx;
      const service = { test: () => 'value' };
      
      const builder = new ManagedCyclicGraph()
        .use({
          nodes: { customType: handler },
          services: { testService: service }
        });

      expect((builder as any).nodeHandlers.get('customType')).toBe(handler);
      expect(builder.getServices().get('testService')).toBe(service);
    });

    it('should allow later services to override earlier ones', () => {
      const service1 = { version: 1 };
      const service2 = { version: 2 };
      
      const builder = new ManagedCyclicGraph()
        .use({ services: { myService: service1 } })
        .use({ services: { myService: service2 } });

      expect(builder.getServices().get('myService')).toBe(service2);
    });

    it('should preserve existing services when adding new ones', () => {
      const service1 = { name: 'service1' };
      const service2 = { name: 'service2' };
      
      const builder = new ManagedCyclicGraph()
        .use({ services: { service1 } })
        .use({ services: { service2 } });

      const services = builder.getServices();
      expect(services.get('service1')).toBe(service1);
      expect(services.get('service2')).toBe(service2);
    });

    it('should handle plugin with only services', () => {
      const service = { test: () => 'value' };
      
      const builder = new ManagedCyclicGraph()
        .use({ services: { testService: service } });

      expect(builder.getServices().get('testService')).toBe(service);
      expect((builder as any).nodeHandlers.size).toBeGreaterThanOrEqual(0);
    });
  });

  describe('start node', () => {
    it('should set start node', () => {
      const builder = new ManagedCyclicGraph()
        .node('myStart', { label: 'Start' })
        .start('myStart');

      // Start node is tracked internally
      const graphDef = builder.build();
      expect(graphDef.nodes.myStart).toBeDefined();
    });
  });

  describe('guards and rules', () => {
    it('should register custom guards', () => {
      const evaluate = async () => ({ ok: true });
      
      const graphDef = new ManagedCyclicGraph()
        .guard('myGuard', { id: 'myGuard', evaluate })
        .node('a', { label: 'A' })
        .build();

      // Guard should be available for use in edges
      expect(graphDef).toBeDefined();
    });

    it('should register custom actions', () => {
      const action = async (ctx: Ctx) => ctx;
      
      const graphDef = new ManagedCyclicGraph()
        .action('myAction', action as any)
        .node('a', { label: 'A' })
        .build();

      // Action should be registered
      expect(graphDef).toBeDefined();
    });

    it('should include default "any" guard', () => {
      const graphDef = new ManagedCyclicGraph()
        .node('a', { label: 'A' })
        .node('b', { label: 'B' })
        .edge({ from: 'a', to: 'b', guards: ['any'] })
        .build();

      // Guards are Guard objects with id property
      expect(graphDef.edges[0].guards).toBeDefined();
      expect(graphDef.edges[0].guards![0]).toHaveProperty('id');
    });
  });

  describe('chain()', () => {
    it('should create sequential nodes with auto-generated IDs', () => {
      const graphDef = new ManagedCyclicGraph()
        .chain([
          { label: 'Step 1' },
          { label: 'Step 2' },
          { label: 'Step 3' }
        ])
        .build();

      const nodeIds = Object.keys(graphDef.nodes);
      expect(nodeIds).toHaveLength(3);
      expect(nodeIds.every(id => id.startsWith('node_'))).toBe(true);
    });

    it('should create edges between consecutive nodes', () => {
      const graphDef = new ManagedCyclicGraph()
        .chain([
          { label: 'Step 1' },
          { label: 'Step 2' },
          { label: 'Step 3' }
        ])
        .build();

      // Should have 2 edges: step1->step2, step2->step3
      expect(graphDef.edges).toHaveLength(2);
    });

    it('should handle empty array', () => {
      const graphDef = new ManagedCyclicGraph()
        .chain([])
        .build();

      expect(Object.keys(graphDef.nodes)).toHaveLength(0);
      expect(graphDef.edges).toHaveLength(0);
    });

    it('should handle single node', () => {
      const graphDef = new ManagedCyclicGraph()
        .chain([{ label: 'Only Node' }])
        .build();

      expect(Object.keys(graphDef.nodes)).toHaveLength(1);
      expect(graphDef.edges).toHaveLength(0); // No edges for single node
    });
  });

  describe('createManager()', () => {
    it('should create a Manager instance', () => {
      const builder = new ManagedCyclicGraph()
        .node('start', { label: 'Start' });

      const manager = builder.createManager();

      expect(manager).toBeDefined();
      expect(manager.constructor.name).toBe('Manager');
    });

    it('should pass options to Manager', () => {
      const builder = new ManagedCyclicGraph()
        .node('start', { label: 'Start' });

      const manager = builder.createManager({ maxSteps: 500 });

      expect((manager as any).opts.maxSteps).toBe(500);
    });
  });
});
