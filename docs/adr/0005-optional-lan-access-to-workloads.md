# 0005. Optional LAN access to workloads

- **Status:** Proposed
- **Date:** 2026-12-20
- **Discussion:** link the Proposal issue here when it is opened

## Context

Workloads are reachable only from the machine that runs the stack ([ADR 0001](0001-bind-ports-to-loopback.md)). Home-lab users want to open a workload from another device, such as a phone or a second computer, without exposing the dashboard.

Today the only way to do that is `NEXUS_BIND_ADDRESS`, which publishes every port: the dashboard, the API, Postgres and the Kubernetes API, none of which have a login worth the name on a network. That is too much to ask anyone to accept for a web page served by a sandbox.

## Decision

Strict local access stays the default and stays the supported configuration. Nothing changes for anyone who doesn't opt in.

LAN access is an opt-in add-on, not a new `NEXUS_MODE` value:

- It is off unless the user turns it on explicitly, for example by adding a `docker-compose.lan.yml` override and setting `NEXUS_LAN_DOMAIN`.
- It exposes **workload ingress only** (ports 80 and 443 of the K3s ingress). The dashboard, REST and MCP API, Postgres, pgweb and the Kubernetes API stay on loopback.
- Workloads get a second host name under `NEXUS_LAN_DOMAIN`, besides the `localhost` one.
- **Access is by host name, through wildcard local DNS** (router, Pi-hole or dnsmasq: one rule such as `address=/homelab.lan/192.168.0.10`). The docs give an example. Routing stays by `Host` header, as today.
- Docs state the limits next to the setting, and SECURITY.md lists them (see Consequences).

This ADR does not supersede ADR 0001: loopback remains the default for every port.

## Consequences

Limits the docs must state:

- **No authentication on workload URLs.** Anyone on the same network can use every workload that is exposed, including a service that runs commands.
- **Routing is by `Host` header**, which a client can set to any name. It selects a workload, it does not protect one.
- **No TLS.** Traffic is plain HTTP on the LAN.
- **Needs wildcard DNS** for the LAN domain on your network.
- **Existing workloads need a redeploy** to get the second host name.
- **All or nothing** unless the open question on per-workload control is resolved.
- Workload code can still use the dashboard-facing network only as before: the NetworkPolicy from [ADR 0003](0003-block-private-ranges-for-workloads.md) is unchanged.

Open questions, to settle before this becomes Accepted:

1. Expose every workload, or let the user choose per workload (private by default, shared on request)?
2. Offer an optional shared token or basic-auth layer in front of the ingress?
3. Which address does the ingress bind to: a named LAN interface, or all of them?

Alternatives rejected:

- **Using `NEXUS_BIND_ADDRESS` for this.** It exposes the control plane too.
- **A third `NEXUS_MODE`.** Code treats anything that isn't `local` as cloud mode, so a new value would silently take cloud paths.

Rejected for the first version, to keep it simple (revisit if people ask):

- **Plain IP access.** Routing is by host name, so an IP matches nothing. A single default workload would be confusing (workload 1 works by IP, workload 2 doesn't). A port per workload needs Compose to publish a port range plus allocation and cleanup code. Path prefixes (`/inst-x/`) break many apps.
- **Public wildcard DNS with the IP in the name** (sslip.io style). It needs internet, many routers drop answers that point to private IPs, and workload names go to a public resolver. Docs may mention it as a workaround. It isn't supported.
- **Hosts-file entries.** They work, but every new workload needs a new line on every device.
