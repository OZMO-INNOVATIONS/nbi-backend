# Security Architecture & Controls

## 1. Authentication & Session Security
- **OTP Storage:** 4-digit OTPs are never stored or returned in plaintext. They are HMAC-SHA256 hashed with the server secret before persisting in `otp_verifications`.
- **Brute-Force Protection:** OTP endpoints are rate-limited (`@Throttle`), enforce a 30-second resend cooldown, expire after 5 minutes, and lock the OTP session (`423`) after 5 failed attempts.
- **Session-Bound Access Tokens:** Every JWT access token embeds `sessionId`, verified on each request against `auth_sessions` so logout or suspension takes immediate effect.
- **Refresh Token Rotation & Reuse Detection:** `POST /v1/auth/refresh` revokes the used session and issues a new token pair. Presenting an already-revoked refresh token revokes all active sessions for that user (`REFRESH_TOKEN_REUSED`).

## 2. Authorization & Multi-Tenant Isolation
- **Privilege Escalation Prevention:** Public registration rejects `super_admin`. Role permissions are loaded from `role_permissions` (cached) and enforced by `RolesGuard` and `PermissionsGuard`.
- **Institution & Resource Ownership:** `InstitutionAccessGuard` and service checks verify that institution admins only modify resources within their own workspace and teachers only edit/delete their own authored posts.

## 3. Input Validation & Upload Safety
- Global `ValidationPipe` enforces `whitelist: true` and `forbidNonWhitelisted: true`.
- Text DTO fields sanitize null bytes and `<script>` / angle brackets.
- `MediaService` validates MIME allowlists, byte limits, and file magic bytes (`%PDF`, PNG, JPEG, safe SVG) before uploading to Supabase Storage.

## 4. Supabase Database & Storage Security
- Apply `prisma/supabase_rls_and_storage.sql` so all application tables have RLS enabled and anonymous `anon` privileges revoked.
- Private notice attachments are stored in `nbi-private` and accessed via time-limited signed URLs.
- All sensitive actions are recorded in `audit_logs`.
