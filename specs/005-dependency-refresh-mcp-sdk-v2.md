# 005 — Dependency refresh: MCP SDK v2, ssh2 2, TypeScript 7, Node 22+; 2.0.0

> **Note**: This work has no associated issue tracker ticket. Consider creating one for traceability.

## Status: INCOMPLETE

## Context

On 2026-12-20 `npm audit --audit-level=high` fails on `main`: 10 vulnerabilities (2 critical, 3 high, 5 moderate). They are in `@modelcontextprotocol/sdk` <=1.31.0 and in transitive dependencies it pulls in for HTTP transports this server does not use (`cross-spawn`, `proxy-addr`, `body-parser`, `zod`, `hono`, `@hono/node-server`, `fast-uri`, `ip-address`, `qs`). The CI audit gate therefore fails on the next pull request.

New major versions are available for every direct dependency:

| Package | Current | Latest | Breaking changes relevant here |
|---------|---------|--------|--------------------------------|
| `@modelcontextprotocol/sdk` | 1.30.0 | 1.32.3 | none (semver-minor) |
| `@modelcontextprotocol/server` (SDK v2) | n/a | 2.6.0 | package split; `setRequestHandler` takes a method string; requires Node >=20 |
| `ssh2` | 1.17.0 | 2.0.0 | drops Node <16, removes Pageant agent support, removes `zlib` from default compression; none used here |
| `typescript` | 5.9.3 | 7.1.2 | native compiler; removes `moduleResolution: node10`, `baseUrl`, `target: ES5` and similar; none set here |
| `@types/node` | 20.19.43 | 26.6.12 | tracks the Node API; aligned with `engines` instead of latest |
| `@types/ssh2` | 1.15.6 | 1.15.6 | no 2.x types published |
| `actions/checkout`, `actions/setup-node` | v4 | v7.0.1, v7.2.0 | node24 action runtime; credentials in a separate file; automatic cache limited to npm; dummy `NODE_AUTH_TOKEN` export removed |

A prototype in a scratch copy (SDK v2, ssh2 2.0.0, TypeScript 7.1.2) built without `tsconfig.json` changes, passed the 24 existing tests, passed the CI smoke command, and returned byte-identical JSON-RPC responses to SDK v1.32.3 for `initialize`, `tools/list` and four `tools/call` cases (denied host, missing parameter, unknown tool, missing key file). SDK v2 reduces the production dependency tree from 101 to 12 packages; none of the packages behind the current advisories remain.

Node 18 reached end of life on 2025-04-30 and Node 20 on 2026-04-30. Supported lines on 2026-12-20 are 22, 24 and 26. Raising `engines` is a breaking change for consumers, so the package moves to 2.0.0.

## Requirements

- R1. `@modelcontextprotocol/sdk` is replaced by `@modelcontextprotocol/server` ^2.6.0. `src/index.ts` imports `Server` from `@modelcontextprotocol/server` and `StdioServerTransport` from `@modelcontextprotocol/server/stdio`, and registers handlers with `"tools/list"` and `"tools/call"`. `src/tools.ts` imports the `Tool` type from `@modelcontextprotocol/server`.
- R2. `ssh2` ^2.0.0. No source change is expected; host key verification still goes through `hostVerifier` and `algorithms.serverHostKey`.
- R3. `typescript` ^7.1.2. `tsconfig.json` changes only if the compiler requires it.
- R4. `engines.node` is `>=22`; `@types/node` is ^22 to match, so the compiler rejects Node APIs newer than the supported minimum. `@types/ssh2` stays at 1.15.6.
- R5. CI test matrix is Node 22, 24 and 26. The smoke test, including the `host key checking: strict` assertion, is unchanged.
- R6. `actions/checkout@v7` and `actions/setup-node@v7` in `ci.yml` and `publish.yml`.
- R7. A new `test/stdio.test.ts` starts the compiled server as a child process and checks the MCP wire contract over stdio: `initialize` (server name, `tools` capability), `tools/list` (`ssh_exec`, `ssh_sudo_exec`), `tools/call` to a host outside the allowlist (result with `isError: true`, no SSH connection), and `tools/call` without `command` (JSON-RPC error `-32603`).
- R8. Version 2.0.0 in `package.json` and `package-lock.json`. README states Node.js 22+, pins `@calevi/ssh-mcp-dynamic@2.0.0` and `#v2.0.0`, and lists the new CI matrix. The Environment section of `.claude/CLAUDE.md` reflects the new engines and matrix.
- R9. `npm audit --audit-level=high` exits 0.

## Acceptance Criteria

- [x] AC1. `npm ls --depth=0` shows `@modelcontextprotocol/server@2.6.x`, `ssh2@2.0.x`, `typescript@7.1.x`, `@types/node@22.x`, `@types/ssh2@1.15.6`; `npm ls @modelcontextprotocol/sdk` reports it absent.
- [x] AC2. `npm run build` succeeds with TypeScript 7.1.2.
- [x] AC3. `npm test` passes: the 24 existing tests, including the integration tests that run real SSH handshakes against an in-process `ssh2` server (host key strict, accept-new, mismatch, hashed entry, off), plus the stdio tests of R7 against the real compiled server.
- [x] AC4. `npm audit --audit-level=high` exits 0.
- [x] AC5. The CI smoke command, run locally against `dist/index.js`, prints the server name and `host key checking: strict`.
- [x] AC6. `package.json` engines is `>=22`; `ci.yml` matrix is `[22, 24, 26]`; README and `.claude/CLAUDE.md` state the same.
- [x] AC7. Both workflows use `actions/checkout@v7` and `actions/setup-node@v7`, and both YAML files parse.
- [x] AC8. `package.json` and lockfile report 2.0.0; README references `@calevi/ssh-mcp-dynamic@2.0.0` and `#v2.0.0`.
- [ ] AC9. CI is green on this spec's pull request.

## Risks & Assumptions

- **Rollback**: before release, revert the PR. After 2.0.0 is published, rollback is forward per the project's npm rule: publish a fixed 2.0.x and `npm deprecate` the bad version. Users who cannot move stay on 1.1.x, which remains on the registry; `latest` would move only if 2.0.0 itself were deprecated.
- **Consumers on Node 18 or 20**: an unpinned `npx -y @calevi/ssh-mcp-dynamic` resolves to 2.0.0. npm prints an `EBADENGINE` warning but does not refuse unless `engine-strict` is set. Release notes must name Node 22 as the minimum and `@1.1.2` as the pin for older runtimes.
- **TypeScript 7 binary**: the compiler ships as per-platform optional packages. `npm ci --omit=optional` would leave `tsc` without a binary; CI does not use that flag. This affects only builds from source (`prepare`, GitHub installs), not the published tarball.
- **ssh2 2.0 and host key verification**: the change log between 1.17.0 and 2.0.0 touches the `hostkeys-00@openssh.com` handling (unparseable keys skipped, duplicates removed), not the `hostVerifier` callback. The integration tests (AC3) cover strict refusal, accept-new, mismatch and hashed entries over real handshakes.
- **`@types/ssh2` describes 1.x**: types still accept the removed Pageant agent value; the code does not use it.
- **Assumption**: SDK v2's low-level `Server` advertises declared capabilities verbatim (per its migration guide), so `initialize` still reports `{"tools":{}}`; checked by R7.

## Alternatives Considered

- Staying on SDK 1.32.3 within `^1`: fixes the advisories without a major release; rejected because the HTTP transport dependencies behind this round of advisories would remain in the tree.
- `engines >=20`: the SDK v2 minimum; rejected because Node 20 is past end of life.
