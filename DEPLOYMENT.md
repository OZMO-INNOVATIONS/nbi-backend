# Deployment Guide

## 1. Pre-Deployment Supabase Reconciliation

> **Important:** Do not reset or drop existing Supabase tables.

1. Configure `.env` with `DATABASE_URL` (pooled) and `DIRECT_URL` (direct).
2. Inspect the current Supabase schema first:
   ```bash
   npx prisma db pull
   ```
   If tables already exist in Supabase, inspect the diff against `prisma/schema.prisma` and reconcile safely before applying migrations.
3. For a clean Supabase database:
   ```bash
   npx prisma migrate deploy
   npm run prisma:seed
   ```
4. Execute `prisma/supabase_rls_and_storage.sql` in the Supabase SQL Editor to enable Row Level Security on all tables, revoke `anon` direct access, and provision `nbi-public` / `nbi-private` storage buckets.

## 2. Docker Deployment

```bash
docker compose up --build -d
```

Health check endpoint: `GET /v1/health`

## 3. Production Readiness Checklist

- `NODE_ENV=production`
- Strong `JWT_SECRET` and `JWT_REFRESH_SECRET` (32+ random characters each)
- `ENABLE_DEV_OTP=false` and `SMS_PROVIDER` set to `msg91` or `twilio`
- `CORS_ORIGINS` restricted to production frontend domains
- Automated daily PostgreSQL backups / Point-in-Time Recovery (PITR) enabled in Supabase Dashboard
- Regular `audit_logs` monitoring and periodic cleanup of expired `otp_verifications` / revoked `auth_sessions`
