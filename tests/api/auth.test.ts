#!/usr/bin/env ts-node
/**
 * /api/v1 authentication test
 *
 * Finds every route file under src/app/api/v1/ and checks that each exported
 * method answers 401 without a valid API key. A new route is covered
 * automatically. A revoked key is deleted from api_keys, so to the server it
 * is the same as an unknown key.
 *
 * Deploys nothing. Run with: npm run test:auth
 */

import * as fs from "fs";
import * as path from "path";
import { randomBytes } from "crypto";

const env = fs.readFileSync(path.join(__dirname, "../.env.test"), "utf-8");
const read = (name: string) => env.match(new RegExp(`^${name}=(.*)$`, "m"))?.[1].trim() ?? "";
const BASE_URL = read("NEXUS_BASE_URL").replace(/\/$/, "");
const API_KEY = read("NEXUS_API_KEY");

const API_DIR = path.join(__dirname, "../../src/app/api/v1");
const ZERO_ID = "00000000-0000-0000-0000-000000000000";

function findRoutes(dir: string): { method: string; url: string }[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return findRoutes(full);
    if (entry.name !== "route.ts") return [];
    const url = "/api/v1" + dir.slice(API_DIR.length).replace(/\[[^\]]+\]/g, ZERO_ID);
    const source = fs.readFileSync(full, "utf-8");
    const exported = source.match(/^export (?:async function|const) (?:GET|POST|PUT|PATCH|DELETE)\b/gm) ?? [];
    return exported.map((line) => ({ method: line.split(" ").pop()!, url }));
  });
}

let failed = 0;

async function expectStatus(label: string, expected: number, method: string, url: string, headers: Record<string, string>) {
  const res = await fetch(BASE_URL + url, { method, headers });
  if (res.status !== expected) {
    failed++;
    console.error(`❌ ${label}: ${method} ${url} returned ${res.status}, expected ${expected}`);
  }
}

async function main() {
  if (!BASE_URL || !API_KEY) throw new Error("NEXUS_BASE_URL and NEXUS_API_KEY must be set in tests/.env.test");

  const routes = findRoutes(API_DIR);
  if (routes.length === 0) throw new Error(`No routes found under ${API_DIR}`);

  const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
  const unknown = bearer(`nx_${randomBytes(16).toString("hex")}`);
  const spoofed = { "x-user-id": ZERO_ID, "x-api-key-id": ZERO_ID };
  const cases: [string, Record<string, string>][] = [
    ["no token", {}],
    ["malformed token", bearer("nx_short")],
    ["unknown key", unknown],
    ["unknown key + spoofed identity", { ...unknown, ...spoofed }],
    ["spoofed identity only", spoofed],
  ];

  for (const { method, url } of routes) {
    for (const [label, headers] of cases) await expectStatus(label, 401, method, url, headers);
  }

  // The middleware matcher skips paths that look like images
  await expectStatus("image-like path", 401, "DELETE", "/api/v1/workloads/x.png", { ...unknown, ...spoofed });
  // Positive control: the stack is up and a real key works
  await expectStatus("real key", 200, "GET", "/api/v1/test", bearer(API_KEY));

  console.log(`Checked ${routes.length} route methods with ${cases.length} bad credentials each. Failures: ${failed}`);
  if (failed) process.exit(1);
  console.log("✅  All passed");
}

main().catch((err) => {
  console.error("❌", err.message);
  process.exit(1);
});
