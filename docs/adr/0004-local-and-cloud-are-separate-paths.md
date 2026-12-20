# 0004. Local and cloud are separate paths with one API contract

- **Status:** Accepted
- **Date:** 2026-12-20

## Context

This repository is a local-first fork of the hosted OCL Nexus platform. Some code still branches on `isLocalMode()`, and the cloud branches are not exercised here.

## Decision

Local and cloud are two separate development paths. The REST (`/api/v1/*`) and MCP (`/api/mcp/v1`) interfaces stay the same or as similar as possible between them, so agents and tests work against either. Cloud-only code is not removed yet. It may be removed from this repository later, and a compatible interface is what makes that safe.

## Consequences

- A change to a request, response, tool name or tool argument is a contract change. Record it in `docs/spec/` and apply it to both paths.
- Cloud-mode behaviour doesn't change unless a task says so.
- Changes can't be fully tested for cloud mode in this repository.
