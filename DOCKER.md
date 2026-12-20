# OCL Nexus Local — Docker Deployment

Run the entire OCL Nexus platform locally with a single command.

## Quick Start

### 1. Prerequisites
- Docker & Docker Compose installed
- 8GB+ RAM available
- Ports available: 3000 (app), 5432 (postgres), 6443 (k3s API), 80/443 (ingress), 8082 (pgweb, only if enabled)

### 2. Setup

```bash
# Add your own 32-character encryption key to .env (keeps an existing key).
# Docker Compose reads .env, not .env.local.
grep -qs '^ENCRYPTION_KEY=' .env || python3 -c "import secrets; print('ENCRYPTION_KEY=' + secrets.token_urlsafe(24)[:32])" >> .env
```

### 3. Launch

```bash
docker compose up -d
```

**What happens:**
- PostgreSQL starts and schema is auto-applied (~5 seconds)
- K3s cluster spins up (~2-3 minutes on first start, ~30 seconds on restart)
- Nexus app builds and starts (~30 seconds)
- Init script creates dev user and API key
- Services become available

**⏱️ Patience Required:** K3s needs time to start all system pods (CoreDNS, metrics-server, local-path-provisioner). Wait for `docker compose ps` to show all services as healthy.

### 4. Access

**Dashboard:** http://localhost:3000/dashboard  
No login required in local mode — you're automatically authenticated as the dev user.

**API Key:** Check init logs for your MCP API key:
```bash
docker compose logs nexus-init
```

Copy the API key from the output and add it to Claude Desktop config.

### 5. Configure Claude Desktop

Edit `~/Library/Application Support/Claude/claude_desktop_config.json` (macOS) or `%APPDATA%\Claude\claude_desktop_config.json` (Windows):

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

Replace `nx_YOUR_KEY_HERE` with the API key from step 4.

## Services

| Service | Port | Description |
|---------|------|-------------|
| `nexus-app` | 3000 | Next.js control plane |
| `nexus-db` | 5432 | PostgreSQL 16 |
| `nexus-k3s` | 6443, 80, 443 | K3s cluster + Traefik ingress |
| `nexus-init` | - | One-time initialization (exits after completion) |
| `nexus-node-cleaner` | - | One-shot removal of stale K3s nodes |
| `pgweb` | 8082 | Database web UI, no password (off unless `--profile pgweb`) |

## Management

### View Logs
```bash
docker compose logs -f nexus-app    # Application logs
docker compose logs -f nexus-k3s    # Kubernetes logs
docker compose logs nexus-init      # Init script output (includes API key)
```

### Restart Services
```bash
docker compose restart nexus-app    # Restart app only
docker compose restart              # Restart all services
```

### Stop Everything
```bash
docker compose down                 # Stop and remove containers
docker compose down -v              # Also remove volumes (DELETES DATA)
```

### Access K3s Cluster
```bash
# Get kubeconfig
docker compose exec nexus-k3s cat /shared/k3s/kubeconfig > kubeconfig.local

# Use kubectl
export KUBECONFIG=./kubeconfig.local
kubectl get nodes
kubectl get pods -A
```

### Re-run Initialization
```bash
# Safe to run multiple times (idempotent)
docker compose run --rm nexus-init
```

## Troubleshooting

### Port Conflicts
If ports 3000, 5432, 80, or 443 are already in use, edit `docker-compose.yml` and change the port mappings:

```yaml
ports:
  # Change the external port (3001), keep the internal one (3000) and the bind address
  - "${NEXUS_BIND_ADDRESS:-127.0.0.1}:3001:3000"
```

### K3s Not Starting
K3s requires privileged mode. Ensure Docker has necessary permissions:

```bash
docker compose logs nexus-k3s
```

If you see permission errors, try:
```bash
docker compose down
docker compose up -d --force-recreate nexus-k3s
```

### Database Connection Issues
Verify PostgreSQL is healthy:

```bash
docker compose ps
docker compose exec nexus-db psql -U nexus -d nexus -c "SELECT version();"
```

### App Not Starting
Check environment variables:

```bash
docker compose exec nexus-app env | grep -E "NEXUS_MODE|DATABASE_URL|ENCRYPTION_KEY"
```

Ensure `ENCRYPTION_KEY` in `.env` is exactly 32 ASCII characters.

### Workload stays in "Starting" (disk pressure)

K3s marks the node `DiskPressure` when the host disk passes about 90% used, and then schedules no new pods. Check with:

```bash
docker compose exec nexus-k3s kubectl describe node nexus-k3s | grep -i pressure
```

The fix is to free disk space (`docker system df` shows what Docker uses; `docker image prune` and `docker builder prune` remove what no container needs). See the next section if you can't.

### Running on a nearly full disk

You can make the kubelet evict at 1% free instead of about 10%. **Risk:** it no longer protects the host. If something else fills the disk, workloads and Docker fail with write errors, so watch `df -h /`.

Create `docker-compose.override.yml` next to `docker-compose.yml` (Compose loads it on its own, and git ignores it). A `command` list replaces the original, so it repeats the existing flags:

```yaml
services:
  nexus-k3s:
    command:
      - server
      - --node-name=nexus-k3s
      - --write-kubeconfig-mode=644
      - --tls-san=nexus-k3s
      - --bind-address=0.0.0.0
      - --https-listen-port=6443
      - --flannel-backend=vxlan
      - --kube-apiserver-arg=default-not-ready-toleration-seconds=30
      - --kube-apiserver-arg=default-unreachable-toleration-seconds=30
      - --kube-controller-manager-arg=node-monitor-grace-period=20s
      - --kubelet-arg=eviction-hard=imagefs.available<1%,nodefs.available<1%
      - --kubelet-arg=eviction-minimum-reclaim=imagefs.available=500Mi,nodefs.available=500Mi
```

Then recreate K3s (your data stays): `docker compose up -d --no-deps nexus-k3s`. Delete the file and run the same command to go back to the default. If you change the K3s flags in `docker-compose.yml` later, update your override to match.

### Reset Everything
**WARNING: This deletes all data**

```bash
docker compose down -v
docker compose up -d
```

## Development Mode

To run with hot reload (for development):

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up
# after changing npm packages: add --build -V
```

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│  Browser                                                     │
│    │                                                         │
│    ├─→ http://localhost:3000/dashboard → nexus-app (Next.js)│
│    │                                                         │
│    └─→ http://inst-abc.localhost → nexus-k3s (Traefik)      │
│                                      │                       │
│                                      └─→ Pod in K3s cluster  │
└─────────────────────────────────────────────────────────────┘

Services:
- nexus-app:  Next.js control plane (TypeScript)
- nexus-db:   PostgreSQL 16 (persistent data)
- nexus-k3s:  K3s cluster with Traefik ingress
- nexus-init: One-time setup (dev user + API key)
```

## Environment Variables

See `.env.local.example` for full list. Critical variables:

- `NEXUS_MODE=local` — Enables local mode (required)
- `DATABASE_URL` — Auto-configured for Docker network
- `ENCRYPTION_KEY` — set in `.env`, exactly 32 ASCII characters (not hex)
- `KUBECONFIG_PATH` — Auto-configured for shared volume
- `INFRA_DOMAIN=localhost` — Uses .localhost subdomains; set it in `.env` to change it

## Volumes

Data persists in Docker volumes:

- `nexus-db-data`: PostgreSQL database
- `nexus-k3s-data`: Kubernetes cluster state
- `shared-kubeconfig`: K3s kubeconfig (shared with app)

To back up the database:
```bash
docker compose exec nexus-db pg_dump -U nexus nexus > backup.sql
```

## Security Notes

**Local mode disables authentication and billing checks.** This is intentional for single-user development.

- All requests treated as dev user (`LOCAL_DEV_USER_ID`)
- Balance checks bypassed (unlimited credits)
- No session cookies or login flow
- API keys still validated for MCP access

All ports are published on `127.0.0.1` only. **Do not expose them to the internet or an untrusted network** — the dashboard has no login in local mode. `NEXUS_BIND_ADDRESS` changes the bind address; read [Network exposure](README.md#network-exposure) first.

The REST API (`/api/v1/*`) and MCP endpoint require an API key that exists in the database. Get one from `docker compose logs nexus-init` on first start, or create one under Dashboard → Settings → API Keys.

## Next Steps

1. Deploy a workload from the dashboard
2. Test MCP tools in Claude Desktop
3. Experiment with different blueprints (python-sandbox, nodejs-sandbox)
4. Check K3s cluster: `kubectl get pods -A`

## Support

- Docs: `/docs` route in the app
- Issues: GitHub repository
- Logs: `docker compose logs -f`
