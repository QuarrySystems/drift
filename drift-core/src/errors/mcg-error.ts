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
 * MCG Error Types
 * 
 * Structured error types for MCG workflows with context and recovery information.
 */

/**
 * Error severity levels
 */
export enum ErrorSeverity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical'
}

/**
 * Base MCG error class
 */
export class MCGError extends Error {
  /** Error code for programmatic handling */
  code: string;

  /** Node ID where error occurred */
  nodeId?: string;

  /** Run ID where error occurred */
  runId?: string;

  /** Additional context about the error */
  context?: Record<string, unknown>;

  /** Original error that caused this error */
  cause?: Error;

  /** Whether this error can be recovered from */
  recoverable: boolean;

  /** Error severity */
  severity: ErrorSeverity;

  /** Timestamp when error occurred */
  timestamp: number;

  constructor(
    message: string,
    code: string,
    options: {
      nodeId?: string;
      runId?: string;
      context?: Record<string, unknown>;
      cause?: Error;
      recoverable?: boolean;
      severity?: ErrorSeverity;
    } = {}
  ) {
    super(message);
    this.name = 'MCGError';
    this.code = code;
    this.nodeId = options.nodeId;
    this.runId = options.runId;
    this.context = options.context;
    this.cause = options.cause;
    this.recoverable = options.recoverable ?? false;
    this.severity = options.severity ?? ErrorSeverity.MEDIUM;
    this.timestamp = Date.now();

    // Maintain proper stack trace
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, this.constructor);
    }
  }

  /**
   * Convert error to JSON for logging/reporting
   */
  toJSON(): Record<string, unknown> {
    return {
      name: this.name,
      message: this.message,
      code: this.code,
      nodeId: this.nodeId,
      runId: this.runId,
      context: this.context,
      cause: this.cause ? {
        name: this.cause.name,
        message: this.cause.message,
        stack: this.cause.stack
      } : undefined,
      recoverable: this.recoverable,
      severity: this.severity,
      timestamp: this.timestamp,
      stack: this.stack
    };
  }
}

/**
 * Node execution error
 */
export class NodeExecutionError extends MCGError {
  constructor(
    message: string,
    nodeId: string,
    options: {
      runId?: string;
      context?: Record<string, unknown>;
      cause?: Error;
      recoverable?: boolean;
    } = {}
  ) {
    super(message, 'NODE_EXECUTION_ERROR', {
      ...options,
      nodeId,
      severity: ErrorSeverity.HIGH
    });
    this.name = 'NodeExecutionError';
  }
}

/**
 * Service error
 */
export class ServiceError extends MCGError {
  /** Service name that failed */
  serviceName: string;

  /** Service method that failed */
  methodName?: string;

  constructor(
    message: string,
    serviceName: string,
    options: {
      methodName?: string;
      nodeId?: string;
      runId?: string;
      context?: Record<string, unknown>;
      cause?: Error;
      recoverable?: boolean;
    } = {}
  ) {
    super(message, 'SERVICE_ERROR', {
      ...options,
      severity: ErrorSeverity.HIGH,
      recoverable: options.recoverable ?? true // Service errors often recoverable
    });
    this.name = 'ServiceError';
    this.serviceName = serviceName;
    this.methodName = options.methodName;
  }

  override toJSON(): Record<string, unknown> {
    return {
      ...super.toJSON(),
      serviceName: this.serviceName,
      methodName: this.methodName
    };
  }
}

/**
 * Validation error
 */
export class ValidationError extends MCGError {
  /** Field that failed validation */
  field?: string;

  /** Validation errors */
  errors?: Array<{ field: string; message: string }>;

  constructor(
    message: string,
    options: {
      field?: string;
      errors?: Array<{ field: string; message: string }>;
      nodeId?: string;
      runId?: string;
      context?: Record<string, unknown>;
      cause?: Error;
    } = {}
  ) {
    super(message, 'VALIDATION_ERROR', {
      ...options,
      severity: ErrorSeverity.MEDIUM,
      recoverable: false // Validation errors require input changes
    });
    this.name = 'ValidationError';
    this.field = options.field;
    this.errors = options.errors;
  }

  override toJSON(): Record<string, unknown> {
    return {
      ...super.toJSON(),
      field: this.field,
      errors: this.errors
    };
  }
}

/**
 * Timeout error
 */
export class TimeoutError extends MCGError {
  /** Timeout duration in milliseconds */
  timeout: number;

  /** Elapsed time in milliseconds */
  elapsed: number;

  constructor(
    message: string,
    timeout: number,
    elapsed: number,
    options: {
      nodeId?: string;
      runId?: string;
      context?: Record<string, unknown>;
      cause?: Error;
    } = {}
  ) {
    super(message, 'TIMEOUT_ERROR', {
      ...options,
      severity: ErrorSeverity.HIGH,
      recoverable: true // Can retry with longer timeout
    });
    this.name = 'TimeoutError';
    this.timeout = timeout;
    this.elapsed = elapsed;
  }

  override toJSON(): Record<string, unknown> {
    return {
      ...super.toJSON(),
      timeout: this.timeout,
      elapsed: this.elapsed
    };
  }
}

/**
 * Cycle detection error
 */
export class CycleDetectionError extends MCGError {
  /** Nodes involved in the cycle */
  cycle: string[];

  constructor(
    message: string,
    cycle: string[],
    options: {
      runId?: string;
      context?: Record<string, unknown>;
    } = {}
  ) {
    super(message, 'CYCLE_DETECTION_ERROR', {
      ...options,
      severity: ErrorSeverity.CRITICAL,
      recoverable: false // Graph structure issue
    });
    this.name = 'CycleDetectionError';
    this.cycle = cycle;
  }

  override toJSON(): Record<string, unknown> {
    return {
      ...super.toJSON(),
      cycle: this.cycle
    };
  }
}

/**
 * Configuration error
 */
export class ConfigurationError extends MCGError {
  /** Configuration key that is invalid */
  configKey?: string;

  constructor(
    message: string,
    options: {
      configKey?: string;
      nodeId?: string;
      runId?: string;
      context?: Record<string, unknown>;
      cause?: Error;
    } = {}
  ) {
    super(message, 'CONFIGURATION_ERROR', {
      ...options,
      severity: ErrorSeverity.HIGH,
      recoverable: false // Requires configuration fix
    });
    this.name = 'ConfigurationError';
    this.configKey = options.configKey;
  }

  override toJSON(): Record<string, unknown> {
    return {
      ...super.toJSON(),
      configKey: this.configKey
    };
  }
}

/**
 * Resource error (memory, disk, etc.)
 */
export class ResourceError extends MCGError {
  /** Resource type that failed */
  resourceType: string;

  /** Resource limit */
  limit?: number;

  /** Current usage */
  usage?: number;

  constructor(
    message: string,
    resourceType: string,
    options: {
      limit?: number;
      usage?: number;
      nodeId?: string;
      runId?: string;
      context?: Record<string, unknown>;
      cause?: Error;
    } = {}
  ) {
    super(message, 'RESOURCE_ERROR', {
      ...options,
      severity: ErrorSeverity.CRITICAL,
      recoverable: true // May recover with resource cleanup
    });
    this.name = 'ResourceError';
    this.resourceType = resourceType;
    this.limit = options.limit;
    this.usage = options.usage;
  }

  override toJSON(): Record<string, unknown> {
    return {
      ...super.toJSON(),
      resourceType: this.resourceType,
      limit: this.limit,
      usage: this.usage
    };
  }
}

/**
 * Check if an error is an MCG error
 */
export function isMCGError(error: unknown): error is MCGError {
  return error instanceof MCGError;
}

/**
 * Wrap a generic error in an MCG error
 */
export function wrapError(
  error: unknown,
  options: {
    code?: string;
    nodeId?: string;
    runId?: string;
    context?: Record<string, unknown>;
    recoverable?: boolean;
  } = {}
): MCGError {
  if (isMCGError(error)) {
    return error;
  }

  const message = error instanceof Error ? error.message : String(error);
  const cause = error instanceof Error ? error : undefined;

  return new MCGError(message, options.code || 'UNKNOWN_ERROR', {
    ...options,
    cause
  });
}
