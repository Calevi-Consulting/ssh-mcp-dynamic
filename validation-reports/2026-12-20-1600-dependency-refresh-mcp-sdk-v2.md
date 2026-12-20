## Validation Report: Dependency refresh (MCP SDK v2, ssh2 2, TypeScript 7, Node 22+), 2.0.0
**Date**: 2026-12-20 16:00
**Commit**: pre-commit (branch chore/update-dependencies)
**Spec**: specs/005-dependency-refresh-mcp-sdk-v2.md
**Status**: PASSED (AC9: CI green on PR #6, run 50667095079: Node 22, 24, 26 and dependency audit)

### Phase 3: Tests
- Test suite: `npm test` after a clean `npm ci` (install scripts enabled, as in CI), Node 22.23.2
- Results: 28 passing, 0 failing (24 existing, 4 new in `test/stdio.test.ts`)
- Coverage: not measured (no coverage tooling in the project)
- New tests encode the MCP wire contract seen by clients (`initialize`, `tools/list`, `tools/call` isError result, `tools/call` JSON-RPC error) against the compiled server as a child process; no mocks. Mutation check: registering the list handler under another method made all 4 fail
- CI smoke command run locally: server name and `host key checking: strict` present
- `npm run build` with TypeScript 7.1.2: success, no `tsconfig.json` change. In the scratch prototype the emitted `dist/` was byte-identical to TypeScript 5.9.3 output
- Wire comparison SDK v1.32.3 vs v2.6.0 (scratch prototype): identical JSON-RPC responses for `initialize` and four `tools/call` cases
- Workflow YAML parsed with js-yaml (system package): both files parse; matrix `[22, 24, 26]`
- `npm publish --dry-run`: @calevi/ssh-mcp-dynamic 2.0.0, 10 files
- Not run locally: Node 24 and 26 (only Node 22 installed); covered by the CI matrix
- Status: PASSED

### Phase 4: Code Quality
- Dead code: none; `tsc --noUnusedLocals --noUnusedParameters` over src and test exits 0. The v1 schema imports were removed with their last use
- Duplication: none found
- Encapsulation: `test/stdio.test.ts` is 113 lines with one request helper; source changes are 3 import lines and 2 handler keys
- Refactorings: none
- Status: PASSED

### Phase 5: Security Review (via /ralph-security-review)
- Verdict: CONCERNS (Phase D advisory only)
- Quoted summary:
  - Phase A: `npm audit --audit-level=high`, npm 10.9.8: 0 vulnerabilities (main had 10: 2 critical, 3 high, 5 moderate). `npm audit signatures`: 19 verified registry signatures, 4 verified attestations
  - Phase B (AI-assisted, best-effort, not compliance evidence): clean in all categories. Host key note: `src/knownHosts.ts` unchanged; ssh2 1.17 to 2.0 changes touch `hostkeys-00@openssh.com` handling, not `hostVerifier`; integration tests over real handshakes pass for strict, accept-new, mismatch, hashed and off. `src/policy.ts` and `src/audit.ts` unchanged
  - Phase C: gitleaks 8.30.1 on the diff: 0 findings
  - Phase D (advisory): manifest and lockfile changed (24 packages added, all from registry.npmjs.org; install scripts still only `ssh2` and `cpu-features`; ssh2 `install.js` and `binding.gyp` identical between 1.17.0 and 2.0.0). `.github/workflows/*.yml` changed (action versions, matrix, `package-manager-cache: false`; no permission changes). `.claude/CLAUDE.md` changed (Environment text only; no hooks)
- Status: PASSED (CONCERNS acknowledged)

### Phase 5.5: Release Safety
- Change type: dependency and runtime-requirement change; breaking for consumers on Node 18 and 20 (major version 2.0.0). MCP wire behaviour unchanged
- Rollback plan: before release, revert the PR. After publishing 2.0.0, rollback is forward per the project npm rule: publish a fixed 2.0.x and `npm deprecate @calevi/ssh-mcp-dynamic@2.0.0 "<reason; use 2.0.x>"`; move `latest` if it still points at a deprecated version. Consumers on Node 18/20 pin `@calevi/ssh-mcp-dynamic@1.1.2` (documented in README). No unpublish planned
- Status: PASSED

### Overall
- All gates passed: YES
- Notes: release notes for v2.0.0 must state the Node 22 minimum and the 1.1.2 pin for older runtimes
