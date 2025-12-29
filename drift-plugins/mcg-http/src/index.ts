import { Ctx, NodeDef, propose, Plugin, NodeHandler } from "@quarry-systems/drift-core";

// ============================================================================
// Types and Interfaces
// ============================================================================

type AnyCtx = Ctx<any, any>;

export type HttpMethod = "GET" | "POST" | "PUT" | "DELETE" | "PATCH" | "HEAD" | "OPTIONS";

export interface HttpRequestConfig {
  /** Target URL (can include template variables like ${ctx.data.userId}) */
  url: string;
  
  /** HTTP method (default: GET) */
  method?: HttpMethod;
  
  /** Request headers */
  headers?: Record<string, string>;
  
  /** Query parameters to append to URL */
  queryParams?: Record<string, string | number | boolean>;
  
  /** Request body (for POST, PUT, PATCH) */
  body?: unknown;
  
  /** Path into ctx to extract body, e.g. "data.payload" or "injected.request" */
  bodyFromPath?: string;
  
  /** Timeout in milliseconds (default: 30000) */
  timeoutMs?: number;
  
  /** Number of retry attempts on failure (default: 0) */
  retries?: number;
  
  /** Delay between retries in ms (default: 1000) */
  retryDelayMs?: number;
  
  /** Retry only on specific status codes */
  retryOnStatus?: number[];
  
  /** Transform request before sending */
  transformRequest?: (body: unknown, ctx: AnyCtx) => unknown;
  
  /** Transform response after receiving */
  transformResponse?: (body: unknown, ctx: AnyCtx) => unknown;
  
  /** Validate response (throw error if validation fails) */
  validateResponse?: (response: HttpResponse, ctx: AnyCtx) => boolean | string;
  
  /** Store response at custom path (default: data.http.${nodeId}.response) */
  responseStorePath?: string;
  
  /** Include credentials (cookies) in request */
  credentials?: "omit" | "same-origin" | "include";
  
  /** Follow redirects (default: true) */
  redirect?: "follow" | "error" | "manual";
}

export interface HttpResponse {
  status: number;
  ok: boolean;
  statusText: string;
  headers: Record<string, string>;
  body: unknown;
}

export interface HttpError {
  message: string;
  code?: string;
  status?: number;
  response?: HttpResponse;
}

type HttpNode = NodeDef<AnyCtx> & {
  meta?: {
    http?: HttpRequestConfig;
  } & Record<string, unknown>;
};

// ============================================================================
// Utility Functions
// ============================================================================

/**
 * Resolve template variables in a string using context data
 * Example: "${ctx.data.userId}" -> "123"
 */
function resolveTemplate(template: string, ctx: AnyCtx): string {
  return template.replace(/\$\{([^}]+)\}/g, (_, path) => {
    const value = getNestedValue(ctx, path.trim());
    return value != null ? String(value) : "";
  });
}

/**
 * Get nested value from object using dot notation
 * Example: getNestedValue(ctx, "data.user.id")
 */
function getNestedValue(obj: any, path: string): unknown {
  const segments = path.split(".");
  let current = obj;
  for (const seg of segments) {
    if (current == null) return undefined;
    current = current[seg];
  }
  return current;
}

/**
 * Build URL with query parameters
 */
function buildUrl(baseUrl: string, queryParams?: Record<string, string | number | boolean>): string {
  if (!queryParams || Object.keys(queryParams).length === 0) {
    return baseUrl;
  }
  
  const url = new URL(baseUrl);
  Object.entries(queryParams).forEach(([key, value]) => {
    url.searchParams.append(key, String(value));
  });
  
  return url.toString();
}

/**
 * Sleep for specified milliseconds
 */
function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Execute HTTP request with timeout
 */
async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  
  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    return response;
  } catch (err) {
    clearTimeout(timeoutId);
    if ((err as Error).name === "AbortError") {
      throw new Error(`Request timeout after ${timeoutMs}ms`);
    }
    throw err;
  }
}

/**
 * Parse response body based on content type
 */
async function parseResponseBody(response: Response): Promise<unknown> {
  const contentType = response.headers.get("content-type") || "";
  
  if (contentType.includes("application/json")) {
    const text = await response.text();
    return text ? JSON.parse(text) : null;
  }
  
  if (contentType.includes("text/")) {
    return await response.text();
  }
  
  if (contentType.includes("application/octet-stream") || contentType.includes("image/")) {
    return await response.blob();
  }
  
  // Default: try JSON, fallback to text
  const text = await response.text();
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return text;
  }
}

// ============================================================================
// HTTP Node Handler
// ============================================================================

const httpnode: NodeHandler<AnyCtx, HttpNode> = async ({ 
  ctx, 
  node, 
  runId, 
  step 
}: {
  ctx: AnyCtx;
  node: HttpNode;
  runId: string;
  step: number;
}) => {
  const http = node.meta?.http;
  if (!http || !http.url) {
    throw new Error(`httpnode '${node.id}' is missing meta.http.url`);
  }

  // Check if fetch is available
  if (typeof globalThis.fetch !== "function") {
    throw new Error("fetch is not available in this environment");
  }

  const ts = Date.now();
  let next = ctx;

  // Resolve configuration
  const method = http.method ?? "GET";
  const timeoutMs = http.timeoutMs ?? 30000;
  const retries = http.retries ?? 0;
  const retryDelayMs = http.retryDelayMs ?? 1000;
  const retryOnStatus = http.retryOnStatus ?? [408, 429, 500, 502, 503, 504];

  // Resolve URL with template variables
  const resolvedUrl = resolveTemplate(http.url, ctx);
  const finalUrl = buildUrl(resolvedUrl, http.queryParams);

  // Resolve request body
  let body: unknown = http.body;
  if (http.bodyFromPath) {
    body = getNestedValue(ctx, http.bodyFromPath);
  }

  // Transform request if configured
  if (http.transformRequest && body != null) {
    body = http.transformRequest(body, ctx);
  }

  // Build headers
  const headers: Record<string, string> = {
    "content-type": "application/json",
    ...http.headers,
  };

  // Record request intent
  next = propose(next, {
    op: "set",
    path: `data.http.${node.id}.request`,
    value: {
      url: finalUrl,
      method,
      headers,
      body,
      runId,
      step,
      ts,
    },
    ts,
    by: node.id,
  });

  // Execute HTTP request with retries
  let lastError: HttpError | null = null;
  let attempt = 0;

  while (attempt <= retries) {
    try {
      // Prepare fetch options
      const fetchOptions: RequestInit = {
        method,
        headers,
        credentials: http.credentials,
        redirect: http.redirect,
      };

      // Add body for non-GET requests
      if (method !== "GET" && method !== "HEAD" && body != null) {
        fetchOptions.body = typeof body === "string" ? body : JSON.stringify(body);
      }

      // Execute request with timeout
      const response = await fetchWithTimeout(finalUrl, fetchOptions, timeoutMs);

      // Parse response
      const responseBody = await parseResponseBody(response);

      // Build response object
      const httpResponse: HttpResponse = {
        status: response.status,
        ok: response.ok,
        statusText: response.statusText,
        headers: Object.fromEntries(response.headers.entries()),
        body: responseBody,
      };

      // Transform response if configured
      let finalBody = httpResponse.body;
      if (http.transformResponse) {
        finalBody = http.transformResponse(finalBody, next);
        httpResponse.body = finalBody;
      }

      // Validate response if configured
      if (http.validateResponse) {
        const validationResult = http.validateResponse(httpResponse, next);
        if (validationResult !== true) {
          const errorMsg = typeof validationResult === "string" 
            ? validationResult 
            : "Response validation failed";
          throw new Error(errorMsg);
        }
      }

      // Check if we should retry based on status code
      if (!response.ok && retryOnStatus.includes(response.status) && attempt < retries) {
        lastError = {
          message: `HTTP ${response.status}: ${response.statusText}`,
          code: "HTTP_ERROR",
          status: response.status,
          response: httpResponse,
        };
        attempt++;
        await sleep(retryDelayMs);
        continue;
      }

      // Store response
      const responsePath = http.responseStorePath ?? `data.http.${node.id}.response`;
      next = propose(next, {
        op: "set",
        path: responsePath,
        value: httpResponse,
        ts: Date.now(),
        by: node.id,
      });

      // Store success metadata
      next = propose(next, {
        op: "set",
        path: `data.http.${node.id}.meta`,
        value: {
          attempts: attempt + 1,
          duration: Date.now() - ts,
          success: true,
        },
        ts: Date.now(),
        by: node.id,
      });

      return next;

    } catch (err) {
      lastError = {
        message: (err as Error).message,
        code: "REQUEST_FAILED",
      };

      // Retry if attempts remaining
      if (attempt < retries) {
        attempt++;
        await sleep(retryDelayMs);
        continue;
      }

      // All retries exhausted, record error
      next = propose(next, {
        op: "set",
        path: `data.http.${node.id}.error`,
        value: lastError,
        ts: Date.now(),
        by: node.id,
      });

      next = propose(next, {
        op: "set",
        path: `data.http.${node.id}.meta`,
        value: {
          attempts: attempt + 1,
          duration: Date.now() - ts,
          success: false,
        },
        ts: Date.now(),
        by: node.id,
      });

      throw new Error(`HTTP request failed after ${attempt + 1} attempts: ${lastError.message}`);
    }
  }

  return next;
};

// ============================================================================
// Helper Functions for Common Patterns
// ============================================================================

/**
 * Create a simple GET request configuration
 */
export function httpGet(url: string, options?: Partial<HttpRequestConfig>): HttpRequestConfig {
  return {
    url,
    method: "GET",
    ...options,
  };
}

/**
 * Create a POST request configuration
 */
export function httpPost(
  url: string,
  body: unknown,
  options?: Partial<HttpRequestConfig>
): HttpRequestConfig {
  return {
    url,
    method: "POST",
    body,
    ...options,
  };
}

/**
 * Create a PUT request configuration
 */
export function httpPut(
  url: string,
  body: unknown,
  options?: Partial<HttpRequestConfig>
): HttpRequestConfig {
  return {
    url,
    method: "PUT",
    body,
    ...options,
  };
}

/**
 * Create a DELETE request configuration
 */
export function httpDelete(url: string, options?: Partial<HttpRequestConfig>): HttpRequestConfig {
  return {
    url,
    method: "DELETE",
    ...options,
  };
}

/**
 * Create a PATCH request configuration
 */
export function httpPatch(
  url: string,
  body: unknown,
  options?: Partial<HttpRequestConfig>
): HttpRequestConfig {
  return {
    url,
    method: "PATCH",
    body,
    ...options,
  };
}

/**
 * Create configuration with authentication header
 */
export function withAuth(
  config: HttpRequestConfig,
  token: string,
  type: "Bearer" | "Basic" = "Bearer"
): HttpRequestConfig {
  return {
    ...config,
    headers: {
      ...config.headers,
      Authorization: `${type} ${token}`,
    },
  };
}

/**
 * Create configuration with custom headers
 */
export function withHeaders(
  config: HttpRequestConfig,
  headers: Record<string, string>
): HttpRequestConfig {
  return {
    ...config,
    headers: {
      ...config.headers,
      ...headers,
    },
  };
}

/**
 * Create configuration with retry logic
 */
export function withRetry(
  config: HttpRequestConfig,
  retries: number = 3,
  retryDelayMs: number = 1000
): HttpRequestConfig {
  return {
    ...config,
    retries,
    retryDelayMs,
  };
}

/**
 * Create configuration with timeout
 */
export function withTimeout(
  config: HttpRequestConfig,
  timeoutMs: number
): HttpRequestConfig {
  return {
    ...config,
    timeoutMs,
  };
}

// ============================================================================
// Action Creator for HTTP Nodes (Convenience Wrapper)
// ============================================================================

/**
 * Create an execute action that performs an HTTP request
 * This is a convenience wrapper that reuses the plugin's httpnode handler
 * 
 * Use this when you want to add HTTP requests directly to a node's execute array
 * without relying on the plugin system to invoke handlers based on node type.
 * 
 * @param nodeId - The node ID (used for storing response in context)
 * @param config - HTTP request configuration
 * 
 * @example
 * ```typescript
 * .node('fetchData', {
 *   execute: [
 *     createHttpAction('fetchData', httpGet('https://api.example.com/data'))
 *   ]
 * })
 * ```
 */
export function createHttpAction(nodeId: string, config: HttpRequestConfig) {
  return {
    id: `http-${nodeId}`,
    description: `HTTP ${config.method || 'GET'} ${config.url}`,
    run: async (ctx: AnyCtx): Promise<AnyCtx> => {
      // Create a node-like object with the HTTP config
      const tempNode: HttpNode = {
        id: nodeId,
        meta: { http: config }
      };
      
      // Reuse the same handler that the plugin registered
      return await httpnode({
        ctx,
        node: tempNode,
        runId: 'inline-action',
        step: 0
      });
    }
  };
}

// ============================================================================
// Plugin Export (Primary Approach)
// ============================================================================

/**
 * MCG HTTP Plugin
 * 
 * Register this plugin to enable HTTP requests via node metadata.
 * 
 * @example
 * ```typescript
 * const graph = new ManagedCyclicGraph()
 *   .use(mcgHttpPlugin)
 *   .node('fetchData', {
 *     type: 'httpnode',
 *     meta: {
 *       http: httpGet('https://api.example.com/data')
 *     }
 *   })
 * ```
 */
export const mcgHttpPlugin: Plugin<AnyCtx, HttpNode> = {
  nodes: {
    httpnode,
  },
};

export default mcgHttpPlugin;

