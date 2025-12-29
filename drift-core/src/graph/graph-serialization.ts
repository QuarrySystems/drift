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

/**
 * Graph Serialization
 * 
 * Utilities for exporting and importing graph definitions as JSON.
 */

import type { GraphDef, Ctx } from '@quarry-systems/drift-contracts';

/**
 * Serialized graph format
 */
export interface SerializedGraph {
  /** Format version */
  version: string;

  /** Graph metadata */
  metadata: {
    /** Graph ID */
    id?: string;

    /** Graph name */
    name?: string;

    /** Description */
    description?: string;

    /** Created timestamp */
    createdAt?: string;

    /** Last modified timestamp */
    modifiedAt?: string;

    /** Author */
    author?: string;

    /** Tags */
    tags?: string[];

    /** Custom metadata */
    custom?: Record<string, unknown>;
  };

  /** Graph definition */
  graph: GraphDef;
}

/**
 * Validation result
 */
export interface ValidationResult {
  /** Whether the graph is valid */
  valid: boolean;

  /** Validation errors */
  errors: string[];

  /** Validation warnings */
  warnings: string[];
}

/**
 * Export options
 */
export interface ExportOptions {
  /** Include metadata */
  includeMetadata?: boolean;

  /** Pretty print JSON */
  prettyPrint?: boolean;

  /** Indent size for pretty printing */
  indent?: number;
}

/**
 * Import options
 */
export interface ImportOptions {
  /** Validate graph on import */
  validate?: boolean;

  /** Strict validation */
  strict?: boolean;
}

/**
 * Serialize a graph to JSON
 */
export function serializeGraph<TCtx extends Ctx = Ctx>(graph: GraphDef<TCtx>, options: ExportOptions = {}): string {
  const opts = {
    includeMetadata: options.includeMetadata ?? true,
    prettyPrint: options.prettyPrint ?? true,
    indent: options.indent ?? 2
  };

  const serialized: SerializedGraph = {
    version: '1.0.0',
    metadata: opts.includeMetadata ? {
      createdAt: new Date().toISOString(),
      modifiedAt: new Date().toISOString()
    } : {},
    graph
  };

  if (opts.prettyPrint) {
    return JSON.stringify(serialized, null, opts.indent);
  }

  return JSON.stringify(serialized);
}

/**
 * Deserialize a graph from JSON
 */
export function deserializeGraph(json: string, options: ImportOptions = {}): GraphDef {
  const opts = {
    validate: options.validate ?? true,
    strict: options.strict ?? false
  };

  let serialized: SerializedGraph;

  try {
    serialized = JSON.parse(json);
  } catch (error) {
    throw new Error(`Invalid JSON: ${error instanceof Error ? error.message : String(error)}`);
  }

  // Validate format
  if (!serialized.graph) {
    throw new Error('Invalid graph format: missing graph property');
  }

  if (opts.validate) {
    const validation = validateGraph(serialized.graph, opts.strict);
    if (!validation.valid) {
      throw new Error(`Graph validation failed:\n${validation.errors.join('\n')}`);
    }
  }

  return serialized.graph;
}

/**
 * Validate a graph definition
 */
export function validateGraph<TCtx extends Ctx = Ctx>(graph: GraphDef<TCtx>, strict = false): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  // Check nodes
  if (!graph.nodes || typeof graph.nodes !== 'object') {
    errors.push('Graph must have a nodes object');
  } else {
    const nodeIds = Object.keys(graph.nodes);
    
    if (nodeIds.length === 0) {
      warnings.push('Graph has no nodes');
    }

    // Validate each node
    for (const [nodeId, node] of Object.entries(graph.nodes)) {
      if (!node.id) {
        errors.push(`Node ${nodeId} is missing id property`);
      } else if (node.id !== nodeId) {
        errors.push(`Node ${nodeId} has mismatched id: ${node.id}`);
      }

      if (strict) {
        if (!node.meta) {
          warnings.push(`Node ${nodeId} is missing meta property`);
        }
      }
    }
  }

  // Check edges
  if (!graph.edges || !Array.isArray(graph.edges)) {
    errors.push('Graph must have an edges array');
  } else {
    const nodeIds = new Set(Object.keys(graph.nodes || {}));

    for (let i = 0; i < graph.edges.length; i++) {
      const edge = graph.edges[i];

      if (!edge.source) {
        errors.push(`Edge ${i} is missing source property`);
      } else if (!nodeIds.has(edge.source)) {
        errors.push(`Edge ${i} references non-existent node: ${edge.source}`);
      }

      if (!edge.target) {
        errors.push(`Edge ${i} is missing target property`);
      } else if (!nodeIds.has(edge.target)) {
        errors.push(`Edge ${i} references non-existent node: ${edge.target}`);
      }

      // Check for self-loops
      if (edge.source === edge.target) {
        warnings.push(`Edge ${i} is a self-loop: ${edge.source} -> ${edge.target}`);
      }
    }

    // Check for duplicate edges
    const edgeSet = new Set<string>();
    for (const edge of graph.edges) {
      const key = `${edge.source}->${edge.target}`;
      if (edgeSet.has(key)) {
        warnings.push(`Duplicate edge: ${key}`);
      }
      edgeSet.add(key);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings
  };
}

/**
 * Export graph to file
 */
export function exportGraph<TCtx extends Ctx = Ctx>(graph: GraphDef<TCtx>, options: ExportOptions = {}): string {
  return serializeGraph(graph, options);
}

/**
 * Import graph from file
 */
export function importGraph(json: string, options: ImportOptions = {}): GraphDef {
  return deserializeGraph(json, options);
}

/**
 * Clone a graph definition
 */
export function cloneGraph<TCtx extends Ctx = Ctx>(graph: GraphDef<TCtx>): GraphDef<TCtx> {
  return JSON.parse(JSON.stringify(graph));
}

/**
 * Merge two graphs
 */
export function mergeGraphs<TCtx extends Ctx = Ctx>(base: GraphDef<TCtx>, overlay: GraphDef<TCtx>, options: {
  /** How to handle node ID conflicts */
  conflictResolution?: 'error' | 'rename' | 'overwrite';
} = {}): GraphDef<TCtx> {
  const opts = {
    conflictResolution: options.conflictResolution ?? 'error'
  };

  const merged: GraphDef<TCtx> = {
    id: base.id || overlay.id,
    nodes: { ...base.nodes },
    edges: [...base.edges]
  };

  // Merge nodes
  for (const [nodeId, node] of Object.entries(overlay.nodes)) {
    if (merged.nodes[nodeId]) {
      if (opts.conflictResolution === 'error') {
        throw new Error(`Node ID conflict: ${nodeId}`);
      } else if (opts.conflictResolution === 'rename') {
        // Rename the conflicting node
        let newId = `${nodeId}_1`;
        let counter = 1;
        while (merged.nodes[newId]) {
          counter++;
          newId = `${nodeId}_${counter}`;
        }
        merged.nodes[newId] = { ...node, id: newId };
      } else {
        // Overwrite
        merged.nodes[nodeId] = node;
      }
    } else {
      merged.nodes[nodeId] = node;
    }
  }

  // Merge edges
  const existingEdges = new Set(
    merged.edges.map(e => `${e.source}->${e.target}`)
  );

  for (const edge of overlay.edges) {
    const key = `${edge.source}->${edge.target}`;
    if (!existingEdges.has(key)) {
      merged.edges.push(edge);
    }
  }

  return merged;
}

/**
 * Get graph statistics
 */
export function getGraphStats<TCtx extends Ctx = Ctx>(graph: GraphDef<TCtx>): {
  nodeCount: number;
  edgeCount: number;
  avgDegree: number;
  maxDegree: number;
  isolated: number;
} {
  const nodeCount = Object.keys(graph.nodes).length;
  const edgeCount = graph.edges.length;

  // Calculate degrees
  const degrees = new Map<string, number>();
  for (const nodeId of Object.keys(graph.nodes)) {
    degrees.set(nodeId, 0);
  }

  for (const edge of graph.edges) {
    degrees.set(edge.source, (degrees.get(edge.source) || 0) + 1);
    degrees.set(edge.target, (degrees.get(edge.target) || 0) + 1);
  }

  const degreeValues = Array.from(degrees.values());
  const maxDegree = degreeValues.length > 0 ? Math.max(...degreeValues) : 0;
  const avgDegree = degreeValues.length > 0 
    ? degreeValues.reduce((sum, d) => sum + d, 0) / degreeValues.length 
    : 0;
  const isolated = degreeValues.filter(d => d === 0).length;

  return {
    nodeCount,
    edgeCount,
    avgDegree,
    maxDegree,
    isolated
  };
}
