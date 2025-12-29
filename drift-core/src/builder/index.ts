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
 * Builder Module - Barrel Export
 */

// Main builder class
export { ManagedCyclicGraph } from './managed-cyclic-graph';

// Types
export type {
  NodeConfig,
  BasicNodeConfig,
  DataNodeConfig,
  CustomNodeConfig,
  FullNodeConfig,
  EdgeConfig,
  BranchConfig,
  RemediationConfig,
  RetryFlowConfig,
  EndpointConfig,
  NodeActionConfig
} from './types';

// Plugin system types
export type { Plugin, NodeHandler } from './types';

// Presets
export { GuardPresets } from './presets/guards';

// Visualization
export { GraphVisualizer } from './visualization';

// Utilities
export { randomId, mustGet, deepClone, isPromise, getNestedValue, setNestedValue } from './utilities';