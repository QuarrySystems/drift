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
 * Drift Testing Utilities
 * 
 * Mock services and testing utilities for MCG workflows.
 */

// Mock base classes
export { MockService, MockBuilder, CallRecord, MockBehavior } from './lib/mock-base';

// Mock services
export { 
  mockSecrets, 
  MockSecretsBuilder, 
  SecretsService 
} from './lib/mock-secrets';

export { 
  mockHttp, 
  MockHttpBuilder, 
  HttpService,
  HttpRequestOptions,
  HttpResponse 
} from './lib/mock-http';

export {
  mockStore,
  MockStoreBuilder,
  StoreService
} from './lib/mock-store';

export {
  mockVectors,
  MockVectorsBuilder,
  VectorsService,
  VectorSearchResult,
  VectorQueryOptions,
  VectorInsertResult
} from './lib/mock-vectors';

// Recording and replay
export {
  Recording,
  RecordedCall,
  RecordingMetadata,
  RecordingOptions,
  ReplayOptions,
  ReplayValidation
} from './lib/recording-types';

export {
  ServiceRecorder,
  createRecorder
} from './lib/recording-middleware';

export {
  ServiceReplayer,
  createReplayer,
  loadRecording
} from './lib/replay-middleware';
