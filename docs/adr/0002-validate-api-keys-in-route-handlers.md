# 0002. Validate API keys in route handlers, not middleware

- **Status:** Accepted
- **Date:** 2026-12-20

## Context

The local REST API (`/api/v1/*`) accepted any well-formed `nx_` token. Middleware could not check keys against Postgres: in Next.js 14 it runs only on the Edge runtime, which the `postgres` package can't use. `export const runtime` in a middleware file is ignored.

## Decision

Every `/api/v1/*` handler calls `authenticateApiRequest()` (`src/lib/auth/m2m.ts`), which validates the key against the database in local mode. Middleware only rejects missing or malformed tokens and strips client-sent `x-user-id` and `x-api-key-id`. User and key IDs come only from the validated key. Cloud mode keeps validating in middleware.

## Consequences

- A new `/api/v1/*` route that forgets the call is unauthenticated. `npm run test:auth` calls every method of every route with bad credentials, so a missing call fails the test.
- Upgrading to a Next.js version with a Node middleware runtime would allow moving the check back.
