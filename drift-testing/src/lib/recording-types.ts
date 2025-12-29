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
 * Recording Types
 * 
 * Types for service call recording and replay.
 */

/**
 * Recorded service call
 */
export interface RecordedCall {
  /** Service name */
  service: string;
  
  /** Method name */
  method: string;
  
  /** Arguments passed to the method */
  args: unknown[];
  
  /** Result returned (if successful) */
  result?: unknown;
  
  /** Error thrown (if failed) */
  error?: {
    message: string;
    stack?: string;
    name?: string;
  };
  
  /** Timestamp of the call (ms since epoch) */
  timestamp: number;
  
  /** Duration in milliseconds */
  duration?: number;
  
  /** Call sequence number */
  sequence: number;
}

/**
 * Recording metadata
 */
export interface RecordingMetadata {
  /** Recording format version */
  version: string;
  
  /** When the recording was created */
  timestamp: string;
  
  /** Run ID that was recorded */
  runId?: string;
  
  /** Graph ID that was recorded */
  graphId?: string;
  
  /** Total number of calls recorded */
  totalCalls: number;
  
  /** Total duration of recording */
  totalDuration: number;
  
  /** Services that were recorded */
  services: string[];
}

/**
 * Complete recording file format
 */
export interface Recording {
  /** Metadata about the recording */
  metadata: RecordingMetadata;
  
  /** Recorded service calls */
  calls: RecordedCall[];
}

/**
 * Recording options
 */
export interface RecordingOptions {
  /** Services to record (undefined = all) */
  services?: string[];
  
  /** Methods to exclude from recording */
  excludeMethods?: string[];
  
  /** Maximum number of calls to record */
  maxCalls?: number;
  
  /** Whether to record errors */
  recordErrors?: boolean;
  
  /** Whether to record call duration */
  recordDuration?: boolean;
}

/**
 * Replay options
 */
export interface ReplayOptions {
  /** Whether to validate call sequence matches */
  validateSequence?: boolean;
  
  /** Whether to validate arguments match */
  validateArgs?: boolean;
  
  /** Whether to throw on validation failures */
  throwOnMismatch?: boolean;
  
  /** Services to replay (undefined = all) */
  services?: string[];
}

/**
 * Replay validation result
 */
export interface ReplayValidation {
  /** Whether replay was valid */
  valid: boolean;
  
  /** Validation errors */
  errors: string[];
  
  /** Number of calls replayed */
  callsReplayed: number;
  
  /** Number of calls expected */
  callsExpected: number;
  
  /** Mismatched calls */
  mismatches?: Array<{
    expected: RecordedCall;
    actual: Partial<RecordedCall>;
    reason: string;
  }>;
}
