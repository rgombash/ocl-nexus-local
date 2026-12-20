#!/usr/bin/env ts-node
/**
 * Checks that the login-free dashboard refuses DNS rebinding and cross-site
 * requests. Changes nothing. Run with: npm run test:browser
 */

import * as fs from "fs";
import * as path from "path";
import * as http from "http";

const env = fs.readFileSync(path.join(__dirname, "../.env.test"), "utf-8");
const base = new URL(env.match(/^NEXUS_BASE_URL=(.*)$/m)?.[1].trim() || "http://localhost:3000");

// http.request, because fetch() doesn't allow overriding Host
function status(method: string, url: string, headers: Record<string, string>): Promise<number> {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { hostname: base.hostname, port: base.port || 80, method, path: url, headers },
      (res) => {
        res.resume();
        resolve(res.statusCode ?? 0);
      }
    );
    req.on("error", reject);
    req.end(method === "GET" ? undefined : "{}");
  });
}

const evilHost = { host: `attacker.example:${base.port}` };
const evilOrigin = { origin: "http://attacker.example" };
const workloadOrigin = { origin: "http://inst-00000000.localhost" };
const ownOrigin = { origin: base.origin };
const action = { "next-action": "0".repeat(40), "content-type": "text/plain" };

// [label, method, path, headers, blocked]
const cases: [string, string, string, Record<string, string>, boolean][] = [
  ["rebinding: read API", "GET", "/api/config-sets", evilHost, true],
  ["rebinding: dashboard", "GET", "/dashboard", evilHost, true],
  ["rebinding: server action", "POST", "/dashboard/settings/keys", { ...evilHost, ...action }, true],
  ["rebinding: server action on image-like path", "POST", "/dashboard/settings/keys/x.png", { ...evilHost, ...action }, true],
  ["cross-site: create", "POST", "/api/config-sets", evilOrigin, true],
  ["cross-site: from a workload page", "POST", "/api/instances/deploy", workloadOrigin, true],
  ["cross-site: opaque origin", "POST", "/api/config-sets", { origin: "null" }, true],
  ["same origin read", "GET", "/api/config-sets", ownOrigin, false],
  ["no origin (CLI)", "GET", "/api/config-sets", {}, false],
  ["same origin write", "POST", "/api/instances/deploy", ownOrigin, false],
];

async function main() {
  let failed = 0;
  for (const [label, method, url, headers, blocked] of cases) {
    const code = await status(method, url, headers);
    // 403 is the guard's answer; allowed requests may fail later for other reasons
    const ok = blocked ? code === 403 || (url.endsWith(".png") && code === 404) : code !== 403;
    console.log(`${ok ? "✅" : "❌"} ${label}: ${code}`);
    if (!ok) failed++;
  }
  if (failed) process.exit(1);
}

main().catch((err) => {
  console.error("❌", err.message);
  process.exit(1);
});
