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
 * Mock Service Base
 * 
 * Base classes and utilities for creating mock services for testing.
 */

/**
 * Call record for tracking method invocations
 */
export interface CallRecord {
  /** Method name that was called */
  method: string;
  
  /** Arguments passed to the method */
  args: unknown[];
  
  /** Timestamp of the call */
  timestamp: number;
  
  /** Result returned (if completed) */
  result?: unknown;
  
  /** Error thrown (if failed) */
  error?: Error;
}

/**
 * Mock behavior configuration
 */
export interface MockBehavior<TResult = unknown> {
  /** Return value or factory function */
  returns?: TResult | ((...args: unknown[]) => TResult);
  
  /** Error to throw */
  throws?: Error | string;
  
  /** Delay in milliseconds before resolving */
  delay?: number;
  
  /** Number of times this behavior applies (undefined = infinite) */
  times?: number;
}

/**
 * Base class for mock services
 */
export class MockService {
  protected calls: CallRecord[] = [];
  protected behaviors = new Map<string, MockBehavior[]>();

  /**
   * Record a method call
   */
  protected recordCall(method: string, args: unknown[], result?: unknown, error?: Error): void {
    this.calls.push({
      method,
      args,
      timestamp: Date.now(),
      result,
      error
    });
  }

  /**
   * Get all recorded calls
   */
  getCalls(): CallRecord[] {
    return [...this.calls];
  }

  /**
   * Get calls for a specific method
   */
  getCallsFor(method: string): CallRecord[] {
    return this.calls.filter(call => call.method === method);
  }

  /**
   * Get call count for a specific method
   */
  getCallCount(method: string): number {
    return this.getCallsFor(method).length;
  }

  /**
   * Check if a method was called
   */
  wasCalled(method: string): boolean {
    return this.getCallCount(method) > 0;
  }

  /**
   * Check if a method was called with specific arguments
   */
  wasCalledWith(method: string, ...args: unknown[]): boolean {
    return this.calls.some(call => 
      call.method === method &&
      this.argsMatch(call.args, args)
    );
  }

  /**
   * Clear all recorded calls
   */
  clearCalls(): void {
    this.calls = [];
  }

  /**
   * Reset all behaviors
   */
  resetBehaviors(): void {
    this.behaviors.clear();
  }

  /**
   * Reset both calls and behaviors
   */
  reset(): void {
    this.clearCalls();
    this.resetBehaviors();
  }

  /**
   * Set behavior for a method
   */
  protected setBehavior(method: string, behavior: MockBehavior): void {
    if (!this.behaviors.has(method)) {
      this.behaviors.set(method, []);
    }
    const behaviors = this.behaviors.get(method);
    if (behaviors) {
      behaviors.push(behavior);
    }
  }

  /**
   * Get next behavior for a method
   */
  protected getBehavior(method: string): MockBehavior | undefined {
    const behaviors = this.behaviors.get(method);
    if (!behaviors || behaviors.length === 0) {
      return undefined;
    }

    const behavior = behaviors[0];
    
    // Decrement times counter
    if (behavior.times !== undefined) {
      behavior.times--;
      if (behavior.times <= 0) {
        behaviors.shift();
      }
    }

    return behavior;
  }

  /**
   * Execute a mock method with configured behavior
   */
  protected async executeMock<TResult>(
    method: string,
    args: unknown[],
    defaultResult?: TResult
  ): Promise<TResult> {
    const behavior = this.getBehavior(method);

    // Apply delay if configured
    if (behavior?.delay) {
      await new Promise(resolve => setTimeout(resolve, behavior.delay));
    }

    // Throw error if configured
    if (behavior?.throws) {
      const error = typeof behavior.throws === 'string' 
        ? new Error(behavior.throws)
        : behavior.throws;
      this.recordCall(method, args, undefined, error);
      throw error;
    }

    // Return configured result
    let result: TResult;
    if (behavior?.returns !== undefined) {
      result = typeof behavior.returns === 'function'
        ? (behavior.returns as (...args: unknown[]) => TResult)(...args)
        : behavior.returns as TResult;
    } else {
      result = defaultResult as TResult;
    }

    this.recordCall(method, args, result);
    return result;
  }

  /**
   * Check if arguments match
   */
  private argsMatch(actual: unknown[], expected: unknown[]): boolean {
    if (actual.length !== expected.length) {
      return false;
    }

    return actual.every((arg, i) => {
      const exp = expected[i];
      
      // Deep equality check
      if (typeof arg === 'object' && typeof exp === 'object') {
        return JSON.stringify(arg) === JSON.stringify(exp);
      }
      
      return arg === exp;
    });
  }
}

/**
 * Fluent mock builder base class
 */
export class MockBuilder<T> {
  protected mockInstance: T;
  protected mockService: MockService;

  constructor(mockInstance: T, mockService: MockService) {
    this.mockInstance = mockInstance;
    this.mockService = mockService;
  }

  /**
   * Get the mock instance
   */
  build(): T {
    return this.mockInstance;
  }

  /**
   * Get call records
   */
  getCalls(): CallRecord[] {
    return this.mockService.getCalls();
  }

  /**
   * Get calls for a specific method
   */
  getCallsFor(method: string): CallRecord[] {
    return this.mockService.getCallsFor(method);
  }

  /**
   * Check if a method was called
   */
  wasCalled(method: string): boolean {
    return this.mockService.wasCalled(method);
  }

  /**
   * Check if a method was called with specific arguments
   */
  wasCalledWith(method: string, ...args: unknown[]): boolean {
    return this.mockService.wasCalledWith(method, ...args);
  }

  /**
   * Reset the mock
   */
  reset(): this {
    this.mockService.reset();
    return this;
  }

  /**
   * Set behavior for a method (protected helper for subclasses)
   */
  protected setBehavior(method: string, behavior: MockBehavior): void {
    (this.mockService as any).setBehavior(method, behavior);
  }
}
