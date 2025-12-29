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
 * Mock HTTP Service
 * 
 * Mock implementation of HTTP service for testing.
 */

import { MockService, MockBuilder } from './mock-base';

/**
 * HTTP request options
 */
export interface HttpRequestOptions {
  headers?: Record<string, string>;
  body?: unknown;
  timeout?: number;
}

/**
 * HTTP response
 */
export interface HttpResponse<T = unknown> {
  status: number;
  statusText: string;
  headers: Record<string, string>;
  data: T;
}

/**
 * HTTP service interface
 */
export interface HttpService {
  get<T = unknown>(url: string, options?: HttpRequestOptions): Promise<HttpResponse<T>>;
  post<T = unknown>(url: string, body?: unknown, options?: HttpRequestOptions): Promise<HttpResponse<T>>;
  put<T = unknown>(url: string, body?: unknown, options?: HttpRequestOptions): Promise<HttpResponse<T>>;
  delete<T = unknown>(url: string, options?: HttpRequestOptions): Promise<HttpResponse<T>>;
}

/**
 * Mock HTTP service implementation
 */
class MockHttpService extends MockService implements HttpService {
  private responses = new Map<string, HttpResponse>();

  async get<T = unknown>(url: string, options?: HttpRequestOptions): Promise<HttpResponse<T>> {
    const defaultResponse: HttpResponse<T> = {
      status: 200,
      statusText: 'OK',
      headers: {},
      data: this.responses.get(`GET:${url}`)?.data as T || {} as T
    };
    return this.executeMock('get', [url, options], defaultResponse);
  }

  async post<T = unknown>(url: string, body?: unknown, options?: HttpRequestOptions): Promise<HttpResponse<T>> {
    const defaultResponse: HttpResponse<T> = {
      status: 201,
      statusText: 'Created',
      headers: {},
      data: this.responses.get(`POST:${url}`)?.data as T || {} as T
    };
    return this.executeMock('post', [url, body, options], defaultResponse);
  }

  async put<T = unknown>(url: string, body?: unknown, options?: HttpRequestOptions): Promise<HttpResponse<T>> {
    const defaultResponse: HttpResponse<T> = {
      status: 200,
      statusText: 'OK',
      headers: {},
      data: this.responses.get(`PUT:${url}`)?.data as T || {} as T
    };
    return this.executeMock('put', [url, body, options], defaultResponse);
  }

  async delete<T = unknown>(url: string, options?: HttpRequestOptions): Promise<HttpResponse<T>> {
    const defaultResponse: HttpResponse<T> = {
      status: 204,
      statusText: 'No Content',
      headers: {},
      data: this.responses.get(`DELETE:${url}`)?.data as T || {} as T
    };
    return this.executeMock('delete', [url, options], defaultResponse);
  }

  setResponse(method: string, url: string, response: HttpResponse): void {
    this.responses.set(`${method}:${url}`, response);
  }
}

/**
 * Fluent builder for mock HTTP service
 */
export class MockHttpBuilder extends MockBuilder<HttpService> {
  private mockHttpService: MockHttpService;

  constructor() {
    const mockService = new MockHttpService();
    super(mockService, mockService);
    this.mockHttpService = mockService;
  }

  /**
   * Configure GET request to return a specific response
   */
  getReturns<T = unknown>(url: string, data: T, status = 200): this {
    this.mockHttpService.setResponse('GET', url, {
      status,
      statusText: 'OK',
      headers: {},
      data
    });
    return this;
  }

  /**
   * Configure GET request to throw an error
   */
  getThrows(url: string, error: Error | string): this {
    this.setBehavior('get', { throws: error });
    return this;
  }

  /**
   * Configure POST request to return a specific response
   */
  postReturns<T = unknown>(url: string, data: T, status = 201): this {
    this.mockHttpService.setResponse('POST', url, {
      status,
      statusText: 'Created',
      headers: {},
      data
    });
    return this;
  }

  /**
   * Configure POST request to throw an error
   */
  postThrows(url: string, error: Error | string): this {
    this.setBehavior('post', { throws: error });
    return this;
  }

  /**
   * Configure PUT request to return a specific response
   */
  putReturns<T = unknown>(url: string, data: T, status = 200): this {
    this.mockHttpService.setResponse('PUT', url, {
      status,
      statusText: 'OK',
      headers: {},
      data
    });
    return this;
  }

  /**
   * Configure DELETE request to return a specific response
   */
  deleteReturns<T = unknown>(url: string, data: T, status = 204): this {
    this.mockHttpService.setResponse('DELETE', url, {
      status,
      statusText: 'No Content',
      headers: {},
      data
    });
    return this;
  }

  /**
   * Configure request to delay
   */
  withDelay(ms: number): this {
    this.setBehavior('get', { delay: ms });
    this.setBehavior('post', { delay: ms });
    this.setBehavior('put', { delay: ms });
    this.setBehavior('delete', { delay: ms });
    return this;
  }

  /**
   * Get call count for GET requests
   */
  getGetCallCount(): number {
    return this.mockService.getCallCount('get');
  }

  /**
   * Get call count for POST requests
   */
  getPostCallCount(): number {
    return this.mockService.getCallCount('post');
  }

  /**
   * Check if GET was called with a specific URL
   */
  wasGetCalledWith(url: string): boolean {
    return this.getCallsFor('get').some(call => call.args[0] === url);
  }

  /**
   * Check if POST was called with a specific URL
   */
  wasPostCalledWith(url: string): boolean {
    return this.getCallsFor('post').some(call => call.args[0] === url);
  }
}

/**
 * Create a mock HTTP service
 * 
 * @returns Mock HTTP builder
 * 
 * @example
 * ```typescript
 * const http = mockHttp()
 *   .getReturns('/api/users', { users: [] })
 *   .postReturns('/api/users', { id: 1, name: 'Test' });
 * 
 * // Use in manager
 * const manager = createManager(graph, {
 *   services: { http: http.build() }
 * });
 * 
 * // Assert calls
 * expect(http.wasGetCalledWith('/api/users')).toBe(true);
 * ```
 */
export function mockHttp(): MockHttpBuilder {
  return new MockHttpBuilder();
}
