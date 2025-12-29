# Drift Documentation Setup

This document describes the final TypeDoc-based documentation setup for Drift.

---

## Current Setup

**Approach:** TypeDoc HTML + GitHub-hosted Markdown Guides

### TypeDoc (API Reference)
- **Output:** `docs-drift/` (in repo root)
- **Config:** `libs/drift/typedoc.json`
- **Command:** `npm run docs:drift`
- **Content:** Auto-generated API reference from TSDoc comments

### Markdown Guides
- **Location:** `libs/drift/docs/`
- **Hosted:** GitHub (rendered with GitHub's markdown styling)
- **Linked from:** TypeDoc landing page (`DOCUMENTATION_GUIDE.md`)

---

## Documentation Structure

```
libs/drift/
├── DOCUMENTATION_GUIDE.md          # TypeDoc landing page
├── typedoc.json                    # TypeDoc configuration
└── docs/                           # Markdown guides
    ├── getting-started.md          # Tutorial for new users
    ├── patterns.md                 # Common workflow patterns
    ├── testing.md                  # Testing strategies
    ├── architecture.md             # Internal architecture
    └── advanced.md                 # Advanced topics
```

---

## How It Works

1. **TypeDoc generates API reference** from TSDoc comments in the code
2. **Landing page** (`DOCUMENTATION_GUIDE.md`) provides navigation and context
3. **Guides are linked to GitHub** where they render beautifully with proper styling
4. **Users get:**
   - Professional API reference (TypeDoc)
   - Well-styled guides (GitHub markdown)
   - Single entry point (TypeDoc landing page)

---

## Generating Documentation

```bash
# Generate TypeDoc HTML
npm run docs:drift

# Output will be in: docs-drift/
# Open: docs-drift/index.html
```

---

## Publishing Documentation

### Option 1: GitHub Pages (Recommended)

```bash
# 1. Generate docs
npm run docs:drift

# 2. Push docs-drift/ folder to gh-pages branch
# GitHub will automatically serve it at:
# https://quarry-systems.github.io/drift/
```

### Option 2: Netlify/Vercel

Deploy the `docs-drift/` folder as a static site.

---

## Cleanup Recommendations

### Keep
- ✅ `libs/drift/typedoc.json` - TypeDoc config
- ✅ `libs/drift/DOCUMENTATION_GUIDE.md` - Landing page
- ✅ `libs/drift/docs/*.md` - Markdown guides
- ✅ `npm run docs:drift` script

### Optional (Can Remove)
- ❌ `libs/drift/typedoc-markdown.json` - Not needed for current setup
- ❌ `docs-drift-v2/` - Docusaurus installation (not being used)
- ❌ `docs-drift-markdown/` - TypeDoc markdown output (not being used)
- ❌ `npm run docs:drift:md` script - Not needed
- ❌ `npm run docs:drift:docusaurus` script - Not needed
- ❌ `libs/drift/DOCUMENTATION_COMPARISON.md` - Reference only, can archive

---

## Maintenance

### Adding New Guides
1. Create markdown file in `libs/drift/docs/`
2. Add link to `DOCUMENTATION_GUIDE.md` under "Additional Guides"
3. Commit and push - GitHub will render it

### Updating API Reference
1. Update TSDoc comments in code
2. Run `npm run docs:drift`
3. Commit and push `docs-drift/` folder

---

## Benefits of This Approach

✅ **Simple** - Single tool (TypeDoc) for API reference  
✅ **Low maintenance** - Guides are just markdown files  
✅ **GitHub integration** - Guides render beautifully on GitHub  
✅ **No build complexity** - No Docusaurus/VitePress setup  
✅ **Version control friendly** - All content in git  
✅ **Professional** - TypeDoc provides excellent API docs  

---

## Future Considerations

If you later need:
- **Versioned docs** → Consider Docusaurus
- **Multi-language** → Consider Docusaurus
- **Blog/changelog** → Consider Docusaurus
- **Custom components** → Consider Docusaurus

For now, TypeDoc + GitHub markdown is the right balance of simplicity and quality.
