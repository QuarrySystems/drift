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
 * Replay Middleware
 * 
 * Middleware for replaying recorded service calls.
 */

import type { Recording, RecordedCall, ReplayOptions, ReplayValidation } from './recording-types';

/**
 * Service call replayer
 * 
 * Wraps services to replay recorded calls instead of executing them.
 */
export class ServiceReplayer {
  private recording: Recording;
  private callIndex = 0;
  private options: Required<ReplayOptions>;
  private validationErrors: string[] = [];
  private mismatches: ReplayValidation['mismatches'] = [];

  constructor(recording: Recording, options: ReplayOptions = {}) {
    this.recording = recording;
    this.options = {
      validateSequence: options.validateSequence ?? true,
      validateArgs: options.validateArgs ?? true,
      throwOnMismatch: options.throwOnMismatch ?? false,
      services: options.services || []
    };
  }

  /**
   * Wrap a service to replay its calls
   */
  wrapService<T>(serviceName: string, service: T): T {
    // If specific services are configured and this isn't one of them, return as-is
    if (this.options.services.length > 0 && !this.options.services.includes(serviceName)) {
      return service;
    }

    const wrapped: any = {};
    
    // Get all property names including from prototype chain
    const allKeys = new Set<string>();
    let obj = service;
    while (obj && obj !== Object.prototype) {
      Object.getOwnPropertyNames(obj).forEach(key => allKeys.add(key));
      obj = Object.getPrototypeOf(obj);
    }

    for (const key of allKeys) {
      if (key === 'constructor') continue;
      
      const value = (service as any)[key];
      
      if (typeof value === 'function') {
        // Wrap the method to replay calls
        wrapped[key] = async (...args: unknown[]) => {
          const recordedCall = this.getNextCall(serviceName, key);

          if (!recordedCall) {
            const error = `No recorded call found for ${serviceName}.${key}`;
            this.validationErrors.push(error);
            
            if (this.options.throwOnMismatch) {
              throw new Error(error);
            }
            
            // Fall back to actual service call
            return value.apply(service, args);
          }

          // Validate arguments if enabled
          if (this.options.validateArgs) {
            const argsMatch = this.compareArgs(args, recordedCall.args);
            if (!argsMatch) {
              const error = `Arguments mismatch for ${serviceName}.${key}`;
              this.validationErrors.push(error);
              if (this.mismatches) {
                this.mismatches.push({
                  expected: recordedCall,
                  actual: { service: serviceName, method: key, args },
                  reason: 'Arguments do not match'
                });
              }

              if (this.options.throwOnMismatch) {
                throw new Error(
                  `${error}\nExpected: ${JSON.stringify(recordedCall.args)}\nActual: ${JSON.stringify(args)}`
                );
              }
            }
          }

          // Return recorded result or throw recorded error
          if (recordedCall.error) {
            const error = new Error(recordedCall.error.message);
            error.name = recordedCall.error.name || 'Error';
            if (recordedCall.error.stack) {
              error.stack = recordedCall.error.stack;
            }
            throw error;
          }

          return recordedCall.result;
        };
      } else {
        wrapped[key] = value;
      }
    }

    return wrapped as T;
  }

  /**
   * Wrap multiple services
   */
  wrapServices(services: Record<string, unknown>): Record<string, unknown> {
    const wrapped: Record<string, unknown> = {};
    
    for (const [name, service] of Object.entries(services)) {
      if (typeof service === 'object' && service !== null) {
        wrapped[name] = this.wrapService(name, service as Record<string, unknown>);
      } else {
        wrapped[name] = service;
      }
    }

    return wrapped;
  }

  /**
   * Get the next recorded call
   */
  private getNextCall(serviceName: string, methodName: string): RecordedCall | undefined {
    if (this.callIndex >= this.recording.calls.length) {
      return undefined;
    }

    const call = this.recording.calls[this.callIndex];

    // Validate sequence if enabled
    if (this.options.validateSequence) {
      if (call.service !== serviceName || call.method !== methodName) {
        const error = `Call sequence mismatch at index ${this.callIndex}: expected ${call.service}.${call.method}, got ${serviceName}.${methodName}`;
        this.validationErrors.push(error);
        
        if (this.options.throwOnMismatch) {
          throw new Error(error);
        }
        
        // Try to find the call in the recording
        const foundCall = this.recording.calls.find(
          (c, i) => i >= this.callIndex && c.service === serviceName && c.method === methodName
        );
        
        if (foundCall) {
          this.callIndex = this.recording.calls.indexOf(foundCall) + 1;
          return foundCall;
        }
        
        return undefined;
      }
    }

    this.callIndex++;
    return call;
  }

  /**
   * Compare arguments for equality
   */
  private compareArgs(actual: unknown[], expected: unknown[]): boolean {
    if (actual.length !== expected.length) {
      return false;
    }

    return actual.every((arg, i) => {
      const exp = expected[i];
      
      // Deep equality check using JSON
      try {
        return JSON.stringify(arg) === JSON.stringify(exp);
      } catch {
        // If serialization fails, use reference equality
        return arg === exp;
      }
    });
  }

  /**
   * Get validation results
   */
  getValidation(): ReplayValidation {
    return {
      valid: this.validationErrors.length === 0,
      errors: this.validationErrors,
      callsReplayed: this.callIndex,
      callsExpected: this.recording.calls.length,
      mismatches: this.mismatches && this.mismatches.length > 0 ? this.mismatches : undefined
    };
  }

  /**
   * Reset replay state
   */
  reset(): void {
    this.callIndex = 0;
    this.validationErrors = [];
    this.mismatches = [];
  }

  /**
   * Get current call index
   */
  getCurrentIndex(): number {
    return this.callIndex;
  }

  /**
   * Get total calls in recording
   */
  getTotalCalls(): number {
    return this.recording.calls.length;
  }

  /**
   * Check if all calls have been replayed
   */
  isComplete(): boolean {
    return this.callIndex >= this.recording.calls.length;
  }

  /**
   * Get recording metadata
   */
  getMetadata(): Recording['metadata'] {
    return this.recording.metadata;
  }
}

/**
 * Create a service replayer from a recording
 * 
 * @param recording - Recording to replay
 * @param options - Replay options
 * @returns Service replayer instance
 * 
 * @example
 * ```typescript
 * const recording = JSON.parse(fs.readFileSync('recording.json', 'utf-8'));
 * const replayer = createReplayer(recording);
 * 
 * const manager = createManager(graph, {
 *   services: replayer.wrapServices({
 *     secrets: mySecretsService,
 *     http: myHttpService
 *   })
 * });
 * 
 * await manager.start();
 * 
 * const validation = replayer.getValidation();
 * expect(validation.valid).toBe(true);
 * ```
 */
export function createReplayer(recording: Recording, options?: ReplayOptions): ServiceReplayer {
  return new ServiceReplayer(recording, options);
}

/**
 * Load a recording from JSON string
 */
export function loadRecording(json: string): Recording {
  return JSON.parse(json) as Recording;
}
