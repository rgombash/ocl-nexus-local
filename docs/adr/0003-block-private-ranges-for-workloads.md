# 0003. Workloads can't reach private address ranges in local mode

- **Status:** Accepted
- **Date:** 2026-12-20

## Context

Sandboxes run code chosen by an AI agent. A probe from inside a sandbox reached the dashboard, the database, pgweb, the Kubernetes API, the kubelet and the host's LAN. Excluding only the cluster CIDRs in the NetworkPolicy didn't block the API server, because its service IP is rewritten to the node IP first.

## Decision

In local mode the `nexus-isolation` NetworkPolicy also excludes `10/8`, `172.16/12`, `192.168/16`, `100.64/10` and `169.254/16`. Postgres and pgweb are on a Docker network that K3s is not attached to. The policy is applied on every deploy.

## Consequences

- Workloads reach the public internet and each other, but not services you run locally.
- Workloads still share one namespace and can reach each other. Containers are not a sandbox against a kernel escape (see SECURITY.md).
- Workloads deployed before an upgrade keep the old policy until the next deploy.
