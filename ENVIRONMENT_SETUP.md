# Environment Setup Guide

Copy `.env.example` to `.env` and populate the required variables.

## Required Variables

| Variable | Description |
|---|---|
| `NODE_ENV` | `development`, `test`, or `production` |
| `PORT` | HTTP server port (default `3000`) |
| `API_PREFIX` | API prefix (default `v1`) |
| `CORS_ORIGINS` | Comma-separated allowed frontend origins |
| `SUPABASE_URL` | Project URL (`https://<ref>.supabase.co`) |
| `SUPABASE_ANON_KEY` | Supabase anon public key (never used for privileged backend ops) |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only key for Supabase Storage operations |
| `SUPABASE_STORAGE_BUCKET_PUBLIC` | Public bucket name (`nbi-public`) |
| `SUPABASE_STORAGE_BUCKET_PRIVATE` | Private bucket name (`nbi-private`) |
| `DATABASE_URL` | Supabase transaction pooler URI (`:6543/postgres?pgbouncer=true`) |
| `DIRECT_URL` | Direct PostgreSQL URI (`:5432/postgres`) for Prisma migrations & `db pull` |
| `JWT_SECRET` | Minimum 32-char secret for signing access tokens |
| `JWT_ACCESS_EXPIRES_IN` | Access token TTL (e.g., `1h`) |
| `JWT_REFRESH_SECRET` | Distinct minimum 32-char secret for refresh tokens |
| `JWT_REFRESH_EXPIRES_IN` | Refresh token TTL (e.g., `30d`) |

## Optional / Provider Variables

| Variable | Description |
|---|---|
| `SMS_PROVIDER` | `dev`, `msg91`, or `twilio` (`msg91` or `twilio` required in production) |
| `SMS_PROVIDER_API_KEY` | MSG91 `authkey` or Twilio Auth Token |
| `SMS_SENDER_ID` | DLT sender ID (for MSG91) |
| `SMS_TEMPLATE_ID` | DLT template ID (for MSG91) |
| `TWILIO_ACCOUNT_SID` | Twilio Account SID |
| `TWILIO_FROM_NUMBER` | Twilio sender phone number |
| `ENABLE_DEV_OTP` | Must remain `false` in production; allows `DEV_OTP_FIXED_CODE` in local dev only |
| `FIREBASE_SERVICE_ACCOUNT` | Raw JSON string or filesystem path to Firebase service account |
| `REDIS_URL` | Optional Redis connection URL for distributed cache + BullMQ |
| `THROTTLE_TTL_SECONDS` | Global rate limit window (default `60`) |
| `THROTTLE_LIMIT` | Global requests per window per IP (default `120`) |
| `MAX_UPLOAD_SIZE_BYTES` | Maximum upload size in bytes (default `10485760` = 10 MB) |
