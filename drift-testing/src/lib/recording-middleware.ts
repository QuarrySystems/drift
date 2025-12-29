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
 * Recording Middleware
 * 
 * Middleware for recording service calls during execution.
 */

import type { Recording, RecordedCall, RecordingOptions, RecordingMetadata } from './recording-types';

/**
 * Service call recorder
 * 
 * Wraps services to record all method calls.
 */
export class ServiceRecorder {
  private calls: RecordedCall[] = [];
  private sequence = 0;
  private startTime = Date.now();
  private options: Required<RecordingOptions>;

  constructor(options: RecordingOptions = {}) {
    this.options = {
      services: options.services || [],
      excludeMethods: options.excludeMethods || [],
      maxCalls: options.maxCalls || Infinity,
      recordErrors: options.recordErrors ?? true,
      recordDuration: options.recordDuration ?? true
    };
  }

  /**
   * Wrap a service to record its calls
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
        // Skip excluded methods
        if (this.options.excludeMethods.includes(key)) {
          wrapped[key] = value.bind(service);
          continue;
        }

        // Wrap the method to record calls
        wrapped[key] = async (...args: unknown[]) => {
          // Check if we've hit max calls
          if (this.calls.length >= this.options.maxCalls) {
            return value.apply(service, args);
          }

          const callStart = Date.now();
          const sequence = this.sequence++;

          try {
            const result = await value.apply(service, args);
            
            this.recordCall({
              service: serviceName,
              method: key,
              args,
              result,
              timestamp: callStart,
              duration: this.options.recordDuration ? Date.now() - callStart : undefined,
              sequence
            });

            return result;
          } catch (error) {
            if (this.options.recordErrors) {
              this.recordCall({
                service: serviceName,
                method: key,
                args,
                error: {
                  message: error instanceof Error ? error.message : String(error),
                  stack: error instanceof Error ? error.stack : undefined,
                  name: error instanceof Error ? error.name : 'Error'
                },
                timestamp: callStart,
                duration: this.options.recordDuration ? Date.now() - callStart : undefined,
                sequence
              });
            }
            throw error;
          }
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
   * Record a call
   */
  private recordCall(call: RecordedCall): void {
    this.calls.push(call);
  }

  /**
   * Get the recording
   */
  getRecording(runId?: string, graphId?: string): Recording {
    const uniqueServices = [...new Set(this.calls.map(c => c.service))];
    const totalDuration = this.calls.reduce((sum, call) => sum + (call.duration || 0), 0);

    const metadata: RecordingMetadata = {
      version: '1.0.0',
      timestamp: new Date(this.startTime).toISOString(),
      runId,
      graphId,
      totalCalls: this.calls.length,
      totalDuration,
      services: uniqueServices
    };

    return {
      metadata,
      calls: this.calls
    };
  }

  /**
   * Get recorded calls
   */
  getCalls(): RecordedCall[] {
    return [...this.calls];
  }

  /**
   * Clear recorded calls
   */
  clear(): void {
    this.calls = [];
    this.sequence = 0;
    this.startTime = Date.now();
  }

  /**
   * Save recording to JSON string
   */
  toJSON(runId?: string, graphId?: string): string {
    return JSON.stringify(this.getRecording(runId, graphId), null, 2);
  }

  /**
   * Get call count
   */
  getCallCount(): number {
    return this.calls.length;
  }

  /**
   * Get calls for a specific service
   */
  getCallsForService(serviceName: string): RecordedCall[] {
    return this.calls.filter(call => call.service === serviceName);
  }

  /**
   * Get calls for a specific method
   */
  getCallsForMethod(serviceName: string, methodName: string): RecordedCall[] {
    return this.calls.filter(
      call => call.service === serviceName && call.method === methodName
    );
  }
}

/**
 * Create a service recorder
 * 
 * @param options - Recording options
 * @returns Service recorder instance
 * 
 * @example
 * ```typescript
 * const recorder = createRecorder();
 * 
 * const manager = createManager(graph, {
 *   services: recorder.wrapServices({
 *     secrets: mySecretsService,
 *     http: myHttpService
 *   })
 * });
 * 
 * await manager.start();
 * 
 * const recording = recorder.getRecording();
 * console.log(JSON.stringify(recording, null, 2));
 * ```
 */
export function createRecorder(options?: RecordingOptions): ServiceRecorder {
  return new ServiceRecorder(options);
}
