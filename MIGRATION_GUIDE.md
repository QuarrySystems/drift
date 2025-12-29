# Drift Migration Guide

This guide walks you through migrating the Managed Cyclic Graph (MCG) library from the standalone repository to the Quarry Systems monorepo under `/libs/drift/`.

## Overview

The migration involves:
1. Setting up library structure and configurations
2. Copying source files from the graphs repository
3. Updating import statements
4. Building and testing the migrated libraries

## Prerequisites

- Access to both repositories:
  - Source: `c:\Users\brett\source\repos\MCG\graphs`
  - Target: `c:\Users\brett\source\repos\My_Projects\_assorted\quarry-systems`
- Node.js and npm installed
- Nx CLI available in the monorepo

## Migration Steps

### Step 1: Run the Migration Script

The migration script copies all source files, documentation, examples, and licenses from the graphs repository to the drift libraries.

**Windows (PowerShell):**
```powershell
cd c:\Users\brett\source\repos\My_Projects\_assorted\quarry-systems
.\scripts\migrate-graphs-to-drift.ps1
```

**Linux/Mac (Bash):**
```bash
cd /path/to/quarry-systems
chmod +x scripts/migrate-graphs-to-drift.sh
./scripts/migrate-graphs-to-drift.sh
```

This script will:
- Copy `src/` → `libs/drift/drift-core/src/`
- Copy `packages/mcg-contracts/src/` → `libs/drift/drift-contracts/src/`
- Copy `packages/mcg-ai-core/src/` → `libs/drift/drift-ai-core/src/`
- Copy `pluggins/` → `libs/drift/drift-plugins/`
- Copy documentation files to `libs/drift/docs/`
- Copy examples to `libs/drift/examples/`
- Copy license files to `libs/drift/`

### Step 2: Update Import Statements

After copying files, update all import statements to use the new package names.

**Windows (PowerShell):**
```powershell
.\scripts\update-drift-imports.ps1
```

**Linux/Mac (Bash):**
```bash
./scripts/update-drift-imports.sh
```

This script updates:
- `@quarry-systems/managed-cyclic-graph` → `@quarry-systems/drift-core`
- `@quarry-systems/mcg-contracts` → `@quarry-systems/drift-contracts`
- `@quarry-systems/mcg-ai-core` → `@quarry-systems/drift-ai-core`

### Step 3: Install Dependencies

```bash
npm install
```

### Step 4: Build the Libraries

Build in dependency order:

```bash
# Build contracts first (no dependencies)
nx build drift-contracts

# Build core (depends on contracts)
nx build drift-core

# Build ai-core (depends on core and contracts)
nx build drift-ai-core
```

Or build all at once:
```bash
nx run-many --target=build --projects=drift-*
```

### Step 5: Run Tests

```bash
# Test individual library
nx test drift-core

# Test all drift libraries
nx run-many --target=test --projects=drift-*
```

## Library Structure

After migration, the drift libraries will be organized as follows:

```
libs/drift/
├── drift-core/              # Core graph functionality
│   ├── src/
│   │   ├── builder/        # Graph builder and fluent API
│   │   ├── core/           # Core types and utilities
│   │   ├── manager/        # Execution orchestration
│   │   └── index.ts        # Main export file
│   ├── project.json
│   ├── tsconfig.json
│   ├── tsconfig.lib.json
│   ├── tsconfig.spec.json
│   └── package.json
│
├── drift-contracts/         # Zod validation schemas
│   ├── src/
│   │   └── index.ts
│   ├── project.json
│   ├── tsconfig.json
│   ├── tsconfig.lib.json
│   ├── tsconfig.spec.json
│   └── package.json
│
├── drift-ai-core/          # AI agent functionality
│   ├── src/
│   │   └── index.ts
│   ├── project.json
│   ├── tsconfig.json
│   ├── tsconfig.lib.json
│   ├── tsconfig.spec.json
│   └── package.json
│
├── drift-plugins/          # Plugin implementations
│   ├── mcg-event-listener/
│   ├── mcg-http/
│   ├── mcg-openai/
│   ├── mcg-retrieval-sqlite/
│   ├── mcg-secrets/
│   ├── mcg-secrets-ssm/
│   ├── mcg-store-sqlite/
│   ├── mcg-timer/
│   └── mcg-vector-chroma/
│
├── docs/                   # Documentation
│   ├── README.md
│   ├── MIGRATION.md
│   ├── PLUGINS.md
│   └── ...
│
├── examples/               # Example implementations
│
├── LICENSE-AGPL
├── LICENSE-COMMERCIAL.md
├── LICENSE-HEADER.txt
└── README.md
```

## Configuration Files Created

The migration creates the following configuration files for each library:

### drift-core
- `project.json` - Nx project configuration
- `tsconfig.json` - Base TypeScript configuration
- `tsconfig.lib.json` - Library build configuration
- `tsconfig.spec.json` - Test configuration
- `package.json` - Package metadata and dependencies

### drift-contracts
- Same configuration files as drift-core

### drift-ai-core
- Same configuration files as drift-core

### tsconfig.base.json Updates
Path mappings added:
```json
{
  "@quarry-systems/drift-core": ["libs/drift/drift-core/src/index.ts"],
  "@quarry-systems/drift-contracts": ["libs/drift/drift-contracts/src/index.ts"],
  "@quarry-systems/drift-ai-core": ["libs/drift/drift-ai-core/src/index.ts"]
}
```

## Usage After Migration

### Importing Libraries

**Before (standalone repo):**
```typescript
import { ManagedCyclicGraph, Manager } from '@quarry-systems/managed-cyclic-graph';
import { GraphSchema } from '@quarry-systems/mcg-contracts';
```

**After (monorepo):**
```typescript
import { ManagedCyclicGraph, Manager } from '@quarry-systems/drift-core';
import { GraphSchema } from '@quarry-systems/drift-contracts';
```

### Building Applications

Applications in the monorepo can now depend on drift libraries:

```json
{
  "dependencies": {
    "@quarry-systems/drift-core": "*",
    "@quarry-systems/drift-contracts": "*"
  }
}
```

## Troubleshooting

### Build Errors

If you encounter build errors:

1. **Check import paths**: Ensure all imports use `@quarry-systems/drift-*` packages
2. **Verify dependencies**: Run `npm install` to ensure all dependencies are installed
3. **Clear build cache**: Run `nx reset` to clear the Nx cache
4. **Build in order**: Build drift-contracts first, then drift-core, then drift-ai-core

### Test Failures

If tests fail:

1. **Check test imports**: Ensure test files use updated import paths
2. **Verify test data**: Ensure test fixtures and data files were copied correctly
3. **Check relative paths**: Update any relative file paths in tests

### Plugin Issues

If plugins don't work:

1. **Update plugin imports**: Ensure plugins import from `@quarry-systems/drift-core`
2. **Check plugin dependencies**: Verify plugin package.json dependencies are correct
3. **Build plugins**: Some plugins may need to be built separately

## Manual Steps Required

After running the migration scripts, you may need to:

1. **Review and commit changes**: Use `git diff` to review all changes
2. **Update documentation**: Update any documentation that references old package names
3. **Update CI/CD**: Update build scripts and CI/CD pipelines to build drift libraries
4. **Update examples**: Ensure example code uses new import paths
5. **Notify consumers**: If other projects depend on MCG, notify them of the package name changes

## Rollback

If you need to rollback the migration:

```bash
# Remove drift libraries
rm -rf libs/drift/drift-core/src
rm -rf libs/drift/drift-contracts/src
rm -rf libs/drift/drift-ai-core/src
rm -rf libs/drift/drift-plugins

# Revert tsconfig.base.json changes
git checkout tsconfig.base.json
```

## Next Steps

After successful migration:

1. **Archive old repository**: Consider archiving the standalone graphs repository
2. **Update package registry**: If published to npm, publish new packages
3. **Update documentation**: Update all references to the new package names
4. **Migrate consumers**: Update any applications that depend on the old packages

## Support

For issues or questions:
- Check the drift documentation in `libs/drift/docs/`
- Review the original graphs repository documentation
- Contact: licensing@quarry-systems.com
