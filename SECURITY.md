# Security Policy

## Reporting a Vulnerability

**Please do not open a public GitHub issue for security vulnerabilities.**

If you discover a security issue — including vulnerabilities in the K8s provisioning logic, API authentication, encryption handling, or MCP tool implementation — please report it by email:

**support@oclnexus.com**

Include as much detail as possible:
- A description of the vulnerability and its potential impact
- Steps to reproduce
- Any proof-of-concept code (if applicable)

You will receive an acknowledgement within 48 hours. We aim to assess and remediate confirmed vulnerabilities promptly and will keep you informed throughout the process.

## Scope

This policy covers the OCL Nexus Local codebase. It runs as a **local single-user tool** — there is no multi-tenancy, no external authentication server, and no cloud infrastructure in the default configuration. The primary security surface is:

- The MCP endpoint (`/api/mcp/v1`) and REST API (`/api/v1/`) — Bearer token validation
- The K8s provisioning layer — namespace isolation, NetworkPolicy enforcement
- The Configuration Vault — AES-256-GCM encryption of stored secrets
- The web shell and execute endpoints — pod-level command execution

## Security Model and Known Limitations

OCL Nexus Local is meant for one person on their own machine. It has not had an independent security audit.

**Access to the platform**

- The dashboard and its internal API have **no login**. Any user or program on your machine can use them.
- Ports are published on `127.0.0.1` only. Setting `NEXUS_BIND_ADDRESS` removes that protection for every port.
- The dashboard refuses foreign `Host` and `Origin` headers, to stop other web pages from driving it. This does not protect pgweb.
- The REST API and MCP endpoint require an API key. A key gives full control of your workloads.
- Postgres uses a default password. pgweb, which is off by default, has no password.
- On Docker Engine older than 28.0, hosts on your network segment may reach ports published on `127.0.0.1`.

**What a sandbox is isolated from**

- A NetworkPolicy blocks private address ranges, which covers the dashboard, the Kubernetes API, your host and your LAN. It is applied when a workload is deployed.
- Postgres and pgweb are on a Docker network that the cluster is not attached to.

**What a sandbox is not isolated from**

- **The public internet.** Code in a sandbox can send out anything it can read, including config set variables attached to it.
- **Other sandboxes.** All your workloads share one namespace and can reach each other.
- **A kernel or container escape.** Sandboxes are containers, not virtual machines, and their user has passwordless `sudo` inside them. K3s runs in a **privileged** Docker container, so escaping into it can mean control of your host. Don't rely on this stack to contain hostile code.

**Secrets at rest**

- Without your own `ENCRYPTION_KEY`, a key that is public in this repository is used.
- Variables synced to the cluster are stored as ordinary Kubernetes Secrets, which K3s does not encrypt by default.

**Dependencies**

- The app uses Next.js 14, which has open security advisories that are only fixed in later major versions. `npm audit` lists them. The image optimizer is turned off.

## Supported Versions

Security fixes are applied to the latest release on `main` only.
