# Drift Documentation Plan (TSDoc/TypeDoc Approach)

**Goal:** Create developer-focused API documentation for Drift using TypeDoc auto-generation from TSDoc comments.

**Strategy:** Leverage existing TSDoc comments, enhance with examples, generate with TypeDoc, deploy to GitHub Pages.

---

## Why TSDoc/TypeDoc?

### Benefits
- ✅ **Auto-generated** - Always in sync with code
- ✅ **IDE integration** - IntelliSense shows docs
- ✅ **Developer-first** - API reference is primary need
- ✅ **Fast to ship** - 1-2 days vs 3-4 weeks
- ✅ **Low maintenance** - Updates with code changes
- ✅ **Free hosting** - GitHub Pages

### Current State
- ✅ 399 TSDoc comments across 43 files
- ✅ `ManagedCyclicGraph` has comprehensive examples
- ✅ Contracts well-documented
- ✅ Plugin system documented

---

## Implementation Plan

### Phase 1: Setup (Day 1 - 2 hours) ✅

**Tasks:**
- [x] Create `typedoc.json` configuration
- [x] Update README.md with comprehensive examples
- [x] Add `docs:drift` script to package.json
- [ ] Install TypeDoc as dev dependency
- [ ] Test TypeDoc generation locally

**Deliverables:**
- [x] `libs/drift/typedoc.json`
- [x] Enhanced `libs/drift/README.md`
- [x] npm script: `npm run docs:drift`

---

### Phase 2: Enhance TSDoc Comments (Day 1-2 - 4 hours)

**Priority Files to Enhance:**

#### High Priority (Core API)
1. **`drift-core/src/builder/managed-cyclic-graph.ts`**
   - Add more `@example` blocks
   - Document common patterns (retry, approval, RAG)
   - Add `@see` cross-references

2. **`drift-core/src/manager/manager.ts`**
   - Document execution lifecycle
   - Add examples for `run()`, `start()`, `resume()`
   - Document middleware usage

3. **`drift-core/src/plugins/plugin-registry.ts`**
   - Document plugin creation
   - Add plugin examples
   - Document plugin lifecycle

4. **`drift-core/src/services/service-injector.ts`**
   - Document service injection patterns
   - Add testing examples
   - Document service contracts

#### Medium Priority (Testing & Monitoring)
5. **`drift-testing/src/lib/recording-middleware.ts`**
   - Document recording/replay workflow
   - Add test examples

6. **`drift-core/src/monitoring/metrics-middleware.ts`**
   - Document metrics collection
   - Add performance monitoring examples

7. **`drift-core/src/monitoring/trace-middleware.ts`**
   - Document execution tracing
   - Add debugging examples

#### Low Priority (Advanced Features)
8. **`drift-core/src/errors/error-recovery.ts`**
   - Document error recovery strategies
   - Add retry/circuit breaker examples

9. **`drift-core/src/graph/graph-serialization.ts`**
   - Document import/export
   - Add serialization examples

**Enhancement Pattern:**
```typescript
/**
 * Brief description
 * 
 * Longer explanation of what this does and why you'd use it.
 * 
 * @example Basic usage
 * ```typescript
 * const example = new Example();
 * example.doSomething();
 * ```
 * 
 * @example Advanced usage
 * ```typescript
 * const example = new Example({ advanced: true });
 * example.doComplexThing();
 * ```
 * 
 * @param paramName - Description of parameter
 * @returns Description of return value
 * 
 * @see {@link RelatedClass} for related functionality
 * @see {@link https://example.com/guide | External Guide}
 */
```

---

### Phase 3: Generate & Test (Day 2 - 1 hour)

**Tasks:**
- [ ] Run `npm run docs:drift`
- [ ] Review generated documentation
- [ ] Test navigation and search
- [ ] Verify examples render correctly
- [ ] Check cross-references work

**Quality Checks:**
- [ ] All public APIs documented
- [ ] Examples are runnable
- [ ] Navigation is intuitive
- [ ] Search finds relevant content
- [ ] Mobile-friendly layout

---

### Phase 4: Deploy (Day 2 - 1 hour)

**GitHub Pages Setup:**

1. **Create deployment script:**
```bash
# scripts/deploy-drift-docs.sh
#!/bin/bash
npm run docs:drift
cd docs-drift
git init
git add -A
git commit -m 'Deploy Drift documentation'
git push -f git@github.com:quarry-systems/drift.git main:gh-pages
cd ..
```

2. **Configure GitHub Pages:**
   - Go to repository settings
   - Enable GitHub Pages
   - Set source to `gh-pages` branch
   - Custom domain: `drift.quarry-systems.com`

3. **Add CNAME file:**
```
# docs-drift/CNAME
drift.quarry-systems.com
```

**Deliverables:**
- [ ] Deployment script
- [ ] GitHub Pages configured
- [ ] Custom domain set up
- [ ] Documentation live at `drift.quarry-systems.com`

---

### Phase 5: Polish & Launch (Day 3 - 2 hours)

**Tasks:**
- [ ] Add "Edit on GitHub" links
- [ ] Set up analytics (optional)
- [ ] Create announcement
- [ ] Update main README to link to docs
- [ ] Add badge to README

**README Badge:**
```markdown
[![Documentation](https://img.shields.io/badge/docs-drift.quarry--systems.com-blue)](https://drift.quarry-systems.com)
```

---

## TypeDoc Configuration

### Current Configuration (`typedoc.json`)

```json
{
  "$schema": "https://typedoc.org/schema.json",
  "entryPoints": ["./drift-core/src/index.ts"],
  "out": "../../docs-drift",
  "name": "Drift - Managed Cyclic Graph",
  "readme": "./README.md",
  "excludePrivate": true,
  "excludeProtected": false,
  "excludeExternals": true,
  "excludeInternal": false,
  "theme": "default",
  "navigationLinks": {
    "GitHub": "https://github.com/quarry-systems/drift",
    "Examples": "https://github.com/quarry-systems/drift/tree/main/examples"
  },
  "categorizeByGroup": true,
  "categoryOrder": [
    "Graph Builder",
    "Execution",
    "Plugins",
    "Services",
    "Testing",
    "Monitoring",
    "Errors",
    "*"
  ],
  "sort": ["source-order"],
  "visibilityFilters": {
    "protected": false,
    "private": false,
    "inherited": true,
    "external": false
  },
  "searchInComments": true,
  "searchInDocuments": true
}
```

### Categories to Add

Use `@category` tags in TSDoc:

```typescript
/**
 * @category Graph Builder
 */
export class ManagedCyclicGraph { }

/**
 * @category Execution
 */
export class Manager { }

/**
 * @category Plugins
 */
export class PluginRegistry { }
```

---

## Documentation Structure

### Generated Site Structure

```
drift.quarry-systems.com/
├─ README (from libs/drift/README.md)
├─ Modules
│   ├─ drift-core
│   ├─ drift-contracts
│   ├─ drift-testing
│   └─ drift-ai-core
├─ Classes
│   ├─ ManagedCyclicGraph
│   ├─ Manager
│   ├─ PluginRegistry
│   └─ ...
├─ Interfaces
│   ├─ Ctx
│   ├─ Plugin
│   ├─ Middleware
│   └─ ...
├─ Functions
│   ├─ createMetrics
│   ├─ createTrace
│   └─ ...
└─ Search
```

---

## Content Priorities

### Must Have (Day 1-2)
1. ✅ Comprehensive README with quick start
2. ✅ TypeDoc configuration
3. [ ] Enhanced examples in `ManagedCyclicGraph`
4. [ ] Enhanced examples in `Manager`
5. [ ] Plugin system documentation

### Should Have (Day 2-3)
1. [ ] Testing guide examples
2. [ ] Monitoring examples
3. [ ] Service injection examples
4. [ ] Error recovery examples

### Nice to Have (Future)
1. [ ] Video tutorials
2. [ ] Interactive playground
3. [ ] Migration guides
4. [ ] Performance benchmarks

---

## Success Metrics

### Quality Metrics
- [ ] 100% of public API documented
- [ ] 80%+ of classes have examples
- [ ] All examples are tested and runnable
- [ ] Zero broken links
- [ ] Mobile-responsive layout

### Usage Metrics (Post-Launch)
- Page views per week
- Search queries (what are users looking for?)
- Time on page
- Bounce rate
- GitHub stars/forks

---

## Maintenance Plan

### Weekly
- [ ] Review new TSDoc comments in PRs
- [ ] Ensure examples are updated with code changes

### Monthly
- [ ] Regenerate and redeploy documentation
- [ ] Review analytics for popular pages
- [ ] Update examples based on user feedback

### Quarterly
- [ ] Major documentation review
- [ ] Add new examples for common use cases
- [ ] Update TypeDoc version

---

## Timeline Summary

| Day | Tasks | Hours | Status |
|-----|-------|-------|--------|
| **Day 1** | Setup + README + TSDoc enhancement | 6h | In Progress |
| **Day 2** | Generate + Deploy + Test | 2h | Pending |
| **Day 3** | Polish + Launch | 2h | Pending |
| **Total** | | 10h | |

---

## Next Steps

**Immediate (Today):**
1. ✅ Create TypeDoc config
2. ✅ Update README
3. ✅ Add npm script
4. Install TypeDoc: `npm install --save-dev typedoc`
5. Test generation: `npm run docs:drift`

**Tomorrow:**
1. Enhance TSDoc comments in core files
2. Generate documentation
3. Deploy to GitHub Pages
4. Test live site

**Day 3:**
1. Polish and final review
2. Launch announcement
3. Update main documentation roadmap

---

## Resources

- **TypeDoc Documentation:** https://typedoc.org
- **TSDoc Specification:** https://tsdoc.org
- **GitHub Pages:** https://pages.github.com
- **Example TypeDoc Sites:**
  - TypeORM: https://typeorm.io
  - Prisma: https://www.prisma.io/docs

---

## Notes

- Keep Bedrock on Mintlify (different audience, different needs)
- Drift users are developers who prefer API reference
- Can always add Mintlify later if needed
- Focus on shipping fast, iterate based on feedback
