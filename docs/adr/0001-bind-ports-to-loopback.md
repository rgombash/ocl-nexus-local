# 0001. Publish every port on 127.0.0.1 by default

- **Status:** Accepted
- **Date:** 2026-12-20

## Context

Local mode has no login on the dashboard. Docker Compose published its ports on all interfaces, so anyone on the same network could run commands in workloads, change the database and use the Kubernetes API.

## Decision

Every published port binds to `${NEXUS_BIND_ADDRESS:-127.0.0.1}`. Exposing the stack is an explicit opt-in through that variable, with a warning in the docs. Any new port keeps the prefix.

## Consequences

- Other devices can't reach the dashboard or workload URLs without opting in.
- On Docker Engine older than 28.0, hosts on the same network segment may still reach loopback-published ports. This is documented in SECURITY.md.
- The setting applies to every port at once. A mode that exposes only workloads is deferred.
