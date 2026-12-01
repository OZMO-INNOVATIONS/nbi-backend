# Environment Setup Guide

Copy `.env.example` to `.env` for local development (or `.env.local` to override). On Render, configure these variables in the Render Dashboard or via `render.yaml`.

Environment loading and validation run inside `ConfigModule.forRoot` (`src/config/env.config.ts`) before NestJS initializes services.

---

## Required Variables

| Variable | Description | Production Validation |
|---|---|---|
| `NODE_ENV` | `development`, `test`, or `production` | Must be valid enum |
| `PORT` | HTTP server port (local `3000`, Render `10000`) | Positive integer |
| `API_PREFIX` | Global route prefix (default `v1`) | Slashes normalized |
| `CORS_ORIGINS` | Comma-separated allowed origins (trailing slashes stripped, or `*`) | Example: `https://noticeboardindia.in,http://localhost:8080` |
| `SUPABASE_URL` | Project URL (`https://<ref>.supabase.co`, or `NEXT_PUBLIC_SUPABASE_URL`) | Required in prod; valid `http(s)://` URL |
| `SUPABASE_PUBLISHABLE_KEY` | Supabase publishable key (`sb_publishable_...`, or `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` / `SUPABASE_ANON_KEY`) | Keep synced |
| `SUPABASE_SECRET_KEY` | Server-only secret key (`sb_secret_...`, or `SUPABASE_SERVICE_ROLE_KEY`) | Required in prod |
| `SUPABASE_JWKS_URL` | Supabase JWKS endpoint (`https://<ref>.supabase.co/auth/v1/.well-known/jwks.json`) | Auto-derived if omitted |
| `SUPABASE_STORAGE_BUCKET_PUBLIC` | Public bucket name (default `nbi-public`) | — |
| `SUPABASE_STORAGE_BUCKET_PRIVATE` | Private bucket name (default `nbi-private`) | — |
| `DATABASE_URL` | Supabase transaction pooler URI (`:6543/postgres?pgbouncer=true&connection_limit=10`) | Required in prod; valid `postgres(ql)://` URI |
| `DIRECT_URL` | Direct PostgreSQL URI (`:5432/postgres`) for Prisma migrations & `db pull` | Required for Prisma CLI migrations |
| `JWT_SECRET` | Random secret for access tokens | If set in prod: >= 32 chars, not dev placeholder (ephemeral runtime secret used until configured) |
| `JWT_ACCESS_EXPIRES_IN` | Access token TTL (default `1h`) | — |
| `JWT_REFRESH_SECRET` | Distinct random secret for refresh tokens | If set in prod: >= 32 chars, must differ from `JWT_SECRET` |
| `JWT_REFRESH_EXPIRES_IN` | Refresh token TTL (default `30d`) | — |

---

## Optional / Provider Variables

| Variable | Description |
|---|---|
| `SMS_PROVIDER` | `dev`, `msg91`, or `twilio` (`msg91` or `twilio` + API key required for live OTP sending in production) |
| `SMS_PROVIDER_API_KEY` | MSG91 `authkey` or Twilio Auth Token |
| `SMS_SENDER_ID` | DLT sender ID (for MSG91, default `NBIND`) |
| `SMS_TEMPLATE_ID` | DLT template ID (for MSG91) |
| `TWILIO_ACCOUNT_SID` | Twilio Account SID |
| `TWILIO_FROM_NUMBER` | Twilio sender phone number |
| `OTP_EXPIRY_SECONDS` | OTP TTL in seconds (default `300`) |
| `OTP_RESEND_COOLDOWN_SECONDS` | Resend cooldown in seconds (default `30`) |
| `OTP_MAX_ATTEMPTS` | Failed OTP attempts before lock (default `5`) |
| `ENABLE_DEV_OTP` | **Must be `false` in production** (startup fails if `true` in production) |
| `DEV_OTP_FIXED_CODE` | 4-digit fixed OTP for local dev/tests only (`NODE_ENV !== production`) |
| `FIREBASE_SERVICE_ACCOUNT` | Raw JSON string or filesystem path to Firebase service account |
| `REDIS_URL` | Optional Redis connection URL for distributed cache + BullMQ |
| `THROTTLE_TTL_SECONDS` | Global rate limit window (default `60`) |
| `THROTTLE_LIMIT` | Global requests per window per IP (default `120`) |
| `OTP_THROTTLE_LIMIT` | OTP endpoint limit config (default `5`) |
| `MAX_UPLOAD_SIZE_BYTES` | Maximum upload size in bytes (default `10485760` = 10 MB) |
