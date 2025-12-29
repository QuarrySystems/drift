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
 * Plugin Types
 * 
 * Core types for MCG plugin system.
 */

import { Ctx, MaybePromise } from './context';
import { NodeDef } from './graph';

// ============================================================================
// Node Handler
// ============================================================================

/**
 * Handler function for processing nodes with specific metadata.
 * Plugins register handlers that are invoked when a node with
 * matching metadata is executed.
 */
export type NodeHandler<TCtx extends Ctx = Ctx, TMeta = unknown> = (
  node: NodeDef<TCtx>,
  ctx: TCtx,
  meta: TMeta
) => MaybePromise<TCtx>;

// ============================================================================
// Plugin Interface
// ============================================================================

/**
 * Plugin interface for extending MCG functionality.
 * Plugins can provide node handlers, middleware, and other extensions.
 */
export interface Plugin<TCtx extends Ctx = Ctx> {
  /** Unique plugin identifier */
  name: string;
  
  /** Plugin version */
  version?: string;
  
  /** Plugin description */
  description?: string;
  
  /** 
   * Node handlers keyed by metadata field name.
   * When a node has meta[key], the corresponding handler is invoked.
   */
  handlers?: Record<string, NodeHandler<TCtx, any>>;
  
  /** Services provided by this plugin */
  services?: Record<string, unknown>;
  
  /** Node handlers provided by this plugin */
  nodes?: Record<string, NodeHandler<TCtx, any>>;
  
  /** Called when plugin is initialized */
  onInit?(context: { services: Record<string, unknown> }): MaybePromise<void>;
  
  /** Called when plugin is disposed */
  onDispose?(context: { services: Record<string, unknown> }): MaybePromise<void>;
  
  /** Called when plugin is registered */
  onRegister?(ctx: TCtx): MaybePromise<void>;
  
  /** Called before each graph run */
  onRunStart?(ctx: TCtx): MaybePromise<TCtx>;
  
  /** Called after each graph run */
  onRunEnd?(ctx: TCtx): MaybePromise<TCtx>;
}

// ============================================================================
// Plugin Metadata
// ============================================================================

/**
 * Plugin metadata for discovery, validation, and documentation.
 */
export interface PluginMetadata {
  /** Unique plugin name */
  name: string;
  
  /** Semantic version */
  version: string;
  
  /** MCG version compatibility (semver range) */
  compatibleWith: string;
  
  /** Plugin description */
  description?: string;
  
  /** What this plugin provides */
  provides: {
    /** Node handler types */
    nodes?: string[];
    
    /** Service names */
    services?: string[];
  };
  
  /** What this plugin requires */
  requires?: {
    /** Required service names */
    services?: string[];
    
    /** Required MCG features */
    features?: string[];
  };
  
  /** Plugin author */
  author?: string;
  
  /** Repository URL */
  repository?: string;
  
  /** License identifier (SPDX) */
  license?: string;
  
  /** Keywords for discovery */
  keywords?: string[];
  
  /** Custom metadata */
  metadata?: Record<string, unknown>;
}

/**
 * Plugin validation result
 */
export interface PluginValidationResult {
  /** Whether plugin is valid */
  valid: boolean;
  
  /** Validation errors */
  errors: string[];
  
  /** Validation warnings */
  warnings: string[];
  
  /** Missing required services */
  missingServices?: string[];
  
  /** Missing required features */
  missingFeatures?: string[];
  
  /** Compatibility issues */
  compatibilityIssues?: string[];
}
