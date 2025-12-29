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
 * Queue Adapter Contract
 * 
 * Defines the interface for queue adapters that enable distributed
 * graph execution across multiple workers.
 * 
 * @packageDocumentation
 */

// ============================================================================
// Job Types
// ============================================================================

/**
 * Job status in the queue
 */
export type JobStatus = 
  | 'waiting'
  | 'active'
  | 'completed'
  | 'failed'
  | 'delayed';

/**
 * Job definition for queue
 */
export interface QueueJob<TPayload = unknown> {
  /** Unique job identifier */
  id: string;
  
  /** Job name/type */
  name: string;
  
  /** Job payload data */
  payload: TPayload;
  
  /** Job priority (lower = higher priority) */
  priority?: number;
  
  /** Delay before processing (ms) */
  delay?: number;
  
  /** Number of retry attempts */
  attempts?: number;
  
  /** Backoff strategy for retries */
  backoff?: {
    type: 'fixed' | 'exponential';
    delay: number;
  };
  
  /** Job timeout (ms) */
  timeout?: number;
  
  /** Remove job data after completion (true or max age in ms) */
  removeOnComplete?: boolean | number;
  
  /** Remove job data after failure (true or max age in ms) */
  removeOnFail?: boolean | number;
}

/**
 * Job result from queue
 */
export interface QueueJobResult<TPayload = unknown, TResult = unknown> {
  /** Job identifier */
  id: string;
  
  /** Job name/type */
  name: string;
  
  /** Original job payload */
  payload: TPayload;
  
  /** Current job status */
  status: JobStatus;
  
  /** Job result (if completed) */
  result?: TResult;
  
  /** Error details (if failed) */
  error?: {
    message: string;
    stack?: string;
  };
  
  /** Number of attempts made */
  attemptsMade: number;
  
  /** Timestamp when processing started */
  processedOn?: number;
  
  /** Timestamp when job finished */
  finishedOn?: number;
}

// ============================================================================
// Worker Types
// ============================================================================

/**
 * Job processor function
 */
export type JobProcessor<TPayload = unknown, TResult = unknown> = (
  job: QueueJobResult<TPayload, unknown>
) => Promise<TResult>;

/**
 * Worker options
 */
export interface WorkerOptions {
  /** Number of concurrent jobs to process */
  concurrency?: number;
  
  /** Rate limiter configuration */
  limiter?: {
    /** Maximum jobs per duration */
    max: number;
    /** Duration window (ms) */
    duration: number;
  };
}

// ============================================================================
// Queue Adapter Interface
// ============================================================================

/**
 * Queue adapter interface.
 * 
 * Single interface with optional capabilities.
 * Not all queue implementations support all features.
 * 
 * @example
 * ```typescript
 * const adapter = createBullMQAdapter({ connection });
 * 
 * // Enqueue a job
 * const jobId = await adapter.enqueue('my-queue', {
 *   id: crypto.randomUUID(),
 *   name: 'process-data',
 *   payload: { docId: '123' },
 * });
 * 
 * // Check job status
 * const result = await adapter.getJob('my-queue', jobId);
 * ```
 */
export interface QueueAdapter {
  /** Adapter name (e.g., 'bullmq', 'sqs') */
  name: string;
  
  // === Required capabilities ===
  
  /**
   * Add a job to the queue.
   * 
   * @param queueName - Name of the queue
   * @param job - Job definition
   * @returns Job ID
   */
  enqueue<TPayload>(
    queueName: string,
    job: QueueJob<TPayload>
  ): Promise<string>;
  
  /**
   * Get job status and result.
   * 
   * @param queueName - Name of the queue
   * @param jobId - Job identifier
   * @returns Job result or null if not found
   */
  getJob<TPayload = unknown, TResult = unknown>(
    queueName: string,
    jobId: string
  ): Promise<QueueJobResult<TPayload, TResult> | null>;
  
  /**
   * Cancel/remove a job.
   * 
   * @param queueName - Name of the queue
   * @param jobId - Job identifier
   * @returns true if job was cancelled
   */
  cancelJob(queueName: string, jobId: string): Promise<boolean>;
  
  // === Optional capabilities ===
  
  /**
   * Wait for job completion (with timeout).
   * Not all queue implementations support this.
   * 
   * @param queueName - Name of the queue
   * @param jobId - Job identifier
   * @param timeoutMs - Timeout in milliseconds
   * @returns Job result
   */
  waitForJob?<TPayload = unknown, TResult = unknown>(
    queueName: string,
    jobId: string,
    timeoutMs?: number
  ): Promise<QueueJobResult<TPayload, TResult>>;
  
  /**
   * Start processing jobs from a queue (worker mode).
   * Not all queue implementations support in-process workers.
   * 
   * @param queueName - Name of the queue
   * @param processor - Job processor function
   * @param options - Worker options
   */
  process?<TPayload = unknown, TResult = unknown>(
    queueName: string,
    processor: JobProcessor<TPayload, TResult>,
    options?: WorkerOptions
  ): void;
  
  /**
   * Pause a queue (optional).
   * 
   * @param queueName - Name of the queue
   */
  pauseQueue?(queueName: string): Promise<void>;
  
  /**
   * Resume a queue (optional).
   * 
   * @param queueName - Name of the queue
   */
  resumeQueue?(queueName: string): Promise<void>;
  
  /**
   * Close connections and stop workers.
   */
  close?(): Promise<void>;
}
