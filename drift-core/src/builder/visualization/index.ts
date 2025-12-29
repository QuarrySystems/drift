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

import type { GraphDef, Ctx } from '@quarry-systems/drift-contracts';

/**
 * Visualization and debugging helpers for graphs
 */
export class GraphVisualizer {
  /**
   * Convert graph definition to Graphviz DOT format
   * @param graph - Graph definition
   * @returns DOT format string
   * @example
   * ```ts
   * const dot = GraphVisualizer.toDOT(graph)
   * console.log(dot)
   * ```
   */
  static toDOT<TCtx extends Ctx = Ctx>(graph: GraphDef<TCtx>): string {
    const lines: string[] = [];
    lines.push(`digraph "${graph.id}" {`);
    lines.push('  rankdir=TB;');
    lines.push('  node [shape=box, style=rounded];');
    lines.push('');

    // Nodes
    for (const [nodeId, node] of Object.entries(graph.nodes)) {
      const label = node.label || nodeId;
      const isEndpoint = node.isEndpoint;
      const isRequired = node.required;
      
      let style = 'rounded';
      let color = 'black';
      
      if (isEndpoint) {
        style = 'rounded,filled';
        color = 'lightblue';
      } else if (isRequired) {
        style = 'rounded,bold';
      }
      
      lines.push(`  "${nodeId}" [label="${label}", style="${style}", color="${color}"];`);
    }

    lines.push('');

    // Edges
    for (const edge of graph.edges) {
      const guardLabels = edge.guards?.map(g => g.id || 'guard').join(', ') || '';
      const priority = edge.priority !== undefined ? `[${edge.priority}]` : '';
      const label = guardLabels || priority ? `"${guardLabels}${priority}"` : '';
      lines.push(`  "${edge.source}" -> "${edge.target}"${label ? ` [label=${label}]` : ''};`);
    }

    lines.push('}');
    return lines.join('\n');
  }

  /**
   * Generate a human-readable flow summary
   * @param graph - Graph definition
   * @returns Formatted summary string
   * @example
   * ```ts
   * const summary = GraphVisualizer.getFlowSummary(graph)
   * console.log(summary)
   * ```
   */
  static getFlowSummary<TCtx extends Ctx = Ctx>(graph: GraphDef<TCtx>): string {
    const lines: string[] = [];
    const nodeCount = Object.keys(graph.nodes).length;
    const endpointCount = Object.values(graph.nodes).filter(n => n.isEndpoint).length;
    
    lines.push(`Graph: ${graph.id}`);
    lines.push('');

    lines.push(`Nodes (${nodeCount}):`);
    for (const [nodeId, node] of Object.entries(graph.nodes)) {
      const label = node.label || nodeId;
      const flags: string[] = [];
      if (node.required) flags.push('required');
      if (node.isEndpoint) flags.push('endpoint');
      if (node.autoGuard) flags.push('auto-guard');
      
      const flagStr = flags.length ? ` [${flags.join(', ')}]` : '';
      lines.push(`  - ${nodeId}${label !== nodeId ? ` (${label})` : ''}${flagStr}`);
    }

    if (endpointCount > 0) {
      lines.push('');
      lines.push(`Endpoints: ${endpointCount}`);
    }

    lines.push('');
    lines.push(`Edges (${graph.edges.length}):`);
    for (const edge of graph.edges) {
      const guardCount = edge.guards?.length || 0;
      const guards = guardCount ? ` [guards: ${guardCount}]` : '';
      const priority = edge.priority !== undefined ? ` [priority: ${edge.priority}]` : '';
      lines.push(`  - ${edge.source} → ${edge.target}${guards}${priority}`);
    }

    if (graph.rules && graph.rules.length > 0) {
      lines.push('');
      lines.push(`Graph Rules (${graph.rules.length}):`);
      for (const rule of graph.rules) {
        lines.push(`  - ${rule.id} (scope: ${rule.scope})`);
      }
    }

    return lines.join('\n');
  }

  /**
   * Generate Mermaid flowchart syntax
   * @param graph - Graph definition
   * @returns Mermaid flowchart string
   * @example
   * ```ts
   * const mermaid = GraphVisualizer.toMermaid(graph)
   * console.log(mermaid)
   * ```
   */
  static toMermaid<TCtx extends Ctx = Ctx>(graph: GraphDef<TCtx>): string {
    const lines: string[] = [];
    lines.push('flowchart TD');

    // Nodes
    for (const [nodeId, node] of Object.entries(graph.nodes)) {
      const label = node.label || nodeId;
      const isEndpoint = node.isEndpoint;
      
      if (isEndpoint) {
        lines.push(`  ${nodeId}[/${label}/]`);
      } else {
        lines.push(`  ${nodeId}[${label}]`);
      }
    }

    // Edges
    for (const edge of graph.edges) {
      const guardCount = edge.guards?.length || 0;
      const label = guardCount ? `|${guardCount} guards|` : '';
      lines.push(`  ${edge.source} -->${label} ${edge.target}`);
    }

    return lines.join('\n');
  }

  /**
   * Convert graph definition to JSON
   * @param graph - Graph definition
   * @param pretty - Whether to pretty-print (default: true)
   * @returns JSON string
   */
  static toJSON<TCtx extends Ctx = Ctx>(graph: GraphDef<TCtx>, pretty = true): string {
    return pretty 
      ? JSON.stringify(graph, null, 2)
      : JSON.stringify(graph);
  }

  /**
   * Analyze graph for potential issues
   * @param graph - Graph definition
   * @returns Array of warning/error messages
   */
  static analyze<TCtx extends Ctx = Ctx>(graph: GraphDef<TCtx>): string[] {
    const issues: string[] = [];
    const allNodeIds = Object.keys(graph.nodes);

    // Check for empty graph
    if (allNodeIds.length === 0) {
      issues.push('Graph has no nodes');
      return issues;
    }

    // Check for nodes with no outgoing edges (except endpoints)
    const nodesWithOutgoing = new Set(graph.edges.map(e => e.source));
    for (const [nodeId, node] of Object.entries(graph.nodes)) {
      if (!node.isEndpoint && !nodesWithOutgoing.has(nodeId)) {
        issues.push(`Node '${nodeId}' has no outgoing edges (not marked as endpoint)`);
      }
    }

    // Check for required nodes without autoGuard
    for (const [nodeId, node] of Object.entries(graph.nodes)) {
      if (node.required && !node.autoGuard) {
        issues.push(`Required node '${nodeId}' has no autoGuard configured`);
      }
    }

    // Check for edges referencing non-existent nodes
    const nodeSet = new Set(allNodeIds);
    for (const edge of graph.edges) {
      if (!nodeSet.has(edge.source)) {
        issues.push(`Edge references non-existent source node: ${edge.source}`);
      }
      if (!nodeSet.has(edge.target)) {
        issues.push(`Edge references non-existent target node: ${edge.target}`);
      }
    }

    return issues;
  }
}
