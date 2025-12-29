# Drift Documentation Comparison

This document compares three different documentation approaches for Drift.

---

## Overview

We've set up three parallel documentation systems to evaluate which works best:

| Approach | Output Location | Command | Status |
|----------|----------------|---------|--------|
| **TypeDoc (HTML)** | `docs-drift/` | `npm run docs:drift` | ✅ Running |
| **TypeDoc (Markdown)** | `docs-drift-markdown/` | `npm run docs:drift:md` | ✅ Running |
| **Docusaurus** | `docs-drift-v2/` | `npm run docs:drift:docusaurus` | ✅ Running |

---

## 1. TypeDoc (HTML) - Current Approach

**Location:** `docs-drift/`  
**Config:** `libs/drift/typedoc.json`

### Pros
- ✅ **Auto-generated API reference** from TSDoc comments
- ✅ **Type information** preserved and displayed
- ✅ **Search functionality** built-in
- ✅ **Zero maintenance** for API docs
- ✅ **Professional appearance** out of the box

### Cons
- ❌ **External markdown files not styled** - Links to `docs/*.md` files aren't rendered with TypeDoc styling
- ❌ **Limited customization** - Hard to add custom pages or sections
- ❌ **No versioning** - Single version only
- ❌ **Navigation limitations** - Can't easily organize guides alongside API reference

### Best For
- Pure API reference documentation
- TypeScript libraries where types are the primary documentation
- Projects that don't need extensive narrative guides

---

## 2. TypeDoc with Markdown Plugin

**Location:** `docs-drift-markdown/`  
**Config:** `libs/drift/typedoc-markdown.json`

### Pros
- ✅ **Markdown output** - Can be consumed by other tools (Docusaurus, VitePress, etc.)
- ✅ **Version control friendly** - Markdown diffs are readable
- ✅ **Portable** - Can be used in multiple contexts
- ✅ **Auto-generated** from code

### Cons
- ❌ **Not standalone** - Needs another tool to render nicely
- ❌ **Less polished** than HTML output
- ❌ **Still doesn't integrate guides** - Custom markdown files still separate
- ❌ **Requires build step** + another tool for viewing

### Best For
- Documentation that needs to be consumed by multiple systems
- Projects using Docusaurus/VitePress that want auto-generated API reference
- Teams that prefer markdown for everything

---

## 3. Docusaurus

**Location:** `docs-drift-v2/`  
**Config:** `docs-drift-v2/docusaurus.config.ts`

### Pros
- ✅ **Beautiful, modern UI** - Professional appearance with dark mode
- ✅ **Guides integrated seamlessly** - All 5 markdown guides styled consistently
- ✅ **Versioning support** - Can maintain docs for multiple versions
- ✅ **Search** - Built-in Algolia DocSearch support
- ✅ **Customizable** - Full control over layout, styling, components
- ✅ **Blog support** - Can add release notes, tutorials, etc.
- ✅ **MDX support** - Can embed React components in docs
- ✅ **i18n support** - Multi-language documentation

### Cons
- ❌ **Manual API reference** - TypeDoc output needs to be manually integrated
- ❌ **More setup** - Requires configuration and maintenance
- ❌ **Separate build** - Another tool in the pipeline
- ❌ **Heavier** - Larger dependency footprint

### Best For
- Projects with extensive narrative documentation
- Products that need versioned docs
- Teams that want a polished documentation site
- Projects that benefit from blog/changelog integration

---

## Current Setup

### Guides (Markdown Files)
Located in `libs/drift/docs/`:
- `getting-started.md` - Step-by-step tutorial
- `patterns.md` - 7 proven workflow patterns
- `testing.md` - Complete testing guide
- `architecture.md` - Internal architecture deep dive
- `advanced.md` - Advanced topics (dynamic graphs, composition, etc.)

### How They Appear in Each System

| System | How Guides Appear |
|--------|-------------------|
| **TypeDoc HTML** | Linked from landing page, but unstyled when clicked |
| **TypeDoc Markdown** | Not integrated - would need manual linking |
| **Docusaurus** | ✅ Fully integrated with consistent styling and navigation |

---

## Recommendation

### Short Term: Hybrid Approach

**Use TypeDoc HTML for API reference + Link to GitHub for guides**

Update `DOCUMENTATION_GUIDE.md` to link to GitHub-rendered markdown:

```markdown
### **Additional Guides**

View comprehensive guides on GitHub:

- **[Getting Started](https://github.com/quarry-systems/drift/blob/main/libs/drift/docs/getting-started.md)**
- **[Common Patterns](https://github.com/quarry-systems/drift/blob/main/libs/drift/docs/patterns.md)**
- **[Testing Guide](https://github.com/quarry-systems/drift/blob/main/libs/drift/docs/testing.md)**
- **[Architecture](https://github.com/quarry-systems/drift/blob/main/libs/drift/docs/architecture.md)**
- **[Advanced Topics](https://github.com/quarry-systems/drift/blob/main/libs/drift/docs/advanced.md)**
```

**Pros:**
- ✅ Minimal setup
- ✅ GitHub renders markdown beautifully
- ✅ TypeDoc handles API reference perfectly
- ✅ No additional build tools needed

**Cons:**
- ❌ Guides and API reference are separate
- ❌ No unified search

### Long Term: Docusaurus + TypeDoc Markdown

**Use Docusaurus for everything + Import TypeDoc markdown output**

1. Generate API reference with `typedoc-plugin-markdown`
2. Import generated markdown into Docusaurus `docs/api/` folder
3. Guides live in `docs/guides/`
4. Single, unified documentation site

**Pros:**
- ✅ Professional, unified experience
- ✅ Versioning support for future releases
- ✅ All content searchable
- ✅ Can add blog, changelog, etc.

**Cons:**
- ❌ More complex build pipeline
- ❌ Requires maintenance of Docusaurus config

---

## Next Steps

1. **Decide on approach** based on project needs
2. **If Hybrid:** Update `DOCUMENTATION_GUIDE.md` with GitHub links
3. **If Docusaurus:** Set up automated TypeDoc markdown import into Docusaurus
4. **Clean up:** Remove unused documentation outputs

---

## Commands Reference

```bash
# Generate TypeDoc HTML
npm run docs:drift

# Generate TypeDoc Markdown
npm run docs:drift:md

# Start Docusaurus dev server
npm run docs:drift:docusaurus

# Build Docusaurus for production
cd docs-drift-v2 && npm run build
```
