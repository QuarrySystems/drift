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
 * Core Types - Barrel Export
 * 
 * Re-exports types from @quarry-systems/drift-contracts for backward compatibility.
 * New code should import directly from @quarry-systems/drift-contracts.
 */

// Re-export all types from contracts package
export type {
  // Context and state types
  MaybePromise,
  EvalResult,
  Patch,
  Event,
  ResumeToken,
  ErrorKind,
  ErrorState,
  RemediationItem,
  RemediationState,
  Ctx,
  AnyCtx,

  // Behavior types
  Guard,
  Rule,
  Action,

  // Event types
  GraphEvent,
  GraphEventName,
  GraphEventHandler,
  NodeEvent,
  NodeEventName,
  NodeEventHandler,
  NodeActionConfig,

  // Graph structure types
  NodeContract,
  NodeDef,
  EdgeDef,
  GraphRuleScope,
  GraphRule,
  GraphLimits,
  GraphDef,
  Graph, // deprecated alias

  // Plugin types
  NodeHandler,
  Plugin,
} from '@quarry-systems/drift-contracts';

// Runtime types (not in contracts - contain functions)
export type { GraphRuntimeOptions } from './runtime';
