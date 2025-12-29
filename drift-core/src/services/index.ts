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
 * Service Utilities
 * 
 * Exports service validation and contract utilities.
 */

export {
  validateService,
  hasCapability,
  checkVersionCompatibility,
  createServiceValidator,
} from './service-validator';

export {
  SecretsService,
  SecretsContract,
  HttpService,
  HttpContract,
} from './contracts';

export {
  isServiceFactory,
  isServiceDefinition,
  normalizeServiceEntry,
  mergeServices,
  resolveServicesForRun,
  validateRequiredServices,
  getServiceScope,
  isServiceRequired,
  defineService,
} from './service-injector';
