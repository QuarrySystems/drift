# Plugin Metadata & Registry Guide

The Plugin Registry provides centralized management of MCG plugins with validation, discovery, and metadata tracking.

---

## Table of Contents

1. [Overview](#overview)
2. [Plugin Metadata](#plugin-metadata)
3. [Plugin Registry](#plugin-registry)
4. [Plugin Validation](#plugin-validation)
5. [Plugin Discovery](#plugin-discovery)
6. [Best Practices](#best-practices)
7. [API Reference](#api-reference)
8. [Examples](#examples)

---

## Overview

The plugin metadata system enables:

- **Centralized plugin management** with a registry
- **Automatic metadata extraction** from plugins
- **Version compatibility checking** with MCG
- **Plugin discovery** by keyword, service, or node type
- **Validation** of plugin structure and dependencies

### Why Plugin Metadata?

```typescript
// ❌ Without registry - no validation or discovery
graph.use(myPlugin);  // Hope it works!

// ✅ With registry - validated and discoverable
const registry = new PluginRegistry('0.3.0');
registry.register(myPlugin, {
  compatibleWith: '^0.3.0',
  keywords: ['llm', 'openai']
});

// Discover plugins
const llmPlugins = registry.findByKeyword('llm');
```

---

## Plugin Metadata

### PluginMetadata Interface

```typescript
interface PluginMetadata {
  // Required fields
  name: string;                    // Unique plugin name
  version: string;                 // Semantic version
  compatibleWith: string;          // MCG version range
  
  // Optional fields
  description?: string;            // Plugin description
  
  // What the plugin provides
  provides: {
    nodes?: string[];              // Node handler types
    services?: string[];           // Service names
  };
  
  // What the plugin requires
  requires?: {
    services?: string[];           // Required services
    features?: string[];           // Required MCG features
  };
  
  // Additional metadata
  author?: string;                 // Plugin author
  repository?: string;             // Repository URL
  license?: string;                // License (SPDX)
  keywords?: string[];             // Discovery keywords
  metadata?: Record<string, unknown>;  // Custom metadata
}
```

### Creating Plugin Metadata

Metadata is automatically extracted from plugins, but you can provide overrides:

```typescript
const plugin: Plugin = {
  name: 'llm-plugin',
  version: '1.0.0',
  description: 'LLM integration for MCG',
  nodes: {
    llm: llmHandler,
    chat: chatHandler
  },
  services: {
    openai: openaiService
  }
};

registry.register(plugin, {
  compatibleWith: '^0.3.0',
  author: 'Your Name',
  repository: 'https://github.com/you/llm-plugin',
  license: 'MIT',
  keywords: ['llm', 'openai', 'ai', 'chat'],
  requires: {
    services: ['secrets']  // Requires secrets service
  }
});
```

---

## Plugin Registry

### Creating a Registry

```typescript
import { PluginRegistry } from '@quarry-systems/drift-core';

// Create registry with MCG version
const registry = new PluginRegistry('0.3.0');
```

### Registering Plugins

```typescript
const plugin: Plugin = {
  name: 'my-plugin',
  version: '1.0.0',
  services: {
    myService: myServiceImpl
  }
};

// Register with metadata
registry.register(plugin, {
  compatibleWith: '^0.3.0',
  description: 'My awesome plugin',
  keywords: ['awesome', 'plugin']
});
```

### Retrieving Plugins

```typescript
// Get plugin by name
const plugin = registry.get('my-plugin');

// Get plugin metadata
const metadata = registry.getMetadata('my-plugin');

// Check if plugin exists
if (registry.has('my-plugin')) {
  console.log('Plugin is registered');
}

// List all plugins
const allPlugins = registry.list();  // Returns PluginMetadata[]
const allNames = registry.listNames();  // Returns string[]
const plugins = registry.getAll();  // Returns Plugin[]

// Get count
const count = registry.count();
```

### Unregistering Plugins

```typescript
// Unregister single plugin
registry.unregister('my-plugin');

// Clear all plugins
registry.clear();
```

---

## Plugin Validation

### Automatic Validation

Plugins are automatically validated on registration:

```typescript
const plugin: Plugin = {
  name: 'Invalid_Name',  // Invalid: uppercase and underscore
  version: '1.0.0'
};

try {
  registry.register(plugin, { compatibleWith: '^0.3.0' });
} catch (error) {
  console.error(error.message);
  // Error: Invalid plugin "Invalid_Name": Plugin name must contain only lowercase...
}
```

### Manual Validation

```typescript
const plugin: Plugin = {
  name: 'test-plugin',
  version: '1.0.0'
};

const result = registry.validate(plugin);

if (!result.valid) {
  console.error('Errors:', result.errors);
  console.warn('Warnings:', result.warnings);
}
```

### Validation Rules

**Required:**
- Plugin name must be a string
- Name must contain only lowercase letters, numbers, and hyphens
- Services must be an object (if provided)
- Nodes must be an object with function handlers (if provided)
- Lifecycle hooks must be functions (if provided)

**Warnings:**
- Version should follow semantic versioning
- Plugin should provide at least one contribution (nodes, services, or handlers)

### Validation Result

```typescript
interface PluginValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  missingServices?: string[];
  missingFeatures?: string[];
  compatibilityIssues?: string[];
}
```

---

## Plugin Discovery

### Search by Keyword

```typescript
// Find plugins by keyword (searches name, description, and keywords)
const llmPlugins = registry.findByKeyword('llm');
const aiPlugins = registry.findByKeyword('ai');
```

### Search by Service

```typescript
// Find plugins that provide a specific service
const secretsPlugins = registry.findByService('secrets');
const storePlugins = registry.findByService('store');
```

### Search by Node Type

```typescript
// Find plugins that provide a specific node handler
const llmPlugins = registry.findByNodeType('llm');
const embeddingPlugins = registry.findByNodeType('embedding');
```

---

## Best Practices

### 1. Use Descriptive Names

```typescript
// ✅ Good - clear and descriptive
const plugin: Plugin = {
  name: 'openai-llm',
  description: 'OpenAI LLM integration with streaming support'
};

// ❌ Bad - vague
const plugin: Plugin = {
  name: 'plugin1',
  description: 'Does stuff'
};
```

### 2. Follow Semantic Versioning

```typescript
// ✅ Good - semantic version
version: '1.2.3'

// ❌ Bad - non-semantic
version: 'latest'
version: 'v1'
```

### 3. Specify Compatibility Range

```typescript
// ✅ Good - flexible range
compatibleWith: '^0.3.0'  // 0.3.x compatible

// ✅ Good - specific range
compatibleWith: '>=0.3.0 <1.0.0'

// ❌ Bad - too restrictive
compatibleWith: '0.3.0'  // Only exact version
```

### 4. Add Meaningful Keywords

```typescript
// ✅ Good - specific and searchable
keywords: ['llm', 'openai', 'gpt', 'chat', 'ai']

// ❌ Bad - too generic
keywords: ['plugin', 'tool']
```

### 5. Document Requirements

```typescript
registry.register(plugin, {
  compatibleWith: '^0.3.0',
  requires: {
    services: ['secrets', 'http'],  // Explicit dependencies
    features: ['streaming']
  }
});
```

### 6. Validate Before Registration

```typescript
// Validate first
const validation = registry.validate(plugin);

if (!validation.valid) {
  console.error('Plugin validation failed:', validation.errors);
  return;
}

// Then register
registry.register(plugin, metadata);
```

---

## API Reference

### PluginRegistry

#### Constructor

```typescript
new PluginRegistry(mcgVersion?: string)
```

Creates a new plugin registry.

**Parameters:**
- `mcgVersion?: string` - MCG version for compatibility checking (default: '0.3.0')

#### Methods

##### `register(plugin, metadata?)`

Register a plugin with optional metadata.

**Parameters:**
- `plugin: Plugin` - Plugin to register
- `metadata?: Partial<PluginMetadata>` - Optional metadata overrides

**Throws:** Error if plugin is invalid or already registered

##### `get(name)`

Get a registered plugin by name.

**Parameters:**
- `name: string` - Plugin name

**Returns:** `Plugin | undefined`

##### `getMetadata(name)`

Get plugin metadata by name.

**Parameters:**
- `name: string` - Plugin name

**Returns:** `PluginMetadata | undefined`

##### `has(name)`

Check if a plugin is registered.

**Parameters:**
- `name: string` - Plugin name

**Returns:** `boolean`

##### `unregister(name)`

Unregister a plugin.

**Parameters:**
- `name: string` - Plugin name

**Returns:** `boolean` - True if plugin was unregistered

##### `list()`

List all registered plugins.

**Returns:** `PluginMetadata[]`

##### `listNames()`

List all registered plugin names.

**Returns:** `string[]`

##### `getAll()`

Get all registered plugins.

**Returns:** `Plugin[]`

##### `clear()`

Clear all registered plugins.

##### `count()`

Get plugin count.

**Returns:** `number`

##### `validate(plugin, availableServices?)`

Validate a plugin.

**Parameters:**
- `plugin: Plugin` - Plugin to validate
- `availableServices?: string[]` - Available services for dependency checking

**Returns:** `PluginValidationResult`

##### `findByKeyword(keyword)`

Find plugins by keyword.

**Parameters:**
- `keyword: string` - Keyword to search for

**Returns:** `PluginMetadata[]`

##### `findByService(serviceName)`

Find plugins that provide a specific service.

**Parameters:**
- `serviceName: string` - Service name

**Returns:** `PluginMetadata[]`

##### `findByNodeType(nodeType)`

Find plugins that provide a specific node type.

**Parameters:**
- `nodeType: string` - Node type

**Returns:** `PluginMetadata[]`

---

## Examples

### Example 1: LLM Plugin Registry

```typescript
import { PluginRegistry } from '@quarry-systems/drift-core';
import { Plugin } from '@quarry-systems/drift-contracts';

const registry = new PluginRegistry('0.3.0');

// OpenAI plugin
const openaiPlugin: Plugin = {
  name: 'openai-llm',
  version: '1.0.0',
  description: 'OpenAI LLM integration',
  nodes: {
    llm: openaiLLMHandler,
    chat: openaiChatHandler
  },
  services: {
    openai: openaiService
  }
};

registry.register(openaiPlugin, {
  compatibleWith: '^0.3.0',
  author: 'OpenAI Team',
  repository: 'https://github.com/openai/mcg-plugin',
  license: 'MIT',
  keywords: ['llm', 'openai', 'gpt', 'chat'],
  requires: {
    services: ['secrets', 'http']
  }
});

// Anthropic plugin
const anthropicPlugin: Plugin = {
  name: 'anthropic-llm',
  version: '1.0.0',
  description: 'Anthropic Claude integration',
  nodes: {
    llm: anthropicLLMHandler
  }
};

registry.register(anthropicPlugin, {
  compatibleWith: '^0.3.0',
  keywords: ['llm', 'anthropic', 'claude']
});

// Discover all LLM plugins
const llmPlugins = registry.findByKeyword('llm');
console.log(`Found ${llmPlugins.length} LLM plugins`);

// Find plugins that provide LLM node handler
const llmHandlers = registry.findByNodeType('llm');
```

### Example 2: Plugin Marketplace

```typescript
class PluginMarketplace {
  private registry = new PluginRegistry('0.3.0');

  async installPlugin(pluginName: string): Promise<void> {
    // Load plugin from npm or registry
    const plugin = await this.loadPlugin(pluginName);
    
    // Validate before installation
    const validation = this.registry.validate(plugin);
    
    if (!validation.valid) {
      throw new Error(`Invalid plugin: ${validation.errors.join(', ')}`);
    }
    
    // Check compatibility
    const metadata = await this.fetchMetadata(pluginName);
    
    // Register plugin
    this.registry.register(plugin, metadata);
    
    console.log(`Installed ${pluginName} v${plugin.version}`);
  }

  searchPlugins(query: string): PluginMetadata[] {
    return this.registry.findByKeyword(query);
  }

  listInstalled(): PluginMetadata[] {
    return this.registry.list();
  }

  private async loadPlugin(name: string): Promise<Plugin> {
    // Implementation to load plugin from npm/registry
    throw new Error('Not implemented');
  }

  private async fetchMetadata(name: string): Promise<Partial<PluginMetadata>> {
    // Implementation to fetch metadata from registry
    throw new Error('Not implemented');
  }
}
```

### Example 3: Plugin Dependency Resolution

```typescript
class PluginManager {
  private registry = new PluginRegistry('0.3.0');
  private availableServices: string[] = [];

  registerPlugin(plugin: Plugin, metadata: Partial<PluginMetadata>): void {
    // Validate with available services
    const validation = this.registry.validate(plugin, this.availableServices);
    
    if (validation.missingServices && validation.missingServices.length > 0) {
      throw new Error(
        `Plugin "${plugin.name}" requires services: ${validation.missingServices.join(', ')}`
      );
    }
    
    // Register plugin
    this.registry.register(plugin, metadata);
    
    // Add provided services to available services
    const pluginMetadata = this.registry.getMetadata(plugin.name);
    if (pluginMetadata?.provides.services) {
      this.availableServices.push(...pluginMetadata.provides.services);
    }
  }

  getAvailableServices(): string[] {
    return [...this.availableServices];
  }
}
```

### Example 4: Plugin Versioning

```typescript
const registry = new PluginRegistry('0.3.5');

const plugin: Plugin = {
  name: 'my-plugin',
  version: '2.1.0'
};

// Compatible with 0.3.x
registry.register(plugin, {
  compatibleWith: '^0.3.0'
});

// Compatible with 0.3.0 and above
registry.register(plugin, {
  compatibleWith: '>=0.3.0'
});

// Compatible with specific range
registry.register(plugin, {
  compatibleWith: '>=0.3.0 <1.0.0'
});

// Exact version (not recommended)
registry.register(plugin, {
  compatibleWith: '0.3.5'
});
```

---

## Troubleshooting

### Plugin Name Validation Error

**Problem:** `Plugin name must contain only lowercase letters, numbers, and hyphens`

**Solution:** Use lowercase with hyphens:
```typescript
// ❌ Wrong
name: 'MyPlugin'
name: 'my_plugin'

// ✅ Correct
name: 'my-plugin'
```

### Version Compatibility Error

**Problem:** `Plugin "my-plugin" requires MCG ^1.0.0, but current version is 0.3.0`

**Solution:** Update `compatibleWith` to match your MCG version:
```typescript
registry.register(plugin, {
  compatibleWith: '^0.3.0'  // Match your MCG version
});
```

### Duplicate Plugin Error

**Problem:** `Plugin "my-plugin" is already registered`

**Solutions:**
1. Unregister first: `registry.unregister('my-plugin')`
2. Use a different name
3. Clear registry: `registry.clear()`

### No Contributions Warning

**Problem:** `Plugin provides no services, nodes, or handlers`

**Solution:** Add at least one contribution:
```typescript
const plugin: Plugin = {
  name: 'my-plugin',
  version: '1.0.0',
  services: { myService: {} }  // Add a contribution
};
```

---

## See Also

- [Service Injection Guide](../service-injection/README.md)
- [Service Contracts Guide](../service-contracts/README.md)
- [Plugin Development Guide](../../docs/plugins.md)
- [API Documentation](../../docs/api/plugins.md)
