# Security Overview

This document analyzes the security controls implemented in the Whizunik Command
Platform backend (`backend/src/`). It is analysis-only: no code was modified.
Weaknesses discovered during the audit are highlighted at the end.

## Authentication security

- **Session transport:** JWT issued on login, delivered as an `httpOnly`,
  `SameSite=Strict` cookie named `auth_token` (`Secure` in production).
  Client-side JavaScript cannot read the cookie (XSS-resistant); browsers do not
  send it on cross-site requests (CSRF-resistant).
- **Bearer fallback:** `Authorization: Bearer <token>` is supported for API /
  script clients.
- **Token validation:** `jsonwebtoken` HS256 with `JWT_SECRET`. Tokens carry
  issuer `insight-factor-api` and audience `insight-factor-web`; tokens that
  claim mismatched issuer/audience are rejected. Legacy tokens without claims
  keep working.
- **Identity from DB, not JWT:** `authMiddleware` reloads the live `User`
  record on every authenticated request, so deleted accounts and role changes
  take effect immediately without waiting for token expiry.
- **No refresh token:** Tokens expire after `JWT_EXPIRES_IN` (default 7d).
  Clients must re-login after expiry. There is no token denylist or
  token-versioning, so a compromised JWT remains valid until expiry.
- **Login rate limiting:** per-IP (30 failures/15 min) and per-account+IP
  (10 failures/15 min), plus graduated slow-down (express-slow-down) starting
  after 10 failures. Successful logins never consume budget.
- **Signup rate limiting:** 10 per IP per 60 min.

## Authorization

- Role-based middleware: `requireRole(...)` with roles `client`, `sales_rep`,
  `operations`, `checker`, `treasury`, `reporting_manager`, `factor_admin`,
  `super_admin`.
- Convenience guards: `requireAdmin` (`factor_admin`), `requireSuperAdmin`
  (`super_admin`), `requireChecker`, `requireTreasury`.
- Two-checker rule for purchase-order approval: only `checker` role can sign,
  and two **distinct** checkers are required; an admin who is not a checker is
  rejected. A direct `PUT` to `status: "approved"` on a goods PO is refused
  (403).
- Granular per-endpoint role checks are inline in handlers (e.g. invoice
  payment = `factor_admin`/`treasury`; IRN recording = finance roles; GRN
  over-receipt = `factor_admin`/`checker`).
- **View-as impersonation:** `reporting_manager` can `GET` data routes as a
  managed user via `?viewAsUserId=`; `/auth/*` paths are never impersonated.

## Data isolation

- **Shared-database mode (current):** `effectiveListScope(req)` always returns
  `undefined`, so list handlers scan/query the whole table. `isStaffAccount()`
  always returns `true`, so ownership guards (`clientId !== userId &&
  !isStaff`) pass for every authenticated user. **All authenticated users see
  the same portfolio; there is no per-user data isolation at the read level in
  the current implementation.** Write actions remain role-gated.
- One Amazon seller account is shared by every user when
  `AMAZON_SHARED_CLIENT_ID` is set.

## Input validation

- `zod` schemas on bulk-payment endpoints only. Most other endpoints validate
  manually in handlers.
- Prototype-pollution sanitizer (`sanitizeInput`) strips `__proto__`,
  `constructor`, `prototype` keys recursively from bodies and query strings.
- File uploads validated by **magic bytes** (`detectFileType`), never by
  client-supplied `Content-Type`. HTML/SVG and executables (MZ, ELF, `#!`,
  Mach-O, JAR) are rejected. Allowed: JPEG, PNG, WebP, GIF, PDF, office docs
  (ZIP/OLE), plain text.
- Upload S3 keys are sanitized (`sanitizeS3Key`) and scoped to the requester's
  folder (`${userId}/...`).
- GSTIN validated with regex on e-Way Bill credentials.

## Error handling

- Centralized `apiErrorHandler`: multer/body-parser errors map to 400/413;
  4xx errors with messages keep their message; everything else returns a
  generic `{ error: "Internal server error" }` to the client while logging the
  detail server-side. Errors never expose stack traces or internals to clients.

## Transport & headers

- TLS termination is outside the app (nginx). `trust proxy` only trusts
  `127.0.0.1`/`::1` peers so rate limiting sees real client IPs.
- Helmet: CSP (`default-src 'none'`, `connect-src 'self'`, etc.), HSTS in
  production, `referrerPolicy: no-referrer`, `crossOriginResourcePolicy:
  same-site`, `X-Powered-By` disabled, `Permissions-Policy` restricted.
- CORS: configured origins only (production: `CORS_ORIGIN` allowlist; dev adds
  localhost origins), credentials enabled, `maxAge: 86400`.
- CSRF origin guard: state-changing requests (non-GET/HEAD/OPTIONS) with an
  `Origin` header not in the allowed list are rejected (403). Primary CSRF
  protection is the SameSite=Strict cookie.
- `Cache-Control: no-store` on all API responses (`noStore` middleware).
- Signed download URLs for S3 objects: short-lived (default 120s,
  `SIGNED_URL_TTL`), scoped to the user's folder.

## Audit logging

- `AuditLog.writeWorkflowAction` records workflow actions (actor, action,
  target, detail, IP, userAgent) fire-and-forget.
- `logSecurityEvent` records failed logins, invalid tokens, denied access, and
  CSRF origin rejections. Credentials/tokens are deleted from detail before
  logging.
- `auditAdminAction` logs privileged admin actions after response completion.
- Access log (`requestLogger`) redacts NOA and reminder tokens from URLs.
- Presence tracking (`lastSeenAt`, `lastSeenIp`, `lastSeenGeo`) is visible only
  to the user themself and the super admin.

## Sensitive information handling

- Passwords hashed with `bcryptjs` (cost 12). `passwordHash` is never returned
  in responses.
- JWT secret must be ≥ 32 random characters in production; the server refuses
  to start with a guessable/default secret.
- E-Way Bill credentials (`clientSecret`, `apiPassword`) are encrypted at rest
  (`encryptAtRest`) and masked (`••••••••`) in responses.
- No production secrets are logged.

## Rate limiting

In-memory per-IP store (single instance). Limiters: login, account-login,
signup, public token (NOA/approval/reminder), and an authenticated API
backstop (1000 requests/IP/60 s). For multi-instance deployments the store must
be swapped for a shared Redis store (noted in `middleware/rate-limit.ts`).

## Security weaknesses discovered (audit findings)

These are **observed in the implementation**, not silently fixed:

1. **No per-user data isolation at read level** (shared-database mode).
   `effectiveListScope()` returns `undefined` and `isStaffAccount()` returns
   `true`, so any authenticated user can list/read all customers, suppliers,
   products, invoices, POs, etc. Write actions remain role-gated, but read
   access is portfolio-wide. This is by design in shared mode, but integrators
   should be aware.

2. **No refresh-token rotation / token denylist.** A stolen JWT is valid until
   expiry (7d default). Password/email changes do not invalidate existing
   tokens (noted in code comment at `src/models/user.ts:292`).

3. **Rate-limit store is in-memory.** In multi-instance deployments each
   instance tracks limits independently, so effective limits are N× the
   configured values. Redis store migration is recommended but not implemented.

4. **Signup does not issue a session** — by design, but clients must always
   follow up with login.

5. **Tally export/import** reads the whole table via uncapped helper
   (`listAllByType`); this is intentional for exports but can be heavy on
   large tables.

6. **No API key / OAuth 2.0 client credentials flow** for server-to-server
   integrations; only cookie/Bearer JWT sessions.

## Security recommendations (non-implemented)

- Implement per-tenant/client scoping if multi-tenant isolation is required.
- Add token versioning or a short-lived access-token + refresh-token rotation.
- Migrate rate-limit store to Redis for multi-instance deployments.
- Add response `RateLimit-*` headers (already enabled via
  `standardHeaders: true`).
