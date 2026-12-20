## What and why

<!-- What does this change, and why? Link the issue: Fixes #N -->

## Checks

- [ ] The project builds and the relevant tests pass (`npm run lint`, and the `npm run test:*` suites for what you touched)
- [ ] If this changes the **REST or MCP interface** (routes, tools, arguments, response fields): I updated `docs/spec/` and it works the same in local and cloud mode (see [ADR 0004](../docs/adr/0004-local-and-cloud-are-separate-paths.md))
- [ ] If this changes the **security model** (ports, API key checks, NetworkPolicy, exposure): I linked the issue and the ADR, or added a new ADR (see [docs/adr/](../docs/adr/README.md))
- [ ] If this adds a published port: it keeps the `${NEXUS_BIND_ADDRESS:-127.0.0.1}` prefix
- [ ] If this adds an `/api/v1/*` route: its handler calls `authenticateApiRequest()`
- [ ] I updated the docs and `AGENTS.md` where behaviour changed
