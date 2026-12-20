/**
 * HTTP request to a workload through the local cluster's ingress, for
 * nexus_fetch in local mode.
 *
 * The workload's public name (inst-x.localhost) resolves to the app container
 * itself from in here, so we connect to the K3s node named in the kubeconfig
 * and send the public name as the Host header. fetch() can't override Host,
 * hence node:http.
 *
 * No Authorization header: the local ingress has no auth, so the API key would
 * only reach the workload's own code.
 */

import { request } from "node:http";
import { getLocalKubeconfig } from "@/lib/nexus/client";

/** Enough bytes to fill the tool's 512 K character cap in any encoding. */
const MAX_BYTES = 4 * 512 * 1024;
const TIMEOUT_MS = 30_000;

function ingressHostname(): string {
  const server = getLocalKubeconfig().match(/server:\s*(\S+)/)?.[1];
  if (!server) throw new Error("No cluster server found in kubeconfig");
  return new URL(server).hostname;
}

export async function fetchViaLocalIngress(
  publicHost: string,
  path: string,
  init: { method: string; contentType: string; body?: string }
): Promise<Response> {
  // The path is caller-supplied: it must not be able to change the host
  if (!path.startsWith("/")) throw new Error("path must start with '/'");
  if (init.body !== undefined && init.method === "GET") {
    throw new Error("Request with GET/HEAD method cannot have body.");
  }
  const url = new URL(`http://${publicHost}${path}`); // percent-encodes the path

  const headers: Record<string, string | number> = {
    Host: publicHost,
    "Content-Type": init.contentType,
  };
  if (init.body !== undefined) headers["Content-Length"] = Buffer.byteLength(init.body);

  const signal = AbortSignal.timeout(TIMEOUT_MS);

  return new Promise((resolve, reject) => {
    const fail = (e: Error) =>
      reject(signal.aborted ? new Error(`Request timed out after ${TIMEOUT_MS / 1000} s`) : e);

    const req = request(
      {
        hostname: ingressHostname(),
        port: 80,
        method: init.method,
        path: url.pathname + url.search,
        headers,
        signal,
      },
      (res) => {
        const chunks: Buffer[] = [];
        let size = 0;
        const done = () => {
          const status = res.statusCode ?? 502;
          const responseHeaders = new Headers();
          for (const name of ["content-type", "location"]) {
            const value = res.headers[name];
            if (typeof value === "string") responseHeaders.set(name, value);
          }
          const bodyless = status === 204 || status === 205 || status === 304;
          resolve(
            new Response(bodyless ? null : Buffer.concat(chunks), { status, headers: responseHeaders })
          );
        };
        res.on("data", (chunk: Buffer) => {
          chunks.push(chunk);
          size += chunk.length;
          if (size > MAX_BYTES) {
            done();
            req.destroy();
          }
        });
        res.on("end", done);
        res.on("error", fail);
      }
    );
    req.on("error", fail);
    req.end(init.body);
  });
}
