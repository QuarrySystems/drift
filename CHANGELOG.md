# Changelog

All notable changes to Drift will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.3.0-alpha.1] - 2024-12-28

### 🎉 Alpha Release

This is the first public alpha release of Drift. The API is subject to change.

### Added

**Core Features:**
- Graph execution engine with cyclic graph support
- Plugin system with typed service injection
- Service isolation via `ctx.services`
- Lifecycle hooks (`onInit`/`onDispose`)
- Auto-generated IDs for nodes and edges
- Middleware architecture for extensibility

**Error Handling:**
- 8 structured error types (MCGError, NodeExecutionError, ServiceError, etc.)
- Retry logic with exponential backoff
- Circuit breaker pattern implementation
- Fallback handling for graceful degradation
- Timeout protection
- Error context capture with stack traces

**Testing & Debugging:**
- Recording/Replay middleware for deterministic testing
- Service call recording and playback
- Mock service framework
- Test utilities in `@quarry-systems/drift-testing`

**Monitoring:**
- Performance monitoring middleware
- Node-level timing metrics
- Service call timing
- Metrics export (JSON format)

**Documentation:**
- TypeDoc API reference
- Getting Started guide
- Common Patterns guide
- Testing guide
- Architecture guide
- Advanced topics guide

### Known Limitations

**Not Yet Implemented (Coming in Beta):**
- Snapshot serialization for persistence
- Artifact store for non-JSON payloads
- Runtime service injection improvements
- Distributed execution (v2.0+)
- State persistence (v2.0+)

### Breaking Changes

None - this is the first release.

### Migration Guide

Not applicable - first release.

---

## Future Releases

### [0.3.0-beta.1] - Planned (3-4 weeks)

**Planned Features:**
- Snapshot serialization + artifact store
- Runtime service injection enhancements
- Commercial licensing clarity
- Migration guides

### [1.0.0] - Planned (8-12 weeks)

**Planned Features:**
- Complete plugin ecosystem
- Production battle-testing
- Performance optimizations
- Security audit
- Comprehensive examples

---

## Release Notes

### Installation

```bash
# Install alpha version
npm install @quarry-systems/drift-core@alpha
npm install @quarry-systems/drift-contracts@alpha
npm install --save-dev @quarry-systems/drift-testing@alpha
```

### Feedback

We welcome feedback! Please:
- Report issues on [GitHub Issues](https://github.com/quarry-systems/drift/issues)
- Join discussions on [GitHub Discussions](https://github.com/quarry-systems/drift/discussions)
- Follow development progress in our [roadmap](./PACKAGE_IMPLEMENTATION_ROADMAP.md)

### License

Dual licensed under AGPL-3.0 and Commercial License.
See [LICENSE-AGPL](./LICENSE-AGPL) and [LICENSE-COMMERCIAL.md](./LICENSE-COMMERCIAL.md) for details.
