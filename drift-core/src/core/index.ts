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
 * Core Module - Barrel Export
 * 
 * Exports all core types, utilities, and event bus.
 */

// Export all types from centralized types directory
export type {
  // Context types
  Ctx,
  MaybePromise,
  EvalResult,
  Patch,
  Event,
  ResumeToken,
  ErrorKind,
  ErrorState,
  RemediationItem,
  RemediationState,
  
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
  Graph,

  // Runtime types
  GraphRuntimeOptions,
} from './types';

// Export utilities
export { propose, commit, getNestedValue, setNestedValue, getServices, hasServices, getService } from './utils';

// Export event bus
export { EventBus } from './event-bus';

// Export license manager
export { licenseManager, LicenseManager } from './license';
export type { LicenseType, LicenseTier, CommercialLicense } from './license';
