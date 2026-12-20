# OCL Nexus Local

OCL Nexus Local is an open-source compute fabric that provides a frictionless, local-first environment for agentic development. Built on a single-node K3s architecture via Docker Compose, it allows developers to provision isolated Ubuntu sandboxes with native Model Context Protocol (MCP) support directly on their own hardware. Designed for 100% parity with the OCL Nexus cloud platform, it enables AI agents to autonomously manage the full lifecycle of micro-workloads—from code shipment and dependency scaling to real-time service orchestration—without the complexity of manual infrastructure management.

> For live internet workloads requiring 24/7 availability and high-performance compute on dedicated EU-based NVMe infrastructure, visit [oclnexus.com](https://oclnexus.com).

## Prerequisites

- **Docker Desktop** or Docker Engine + Docker Compose
- **8 GB+ RAM** (allocate in Docker Desktop → Settings → Resources)
- **10 GB disk space**
- **macOS, Linux, or Windows** (WSL2 required on Windows)

## Quick Start

### 1. Set your encryption key

Stored secrets are encrypted with `ENCRYPTION_KEY`, which must be **exactly 32 ASCII characters**. If you don't set one, a default that is public in this repository is used.

Docker Compose reads it from a `.env` file next to `docker-compose.yml` (**not** from `.env.local`). This adds a key to it, unless it already has one:

```bash
grep -qs '^ENCRYPTION_KEY=' .env || python3 -c "import secrets; print('ENCRYPTION_KEY=' + secrets.token_urlsafe(24)[:32])" >> .env
```

> **Existing install?** Secrets saved under the old key can't be decrypted with a new one. Re-enter your Config Vault variables after changing it.

### 2. Check it was picked up

```bash
docker compose config | grep ENCRYPTION_KEY
```

### 3. Start the stack

```bash
docker compose up -d
```

**First-time startup takes 3–5 minutes** — K3s must pull system images (CoreDNS, Traefik, metrics-server) and initialise the cluster. Subsequent starts take ~30 seconds.

### 4. Retrieve your API key

```bash
docker compose logs nexus-init | grep -A 5 "nx_"
```

Copy the `nx_...` key — it is shown only once and is required for MCP and REST API access.

### 5. Open the dashboard

**http://localhost:3000/dashboard** — no login required.

---

## Network exposure

All published ports (80, 443, 3000, 5432, 6443, and 8082 if you enable pgweb) listen on `127.0.0.1` only, so other machines can't reach the stack.

> **Warning:** the dashboard and its internal API have no login in local mode, and Postgres and pgweb use a default password. Anyone who can reach these ports can run commands in your workloads, read and change the database, and use the Kubernetes API.

To expose the stack anyway, on a network where you trust every device, set `NEXUS_BIND_ADDRESS` in your shell or in a `.env` file next to `docker-compose.yml` (Docker Compose does not read `.env.local` for this):

```bash
NEXUS_BIND_ADDRESS=0.0.0.0 docker compose up -d
```

This applies to every published port. The dashboard answers to `localhost` and IP addresses; to use a host name, also list it in `NEXUS_ALLOWED_HOSTS`. Use a specific interface address instead of `0.0.0.0` to limit it to one network. On Docker Engine older than 28.0, hosts on the same network segment may be able to reach ports published on `127.0.0.1`, so upgrade if yours is older.

---

### What workloads can reach

Workloads can reach the public internet and other workloads. A NetworkPolicy blocks private address ranges, which covers the dashboard, the Kubernetes API, your host and your LAN, so a workload also can't call services you run locally. Postgres and pgweb are on a separate Docker network.

### Upgrading an existing install

```bash
docker compose --profile pgweb down   # keeps your data (no -v)
docker compose up -d --build
```

Without `--build` the old application image keeps running. The new NetworkPolicy is applied the next time you deploy a workload, so deploy one (any blueprint) after upgrading.

---

## Workload DNS

Workload URLs use plain HTTP and have **no authentication**: whoever can reach port 80 can reach your services.

Deployed workloads are served at `http://inst-{id}.{INFRA_DOMAIN}`. The default `INFRA_DOMAIN` is `localhost`.

| Platform | `*.localhost` resolves? | What to do |
|----------|------------------------|------------|
| Linux (Ubuntu 20.10+, Debian 11+, Fedora 33+) | Yes — systemd-resolved | Nothing |
| Linux (older) | No | See Option B below |
| macOS | No | See Option B below |
| Windows WSL2 | Yes — inherits Linux resolver | Nothing |
| Windows native | No | Use Option A below |

### Option A — Zero config, needs internet: `localtest.me`

`*.localtest.me` is a public DNS service that resolves every subdomain to `127.0.0.1`.

Add it to the `.env` file next to `docker-compose.yml` (Docker Compose does **not** read `.env.local`), then recreate the app:

```bash
echo 'INFRA_DOMAIN=localtest.me' >> .env
docker compose up -d
```

Workloads deployed before the change keep their old host name; delete and redeploy them.

Some routers and DNS servers drop public answers that point to `127.0.0.1`. If `ping test.localtest.me` can't resolve the name, use Option B.

Workloads become accessible at `http://inst-{id}.localtest.me`.

### Option B — Offline: configure wildcard DNS for `*.localhost`

**macOS** (one-time, 3 commands):
```bash
brew install dnsmasq
echo "address=/.localhost/127.0.0.1" >> $(brew --prefix)/etc/dnsmasq.conf
brew services start dnsmasq
sudo mkdir -p /etc/resolver
echo "nameserver 127.0.0.1" | sudo tee /etc/resolver/localhost
```

**Linux (older, no systemd-resolved):**
```bash
sudo apt install dnsmasq
echo "address=/.localhost/127.0.0.1" | sudo tee /etc/dnsmasq.d/localhost-wildcard.conf
sudo systemctl restart dnsmasq
```

Keep `INFRA_DOMAIN=localhost` (the default) after either step.

---

## MCP Integration (Claude Desktop)

Edit your Claude Desktop config:

- **macOS:** `~/Library/Application Support/Claude/claude_desktop_config.json`
- **Windows:** `%APPDATA%\Claude\claude_desktop_config.json`

```json
{
  "mcpServers": {
    "ocl-nexus-local": {
      "command": "npx",
      "args": [
        "-y", "mcp-remote@0.18.1",
        "http://localhost:3000/api/mcp/v1",
        "--header", "Authorization:${AUTH_HEADER}"
      ],
      "env": { "AUTH_HEADER": "Bearer nx_YOUR_KEY_HERE" }
    }
  }
}
```

Claude Desktop only starts local (stdio) servers from this file, so the example uses the third-party [`mcp-remote`](https://www.npmjs.com/package/mcp-remote) bridge. It needs Node.js, and it sees your API key.

Replace `nx_YOUR_KEY_HERE` with the key from step 4 and restart Claude Desktop.

**Verify the connection:**
```bash
curl -X POST http://localhost:3000/api/mcp/v1 \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -H "Authorization: Bearer nx_YOUR_KEY_HERE" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' \
  | grep '^data:' | sed 's/^data: //' | python3 -m json.tool
```

You should see 15 MCP tools listed (`nexus_deploy`, `nexus_list_workloads`, `nexus_execute_command`, etc.).

> The `Accept: application/json, text/event-stream` header is required. Omitting it returns a 406 Not Acceptable error.

---

## What's Running

| Service | URL | Purpose |
|---------|-----|---------|
| Dashboard | http://localhost:3000/dashboard | Deploy and manage workloads |
| MCP API | http://localhost:3000/api/mcp/v1 | Claude Desktop / agent integration |
| REST API | http://localhost:3000/api/v1/ | Machine-to-machine workload control |
| K3s API | https://localhost:6443 | Kubernetes control plane |
| pgweb | http://localhost:8082 | PostgreSQL web UI (opt-in, no password) |
| Workloads | http://inst-{id}.localhost | Deployed sandboxes |

---

## Developer Mode (Hot Reload)

For iterating on the platform itself, a dev compose override mounts the source tree live and runs `npm run dev` instead of the pre-built production server:

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up
```

File changes in `src/` are reflected in the browser within ~1 second. No container restart needed.

If you add or remove npm packages, rebuild the image to re-run `npm ci` (`-V` replaces the old `node_modules` volume):

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build -V nexus-app
```

---

## Testing

Integration tests live in `tests/`. They run against a live stack.

### Setup

```bash
cp tests/.env.test.example tests/.env.test
```

Edit `tests/.env.test` — set your API key (from step 4 of Quick Start) and confirm the URLs match your setup:

```env
NEXUS_API_KEY=nx_your_key_here
NEXUS_BASE_URL=http://localhost:3000
INFRA_DOMAIN=localhost
```

### Run

```bash
npm run test:browser    # Cross-site and DNS rebinding checks
npm run test:auth       # REST API authentication
npm run test:api        # M2M lifecycle: deploy → upload → execute → delete
npm run test:python     # Flask service mode + public URL access
npm run test:node       # Express service mode + public URL access
npm run test:discovery  # Blueprint list API
npm run test:ui         # UI path: deploy → poll → restart → delete
```

All tests clean up after themselves. Set `SKIP_CLEANUP=true` in `tests/.env.test` to preserve instances for inspection.

See [tests/README.md](tests/README.md) for full details.

---

## Common Commands

```bash
# Status
docker compose ps

# Logs
docker compose logs -f nexus-app
docker compose logs nexus-k3s

# Stop (keeps data)
docker compose down

# Stop and delete all data
docker compose down -v

# Inspect the K3s cluster
docker compose exec nexus-k3s kubectl get pods -A
docker compose exec nexus-k3s kubectl get ingress -A
```

---

## Advanced

### Access the Kubernetes cluster from the host

```bash
docker compose exec nexus-k3s cat /shared/k3s/kubeconfig > kubeconfig.local
export KUBECONFIG=./kubeconfig.local
kubectl get nodes
kubectl get pods -A
```

### Database access

```bash
# psql CLI
docker compose exec nexus-db psql -U nexus -d nexus

# pgweb UI (off by default, no password)
docker compose --profile pgweb up -d
open http://localhost:8082
```

### Backup and restore

```bash
# Backup
docker compose exec nexus-db pg_dump -U nexus nexus > backup.sql

# Restore
docker compose exec -T nexus-db psql -U nexus nexus < backup.sql
```

---

## Troubleshooting

### Port conflict (3000, 80, or 443 already in use)

Edit `docker-compose.yml` and change the host-side port:
```yaml
ports:
  - "${NEXUS_BIND_ADDRESS:-127.0.0.1}:3001:3000"   # keep the bind address; dashboard now on port 3001
```

### K3s won't start / keeps restarting

1. Increase Docker memory to **8 GB minimum** (Docker Desktop → Settings → Resources).
2. Force-recreate the container: `docker compose up -d --force-recreate nexus-k3s`

### Workload returns 404 immediately after deploy

Traefik may still be starting. Wait 30–60 seconds after K3s reports healthy, then retry. Traefik pulls its image (~130 MB) on first run.

### Lost your API key

A key is printed only once, when it is created. Make a new one under **Dashboard → API Keys** (http://localhost:3000/dashboard/settings/keys).

### Database connection error

Wait for `nexus-db` to reach the **healthy** state (not just "running"):
```bash
docker compose ps   # check STATUS column
docker compose restart nexus-db nexus-app
```

### Workload stays in "Starting" (disk pressure)

If the host disk is almost full (about 90% used), K3s refuses to schedule new pods. Check:

```bash
docker compose exec nexus-k3s kubectl describe node nexus-k3s | grep -i pressure
docker compose exec nexus-k3s kubectl get pods -A   # your pod is Pending
```

`DiskPressure True` means that is the cause. Free disk space, and the pod starts within a minute or two. If you can't, see [Running on a nearly full disk](DOCKER.md#running-on-a-nearly-full-disk).

### Full reset (deletes all workload data)

```bash
docker compose down -v
docker compose up -d
docker compose logs nexus-init | grep "nx_"   # retrieve new API key
```

---

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                        Your Machine                         │
│                                                             │
│  ┌───────────────────────────────────────────────────────┐  │
│  │  Docker Compose                                       │  │
│  │                                                       │  │
│  │  ┌────────────┐  ┌────────────┐  ┌────────────────┐   │  │
│  │  │ nexus-app  │  │ nexus-db   │  │   nexus-k3s    │   │  │
│  │  │ (Next.js)  │  │ (Postgres) │  │ K3s + Traefik  │   │  │
│  │  │ Port 3000  │  │ Port 5432  │  │  Port 80/443   │   │  │
│  │  └────────────┘  └────────────┘  └────────────────┘   │  │
│  │                                                       │  │
│  │  ┌────────────────────────────────────────────────┐   │  │
│  │  │  Volumes: nexus-db-data, nexus-k3s-data        │   │  │
│  │  └────────────────────────────────────────────────┘   │  │
│  └───────────────────────────────────────────────────────┘  │
│                                                             │
│  Dashboard  → http://localhost:3000/dashboard               │
│  Workloads  → http://inst-{id}.localhost                    │
└─────────────────────────────────────────────────────────────┘
```

---

## Related files

| File | Purpose |
|------|---------|
| `QUICKSTART.md` | Condensed setup reference |
| `DOCKER.md` | Advanced Docker configuration |
| `AGENTS.md` | Architecture and API reference for agents and contributors |
| `.env.local.example` | Annotated environment variable template |
| `docker-compose.dev.yml` | Dev mode override (hot reload) |

## Community

- **Discord:** [Join the #ocl-nexus-local channel](https://discord.gg/vukKe4XAbp)
- **Issues:** [GitHub Issues](https://github.com/rgombash/ocl-nexus-local/issues) for bugs and feature requests
- **Security:** See [SECURITY.md](SECURITY.md) — please email rather than opening a public issue for vulnerabilities
- **Contributing:** See [CONTRIBUTING.md](CONTRIBUTING.md)

## License

This project is licensed under the GNU Affero General Public License v3.0 (AGPL-3.0). See the [LICENSE](LICENSE) file for details.
