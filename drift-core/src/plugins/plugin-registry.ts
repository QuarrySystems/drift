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
 * Plugin Registry
 * 
 * Manages plugin registration, validation, and metadata.
 */

import type { Plugin, PluginMetadata, PluginValidationResult } from '@quarry-systems/drift-contracts';
import { checkVersionCompatibility } from '../services/service-validator';

/**
 * Registry entry for a plugin
 */
interface PluginRegistryEntry {
  plugin: Plugin;
  metadata: PluginMetadata;
  registeredAt: number;
}

/**
 * Plugin Registry
 * 
 * Centralized registry for managing plugins with validation and metadata.
 */
export class PluginRegistry {
  private plugins = new Map<string, PluginRegistryEntry>();
  private mcgVersion: string;

  constructor(mcgVersion = '0.3.0') {
    this.mcgVersion = mcgVersion;
  }

  /**
   * Register a plugin
   * 
   * @param plugin - Plugin to register
   * @param metadata - Optional plugin metadata (extracted from plugin if not provided)
   * @throws Error if plugin is invalid or already registered
   */
  register(plugin: Plugin, metadata?: Partial<PluginMetadata>): void {
    // Validate plugin
    const validation = this.validate(plugin);
    if (!validation.valid) {
      throw new Error(
        `Invalid plugin "${plugin.name}": ${validation.errors.join(', ')}`
      );
    }

    // Check if already registered
    if (this.plugins.has(plugin.name)) {
      throw new Error(`Plugin "${plugin.name}" is already registered`);
    }

    // Extract or merge metadata
    const fullMetadata = this.extractMetadata(plugin, metadata);

    // Check version compatibility
    const compatResult = checkVersionCompatibility(
      fullMetadata.compatibleWith,
      this.mcgVersion
    );

    if (!compatResult.compatible) {
      throw new Error(
        `Plugin "${plugin.name}" requires MCG ${fullMetadata.compatibleWith}, ` +
        `but current version is ${this.mcgVersion}`
      );
    }

    // Register plugin
    this.plugins.set(plugin.name, {
      plugin,
      metadata: fullMetadata,
      registeredAt: Date.now()
    });
  }

  /**
   * Get a registered plugin by name
   * 
   * @param name - Plugin name
   * @returns Plugin or undefined if not found
   */
  get(name: string): Plugin | undefined {
    return this.plugins.get(name)?.plugin;
  }

  /**
   * Get plugin metadata by name
   * 
   * @param name - Plugin name
   * @returns Plugin metadata or undefined if not found
   */
  getMetadata(name: string): PluginMetadata | undefined {
    return this.plugins.get(name)?.metadata;
  }

  /**
   * Check if a plugin is registered
   * 
   * @param name - Plugin name
   * @returns True if plugin is registered
   */
  has(name: string): boolean {
    return this.plugins.has(name);
  }

  /**
   * Unregister a plugin
   * 
   * @param name - Plugin name
   * @returns True if plugin was unregistered
   */
  unregister(name: string): boolean {
    return this.plugins.delete(name);
  }

  /**
   * List all registered plugins
   * 
   * @returns Array of plugin metadata
   */
  list(): PluginMetadata[] {
    return Array.from(this.plugins.values()).map(entry => entry.metadata);
  }

  /**
   * List all registered plugin names
   * 
   * @returns Array of plugin names
   */
  listNames(): string[] {
    return Array.from(this.plugins.keys());
  }

  /**
   * Get all registered plugins
   * 
   * @returns Array of plugins
   */
  getAll(): Plugin[] {
    return Array.from(this.plugins.values()).map(entry => entry.plugin);
  }

  /**
   * Clear all registered plugins
   */
  clear(): void {
    this.plugins.clear();
  }

  /**
   * Get plugin count
   * 
   * @returns Number of registered plugins
   */
  count(): number {
    return this.plugins.size;
  }

  /**
   * Validate a plugin
   * 
   * @param plugin - Plugin to validate
   * @param availableServices - Available services for dependency checking
   * @returns Validation result
   */
  validate(plugin: Plugin, availableServices?: string[]): PluginValidationResult {
    const errors: string[] = [];
    const warnings: string[] = [];
    const missingServices: string[] = [];

    // Validate required fields
    if (!plugin.name || typeof plugin.name !== 'string') {
      errors.push('Plugin name is required and must be a string');
    }

    if (plugin.name && !/^[a-z0-9-]+$/.test(plugin.name)) {
      errors.push('Plugin name must contain only lowercase letters, numbers, and hyphens');
    }

    // Validate version if provided
    if (plugin.version && typeof plugin.version !== 'string') {
      errors.push('Plugin version must be a string');
    }

    if (plugin.version && !/^\d+\.\d+\.\d+/.test(plugin.version)) {
      warnings.push('Plugin version should follow semantic versioning (e.g., 1.0.0)');
    }

    // Validate services
    if (plugin.services) {
      if (typeof plugin.services !== 'object' || Array.isArray(plugin.services)) {
        errors.push('Plugin services must be an object');
      }
    }

    // Validate nodes
    if (plugin.nodes) {
      if (typeof plugin.nodes !== 'object' || Array.isArray(plugin.nodes)) {
        errors.push('Plugin nodes must be an object');
      } else {
        for (const [key, handler] of Object.entries(plugin.nodes)) {
          if (typeof handler !== 'function') {
            errors.push(`Node handler "${key}" must be a function`);
          }
        }
      }
    }

    // Validate lifecycle hooks
    const hooks = ['onInit', 'onDispose', 'onRegister', 'onRunStart', 'onRunEnd'] as const;
    for (const hook of hooks) {
      if (plugin[hook] && typeof plugin[hook] !== 'function') {
        errors.push(`Plugin ${hook} must be a function`);
      }
    }

    // Check for at least one contribution
    if (!plugin.services && !plugin.nodes && !plugin.handlers) {
      warnings.push('Plugin provides no services, nodes, or handlers');
    }

    // Check service dependencies if available services provided
    if (availableServices && plugin.services) {
      const requiredServices = this.extractRequiredServices(plugin);
      for (const service of requiredServices) {
        if (!availableServices.includes(service)) {
          missingServices.push(service);
        }
      }
    }

    return {
      valid: errors.length === 0,
      errors,
      warnings,
      missingServices: missingServices.length > 0 ? missingServices : undefined
    };
  }

  /**
   * Extract metadata from a plugin
   * 
   * @param plugin - Plugin to extract metadata from
   * @param override - Optional metadata overrides
   * @returns Plugin metadata
   */
  private extractMetadata(plugin: Plugin, override?: Partial<PluginMetadata>): PluginMetadata {
    const nodeNames = plugin.nodes ? Object.keys(plugin.nodes) : [];
    const serviceNames = plugin.services ? Object.keys(plugin.services) : [];

    return {
      name: plugin.name,
      version: plugin.version ?? override?.version ?? '0.0.0',
      compatibleWith: override?.compatibleWith ?? '^0.3.0',
      description: plugin.description ?? override?.description,
      provides: {
        nodes: nodeNames.length > 0 ? nodeNames : undefined,
        services: serviceNames.length > 0 ? serviceNames : undefined
      },
      requires: override?.requires,
      author: override?.author,
      repository: override?.repository,
      license: override?.license,
      keywords: override?.keywords,
      metadata: override?.metadata
    };
  }

  /**
   * Extract required services from a plugin
   * 
   * @param plugin - Plugin to extract required services from
   * @returns Array of required service names
   */
  private extractRequiredServices(plugin: Plugin): string[] {
    // This is a simple implementation - could be enhanced to parse
    // service dependencies from plugin code or metadata
    return [];
  }

  /**
   * Find plugins by keyword
   * 
   * @param keyword - Keyword to search for
   * @returns Array of matching plugin metadata
   */
  findByKeyword(keyword: string): PluginMetadata[] {
    const lowerKeyword = keyword.toLowerCase();
    return this.list().filter(metadata => 
      metadata.keywords?.some(k => k.toLowerCase().includes(lowerKeyword)) ||
      metadata.name.toLowerCase().includes(lowerKeyword) ||
      metadata.description?.toLowerCase().includes(lowerKeyword)
    );
  }

  /**
   * Find plugins that provide a specific service
   * 
   * @param serviceName - Service name to search for
   * @returns Array of matching plugin metadata
   */
  findByService(serviceName: string): PluginMetadata[] {
    return this.list().filter(metadata =>
      metadata.provides.services?.includes(serviceName)
    );
  }

  /**
   * Find plugins that provide a specific node type
   * 
   * @param nodeType - Node type to search for
   * @returns Array of matching plugin metadata
   */
  findByNodeType(nodeType: string): PluginMetadata[] {
    return this.list().filter(metadata =>
      metadata.provides.nodes?.includes(nodeType)
    );
  }
}
