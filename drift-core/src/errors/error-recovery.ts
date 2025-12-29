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
 * Error Recovery Strategies
 * 
 * Retry logic, exponential backoff, and circuit breaker patterns for error recovery.
 */

import { MCGError, ServiceError, TimeoutError } from './mcg-error';

/**
 * Retry strategy options
 */
export interface RetryOptions {
  /** Maximum number of retry attempts */
  maxAttempts?: number;

  /** Initial delay in milliseconds */
  initialDelay?: number;

  /** Maximum delay in milliseconds */
  maxDelay?: number;

  /** Backoff multiplier */
  backoffMultiplier?: number;

  /** Whether to use exponential backoff */
  exponentialBackoff?: boolean;

  /** Jitter factor (0-1) to randomize delays */
  jitter?: number;

  /** Predicate to determine if error is retryable */
  shouldRetry?: (error: unknown, attempt: number) => boolean;

  /** Callback on retry */
  onRetry?: (error: unknown, attempt: number, delay: number) => void;
}

/**
 * Retry result
 */
export interface RetryResult<T> {
  /** Result value if successful */
  value?: T;

  /** Final error if all retries failed */
  error?: unknown;

  /** Number of attempts made */
  attempts: number;

  /** Whether retry succeeded */
  success: boolean;

  /** Total time spent retrying */
  totalTime: number;
}

/**
 * Default retry predicate - retries on recoverable errors
 */
function defaultShouldRetry(error: unknown, attempt: number): boolean {
  // Don't retry if max attempts reached
  if (attempt >= 3) {
    return false;
  }

  // Retry on recoverable MCG errors
  if (error instanceof MCGError) {
    return error.recoverable;
  }

  // Retry on network/timeout errors
  if (error instanceof Error) {
    const message = error.message.toLowerCase();
    return (
      message.includes('timeout') ||
      message.includes('network') ||
      message.includes('econnrefused') ||
      message.includes('enotfound')
    );
  }

  return false;
}

/**
 * Calculate delay with exponential backoff and jitter
 */
function calculateDelay(
  attempt: number,
  options: Required<RetryOptions>
): number {
  let delay = options.initialDelay;

  if (options.exponentialBackoff) {
    delay = options.initialDelay * Math.pow(options.backoffMultiplier, attempt);
  }

  // Apply max delay cap
  delay = Math.min(delay, options.maxDelay);

  // Apply jitter
  if (options.jitter > 0) {
    const jitterAmount = delay * options.jitter;
    delay = delay - jitterAmount + Math.random() * jitterAmount * 2;
  }

  return Math.floor(delay);
}

/**
 * Retry a function with exponential backoff
 */
export async function retry<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {}
): Promise<RetryResult<T>> {
  const opts: Required<RetryOptions> = {
    maxAttempts: options.maxAttempts ?? 3,
    initialDelay: options.initialDelay ?? 1000,
    maxDelay: options.maxDelay ?? 30000,
    backoffMultiplier: options.backoffMultiplier ?? 2,
    exponentialBackoff: options.exponentialBackoff ?? true,
    jitter: options.jitter ?? 0.1,
    shouldRetry: options.shouldRetry ?? defaultShouldRetry,
    onRetry: options.onRetry ?? (() => { /* no-op */ })
  };

  const startTime = Date.now();
  let lastError: unknown;
  let attempt = 0;

  while (attempt < opts.maxAttempts) {
    try {
      const value = await fn();
      return {
        value,
        success: true,
        attempts: attempt + 1,
        totalTime: Date.now() - startTime
      };
    } catch (error) {
      lastError = error;
      attempt++;

      // Check if we should retry
      if (attempt >= opts.maxAttempts || !opts.shouldRetry(error, attempt)) {
        break;
      }

      // Calculate delay and wait
      const delay = calculateDelay(attempt - 1, opts);
      opts.onRetry(error, attempt, delay);

      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }

  return {
    error: lastError,
    success: false,
    attempts: attempt,
    totalTime: Date.now() - startTime
  };
}

/**
 * Retry with specific error types
 */
export async function retryOnError<T>(
  fn: () => Promise<T>,
  errorTypes: Array<new (...args: unknown[]) => Error>,
  options: RetryOptions = {}
): Promise<RetryResult<T>> {
  return retry(fn, {
    ...options,
    shouldRetry: (error, attempt) => {
      if (attempt >= (options.maxAttempts ?? 3)) {
        return false;
      }
      return errorTypes.some(ErrorType => error instanceof ErrorType);
    }
  });
}

/**
 * Circuit breaker states
 */
export enum CircuitState {
  CLOSED = 'closed',     // Normal operation
  OPEN = 'open',         // Failing, reject requests
  HALF_OPEN = 'half_open' // Testing if service recovered
}

/**
 * Circuit breaker options
 */
export interface CircuitBreakerOptions {
  /** Failure threshold to open circuit */
  failureThreshold?: number;

  /** Success threshold to close circuit */
  successThreshold?: number;

  /** Timeout in milliseconds before trying half-open */
  timeout?: number;

  /** Rolling window size for failure tracking */
  windowSize?: number;

  /** Callback when circuit opens */
  onOpen?: () => void;

  /** Callback when circuit closes */
  onClose?: () => void;

  /** Callback when circuit half-opens */
  onHalfOpen?: () => void;
}

/**
 * Circuit breaker for preventing cascading failures
 */
export class CircuitBreaker {
  private state: CircuitState = CircuitState.CLOSED;
  private failures: number[] = [];
  private successes = 0;
  private nextAttempt = 0;
  private options: Required<CircuitBreakerOptions>;

  constructor(options: CircuitBreakerOptions = {}) {
    this.options = {
      failureThreshold: options.failureThreshold ?? 5,
      successThreshold: options.successThreshold ?? 2,
      timeout: options.timeout ?? 60000,
      windowSize: options.windowSize ?? 10,
      onOpen: options.onOpen ?? (() => { /* no-op */ }),
      onClose: options.onClose ?? (() => { /* no-op */ }),
      onHalfOpen: options.onHalfOpen ?? (() => { /* no-op */ })
    };
  }

  /**
   * Execute function with circuit breaker protection
   */
  async execute<T>(fn: () => Promise<T>): Promise<T> {
    // Check if circuit is open
    if (this.state === CircuitState.OPEN) {
      if (Date.now() < this.nextAttempt) {
        throw new ServiceError(
          'Circuit breaker is open',
          'circuit-breaker',
          {
            context: {
              state: this.state,
              failures: this.failures.length,
              nextAttempt: this.nextAttempt
            },
            recoverable: true
          }
        );
      }
      // Try half-open
      this.state = CircuitState.HALF_OPEN;
      this.successes = 0;
      this.options.onHalfOpen();
    }

    try {
      const result = await fn();
      this.onSuccess();
      return result;
    } catch (error) {
      this.onFailure();
      throw error;
    }
  }

  /**
   * Handle successful execution
   */
  private onSuccess(): void {
    this.failures = [];

    if (this.state === CircuitState.HALF_OPEN) {
      this.successes++;
      if (this.successes >= this.options.successThreshold) {
        this.state = CircuitState.CLOSED;
        this.successes = 0;
        this.options.onClose();
      }
    }
  }

  /**
   * Handle failed execution
   */
  private onFailure(): void {
    const now = Date.now();
    this.failures.push(now);

    // Remove old failures outside window
    const windowStart = now - this.options.timeout;
    this.failures = this.failures.filter(t => t > windowStart);

    // Keep only recent failures
    if (this.failures.length > this.options.windowSize) {
      this.failures = this.failures.slice(-this.options.windowSize);
    }

    // Check if we should open circuit
    if (
      this.state === CircuitState.CLOSED &&
      this.failures.length >= this.options.failureThreshold
    ) {
      this.state = CircuitState.OPEN;
      this.nextAttempt = now + this.options.timeout;
      this.options.onOpen();
    } else if (this.state === CircuitState.HALF_OPEN) {
      // Failed during half-open, go back to open
      this.state = CircuitState.OPEN;
      this.nextAttempt = now + this.options.timeout;
      this.successes = 0;
      this.options.onOpen();
    }
  }

  /**
   * Get current circuit state
   */
  getState(): CircuitState {
    return this.state;
  }

  /**
   * Get failure count
   */
  getFailureCount(): number {
    return this.failures.length;
  }

  /**
   * Reset circuit breaker
   */
  reset(): void {
    this.state = CircuitState.CLOSED;
    this.failures = [];
    this.successes = 0;
    this.nextAttempt = 0;
  }
}

/**
 * Fallback options
 */
export interface FallbackOptions<T> {
  /** Fallback value or function */
  fallback: T | (() => T | Promise<T>);

  /** Predicate to determine if fallback should be used */
  shouldFallback?: (error: unknown) => boolean;

  /** Callback when fallback is used */
  onFallback?: (error: unknown) => void;
}

/**
 * Execute with fallback on error
 */
export async function withFallback<T>(
  fn: () => Promise<T>,
  options: FallbackOptions<T>
): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    const shouldFallback = options.shouldFallback?.(error) ?? true;

    if (shouldFallback) {
      options.onFallback?.(error);

      if (typeof options.fallback === 'function') {
        return await (options.fallback as () => T | Promise<T>)();
      }
      return options.fallback;
    }

    throw error;
  }
}

/**
 * Execute with timeout and error handling
 */
export async function executeWithTimeout<T>(
  fn: () => Promise<T>,
  timeoutMs: number,
  options: {
    onTimeout?: () => void;
    timeoutError?: Error;
  } = {}
): Promise<T> {
  return Promise.race([
    fn(),
    new Promise<T>((_, reject) => {
      setTimeout(() => {
        options.onTimeout?.();
        reject(
          options.timeoutError ||
          new TimeoutError(
            `Operation timed out after ${timeoutMs}ms`,
            timeoutMs,
            timeoutMs
          )
        );
      }, timeoutMs);
    })
  ]);
}

/**
 * Combine retry with circuit breaker
 */
export async function retryWithCircuitBreaker<T>(
  fn: () => Promise<T>,
  circuitBreaker: CircuitBreaker,
  retryOptions: RetryOptions = {}
): Promise<RetryResult<T>> {
  return retry(
    () => circuitBreaker.execute(fn),
    retryOptions
  );
}
