/**
 * Caller identity for /api/v1/* route handlers.
 *
 * Local mode: the handler validates the Bearer key against the database itself,
 * because Next.js 14 middleware only runs on the Edge runtime, where the
 * postgres package doesn't work. Client-sent identity headers are ignored.
 *
 * Cloud mode: middleware has already validated the key and set the headers.
 *
 * Every handler under src/app/api/v1/ must call this.
 */

import { NextRequest } from "next/server";
import { validateApiKey } from "@/lib/auth/api-auth";
import { isLocalMode } from "@/lib/auth/dev-user";

export type ApiCaller =
  | { userId: string | null; apiKeyId: string | null }
  | { error: string; status: 401 };

export async function authenticateApiRequest(req: NextRequest): Promise<ApiCaller> {
  if (!isLocalMode()) {
    return {
      userId: req.headers.get("x-user-id"),
      apiKeyId: req.headers.get("x-api-key-id"),
    };
  }

  const authHeader = req.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return { error: "Missing or invalid Authorization header", status: 401 };
  }

  const validated = await validateApiKey(authHeader.substring(7));
  if (!validated) {
    return { error: "Invalid API key", status: 401 };
  }

  return { userId: validated.userId, apiKeyId: validated.keyId };
}
