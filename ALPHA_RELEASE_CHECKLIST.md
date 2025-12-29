# Alpha Release Checklist

Pre-flight checklist for Drift v0.3.0-alpha.1 release.

---

## ✅ Package Configuration

- [x] **drift-core** - Updated to `0.3.0-alpha.1` with `publishConfig.tag: "alpha"`
- [x] **drift-contracts** - Updated to `0.3.0-alpha.1` with `publishConfig.tag: "alpha"`
- [x] **drift-testing** - Updated to `0.3.0-alpha.1` with `publishConfig.tag: "alpha"`
- [x] **drift-ai-core** - Updated to `0.3.0-alpha.1` with `publishConfig.tag: "alpha"`

---

## ✅ Documentation

- [x] **README.md** - Added alpha warning banner
- [x] **CHANGELOG.md** - Created with v0.3.0-alpha.1 release notes
- [x] **TypeDoc** - API reference generated and ready
- [x] **Guides** - 5 comprehensive guides created (getting-started, patterns, testing, architecture, advanced)

---

## ⏳ Pre-Publish Verification

### Build & Test
- [ ] Run `npm run build` - Verify all packages build successfully
- [ ] Run `npm run test` - Verify all tests pass
- [ ] Run `npm run lint` - Verify no critical lint errors
- [ ] Run `npm run docs:drift` - Verify documentation generates

### License Files
- [ ] Verify `LICENSE-AGPL` exists in `libs/drift/`
- [ ] Verify `LICENSE-COMMERCIAL.md` exists in `libs/drift/`
- [ ] Verify license headers in source files (optional for alpha)

### Package.json Verification
- [ ] All packages have correct version: `0.3.0-alpha.1`
- [ ] All packages have `publishConfig.access: "public"`
- [ ] All packages have `publishConfig.tag: "alpha"`
- [ ] All packages have correct `main` and `types` fields
- [ ] All packages have `author` and `license` fields

---

## 📦 Publishing

### Dry Run (Recommended)
```bash
# Test publish without actually publishing
cd libs/drift/drift-core
npm publish --dry-run --tag alpha

cd ../drift-contracts
npm publish --dry-run --tag alpha

cd ../drift-testing
npm publish --dry-run --tag alpha

cd ../drift-ai-core
npm publish --dry-run --tag alpha
```

### Actual Publish
```bash
# Publish each package with alpha tag
cd libs/drift/drift-core
npm publish --tag alpha

cd ../drift-contracts
npm publish --tag alpha

cd ../drift-testing
npm publish --tag alpha

cd ../drift-ai-core
npm publish --tag alpha
```

### Verify Published
```bash
# Check that packages are published with alpha tag
npm view @quarry-systems/drift-core@alpha
npm view @quarry-systems/drift-contracts@alpha
npm view @quarry-systems/drift-testing@alpha
npm view @quarry-systems/drift-ai-core@alpha
```

---

## 🎯 Post-Publish

### Git Tagging
```bash
# Tag the release
git tag -a v0.3.0-alpha.1 -m "Alpha release v0.3.0-alpha.1"
git push origin v0.3.0-alpha.1
```

### GitHub Release
- [ ] Create GitHub release for `v0.3.0-alpha.1`
- [ ] Copy CHANGELOG.md content to release notes
- [ ] Mark as "pre-release"
- [ ] Add installation instructions

### Announcement (Small Group)
- [ ] Share with trusted colleagues
- [ ] Post in internal Discord/Slack
- [ ] Request feedback on GitHub Discussions

---

## 🧪 Test Installation

After publishing, test that users can install:

```bash
# Create test directory
mkdir drift-alpha-test
cd drift-alpha-test
npm init -y

# Install alpha packages
npm install @quarry-systems/drift-core@alpha
npm install @quarry-systems/drift-contracts@alpha
npm install --save-dev @quarry-systems/drift-testing@alpha

# Verify installation
npm list @quarry-systems/drift-core
npm list @quarry-systems/drift-contracts
npm list @quarry-systems/drift-testing
```

---

## 📝 Known Issues to Document

Document these in GitHub Issues as "Known Issues - Alpha":

1. **Snapshot serialization not implemented** - Coming in beta
2. **Artifact store not implemented** - Coming in beta
3. **API may change** - Alpha software, breaking changes possible
4. **Limited production testing** - Use at your own risk

---

## 🚀 Next Steps After Alpha

1. **Monitor feedback** - Watch GitHub Issues and Discussions
2. **Fix critical bugs** - Address any blocking issues
3. **Start Phase 1 work** - Begin snapshot serialization + artifact store
4. **Plan beta release** - Target 3-4 weeks from alpha

---

## 📞 Support Channels

Set up before announcing:
- [ ] GitHub Issues enabled
- [ ] GitHub Discussions enabled
- [ ] Email for support questions (optional)
- [ ] Discord/Slack community (optional)

---

## ⚠️ Important Notes

**Before publishing:**
- Ensure you're logged into npm: `npm whoami`
- Ensure you have publish permissions for `@quarry-systems` scope
- Double-check version numbers - they cannot be unpublished once live
- Alpha tag prevents accidental installation - users must explicitly request `@alpha`

**After publishing:**
- Versions cannot be deleted from npm (only deprecated)
- Breaking changes are acceptable in alpha, but document them
- Respond to feedback quickly to build community trust
