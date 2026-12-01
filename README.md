# Notice Board India (NBI) — Production Backend

Production-ready Modular Monolith REST API for **Notice Board India (NBI)** built with **NestJS**, **TypeScript**, **Prisma ORM**, and **Supabase** (PostgreSQL + Storage).

---

## Tech Stack

- **Runtime & Framework:** Node.js 22+, TypeScript, NestJS 10
- **Database:** Supabase PostgreSQL via Prisma ORM (`DATABASE_URL` pooled + `DIRECT_URL` direct)
- **Storage:** Supabase Storage (`nbi-public` & `nbi-private` buckets)
- **Auth & Security:** JWT access tokens + rotating refresh tokens with reuse detection, RBAC + DB-backed permissions, Helmet, CORS, Throttler rate limiting
- **Notifications:** Firebase Cloud Messaging (FCM) + PostgreSQL notification history (optional BullMQ/Redis background worker with zero-dependency async fallback)
- **API Docs:** Swagger / OpenAPI at `/api/docs`

---

## Quick Start

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Configure environment:**
   ```bash
   cp .env.example .env
   # Populate SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, DATABASE_URL, DIRECT_URL, JWT_SECRET, JWT_REFRESH_SECRET
   ```
3. **Inspect existing Supabase database before migrating:**
   ```bash
   npx prisma db pull
   ```
   Review any pre-existing tables and reconcile safely before running migrations:
   ```bash
   npx prisma generate
   npx prisma migrate deploy
   npm run prisma:seed
   ```
   Apply Supabase RLS and storage bucket policies in SQL Editor from `prisma/supabase_rls_and_storage.sql`.
4. **Run:**
   ```bash
   npm run start:dev
   ```
   - API Base URL (Local): `http://localhost:3000/v1`
   - API Base URL (Render Live): `https://nbi-backend-140m.onrender.com/v1`
   - Swagger UI: `https://nbi-backend-140m.onrender.com/api/docs` (`/api/docs`)

---

## Documentation Index

- [API_DOCUMENTATION.md](./API_DOCUMENTATION.md) — Endpoint contracts, envelopes, and Flutter integration guide
- [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md) — Normalized Supabase PostgreSQL schema & indexes
- [ARCHITECTURE.md](./ARCHITECTURE.md) — Modular Monolith layers & design patterns
- [ENVIRONMENT_SETUP.md](./ENVIRONMENT_SETUP.md) — Environment variables & external service setup
- [SECURITY.md](./SECURITY.md) — Auth, RBAC, upload validation, and RLS policies
- [DEPLOYMENT.md](./DEPLOYMENT.md) — Docker & production deployment guide

---

## API Implementation Tracker

| Endpoint | Method | Module | Auth | Role | DB Integration | Validation | Test Status | Status |
|---|---|---|---|---|---|---|---|---|
| `/v1/health` | GET | System | Public | Any | Ping `SELECT 1` | N/A | E2E Tested | Implemented |
| `/v1/app/config` | GET | System | Public | Any | `app_configurations` | N/A | Unit/Build | Implemented |
| `/v1/roles` | GET | System | Public | Any | `app_configurations` | N/A | E2E Tested | Implemented |
| `/v1/auth/send-otp` | POST | Auth | Public | Any (non-super_admin) | `otp_verifications` | `SendOtpDto` | Unit + E2E Tested | Implemented |
| `/v1/auth/resend-otp` | POST | Auth | Public | Any | `otp_verifications` | `ResendOtpDto` | Unit Tested | Implemented |
| `/v1/auth/verify-otp` | POST | Auth | Public | Any (non-super_admin) | `otp_verifications`, `users`, `auth_sessions` | `VerifyOtpDto` | Unit Tested | Implemented |
| `/v1/auth/refresh` | POST | Auth | Public (Refresh JWT) | Any | `auth_sessions` | `RefreshTokenDto` | Unit Tested | Implemented |
| `/v1/auth/logout` | POST | Auth | Bearer | Authenticated | `auth_sessions` | `LogoutDto` | Build Verified | Implemented |
| `/v1/auth/session` | GET | Auth | Bearer | Authenticated | `users`, `workspaces`, `user_institution_subscriptions` | N/A | Build Verified | Implemented |
| `/v1/user/profile` | GET | Users | Bearer | Authenticated | `users`, `user_profiles`, `user_institution_subscriptions` | N/A | E2E Auth Guard | Implemented |
| `/v1/user/profile/update` | PUT | Users | Bearer | Authenticated | `users`, `user_profiles` | `UpdateProfileDto` | Build Verified | Implemented |
| `/v1/user/phone/request-change` | POST | Users | Bearer | Authenticated | `otp_verifications` | `RequestPhoneChangeDto` | Build Verified | Implemented |
| `/v1/user/phone/verify-change` | POST | Users | Bearer | Authenticated | `otp_verifications`, `users` | `VerifyPhoneChangeDto` | Build Verified | Implemented |
| `/v1/user/subscriptions` | GET | Users | Bearer | Authenticated | `user_institution_subscriptions`, `muted_institutions` | N/A | Build Verified | Implemented |
| `/v1/user/settings` | GET | Users | Bearer | Authenticated | `user_settings`, `notification_preferences` | N/A | Build Verified | Implemented |
| `/v1/user/settings` | PUT | Users | Bearer | Authenticated | `user_settings`, `notification_preferences` | `UpdateSettingsDto` | Build Verified | Implemented |
| `/v1/user/account` | DELETE | Users | Bearer | Authenticated | `users`, `auth_sessions`, `user_devices` | N/A | Build Verified | Implemented |
| `/v1/workspaces` | GET | Workspaces | Bearer | Authenticated | `workspaces`, `workspace_members` | N/A | Build Verified | Implemented |
| `/v1/workspaces/metadata` | GET | Workspaces | Bearer | Authenticated | Static metadata | N/A | Build Verified | Implemented |
| `/v1/workspaces/check-subdomain` | GET | Workspaces | Bearer | Authenticated | `workspaces` | `CheckSubdomainQueryDto` | Unit Tested | Implemented |
| `/v1/workspaces/create` | POST | Workspaces | Bearer | `institution`, `super_admin` | `institutions`, `institution_classes`, `institution_divisions`, `workspaces`, `workspace_members` | `CreateWorkspaceDto` | Unit Tested | Implemented |
| `/v1/workspaces/:id` | GET | Workspaces | Bearer | Owner/Member/`super_admin` | `workspaces`, `workspace_members` | `ParseUUIDPipe` | Build Verified | Implemented |
| `/v1/workspaces/:id/members` | GET/POST | Workspaces | Bearer | `institution`, `super_admin` | `workspace_members` | `AddWorkspaceMemberDto` | Build Verified | Implemented |
| `/v1/workspaces/:id/members/:memberId` | DELETE | Workspaces | Bearer | `institution`, `super_admin` | `workspace_members` | `ParseUUIDPipe` | Build Verified | Implemented |
| `/v1/institutions` | GET | Institutions | Bearer | Authenticated | `institutions`, `user_institution_subscriptions` | `SearchInstitutionsQueryDto` | Build Verified | Implemented |
| `/v1/institutions/search` | GET | Institutions | Bearer | Authenticated | `institutions`, `user_institution_subscriptions` | `SearchInstitutionsQueryDto` | Build Verified | Implemented |
| `/v1/institutions/follow` | POST | Institutions | Bearer | Authenticated | `user_institution_subscriptions` | `FollowInstitutionDto` | Build Verified | Implemented |
| `/v1/institutions/follow/:institutionId` | DELETE | Institutions | Bearer | Authenticated | `user_institution_subscriptions` | `ParseUUIDPipe` | Build Verified | Implemented |
| `/v1/institutions/classes` | GET | Institutions | Bearer | Authenticated | `user_institution_subscriptions`, `institution_classes`, `institution_divisions` | `GetClassesQueryDto` | Build Verified | Implemented |
| `/v1/institutions/classes` | POST | Institutions | Bearer | Authenticated | `user_institution_subscriptions` | `SaveClassDivisionConfigsDto` | Unit Tested | Implemented |
| `/v1/institutions/:id` | GET | Institutions | Bearer | Authenticated | `institutions`, `institution_classes`, `institution_divisions` | `ParseUUIDPipe` | Build Verified | Implemented |
| `/v1/institutions/:id/classes` | GET | Institutions | Bearer | Authenticated | `institution_classes`, `institution_divisions` | `ParseUUIDPipe` | Build Verified | Implemented |
| `/v1/institutions/:id/classes` | PUT | Institutions | Bearer | `institution`, `super_admin` | `institution_classes`, `institution_divisions` | `UpdateInstitutionClassesDto` | Build Verified | Implemented |
| `/v1/feed/posts` | GET | Feed | Bearer | Authenticated | `posts`, `post_attachments`, `post_likes`, `post_bookmarks`, `post_pins`, `muted_institutions` | `FeedPostsQueryDto` | Build Verified | Implemented |
| `/v1/feed/categories` | GET | Feed | Bearer | Authenticated | Static category chips | N/A | Build Verified | Implemented |
| `/v1/feed/sponsored` | GET | Feed | Bearer | Authenticated | `sponsored_ads` | N/A | Build Verified | Implemented |
| `/v1/feed/sponsored/:adId/track` | POST | Feed | Bearer | Authenticated | `ad_events`, `sponsored_ads` | `TrackAdEventDto` | Build Verified | Implemented |
| `/v1/feed/posts` | POST | Feed | Bearer | `institution`, `teacher`, `super_admin` | `posts`, `post_attachments` | `CreatePostDto` | Unit Tested | Implemented |
| `/v1/feed/posts/:id` | GET/PUT/DELETE | Feed | Bearer | Auth / Author / Admin | `posts` | `UpdatePostDto` | Build Verified | Implemented |
| `/v1/feed/posts/like` | POST | Feed | Bearer | Authenticated (`post:interact`) | `post_likes`, `posts` | `ToggleLikeDto` | Unit Tested | Implemented |
| `/v1/feed/posts/bookmark` | POST | Feed | Bearer | Authenticated (`post:interact`) | `post_bookmarks` | `ToggleBookmarkDto` | Build Verified | Implemented |
| `/v1/feed/posts/pin` | POST | Feed | Bearer | Authenticated / Admin | `post_pins`, `posts` | `TogglePinDto` | Unit Tested | Implemented |
| `/v1/feed/posts/report` | POST | Feed | Bearer | Authenticated (`post:interact`) | `post_reports` | `ReportPostDto` | Build Verified | Implemented |
| `/v1/feed/schools/mute` | POST | Feed | Bearer | Authenticated | `muted_institutions` | `ToggleMuteSchoolDto` | Build Verified | Implemented |
| `/v1/media/upload` | POST | Media | Bearer | Authenticated (`media:upload`) | `media_files` + Supabase Storage | `UploadMediaDto` | Build Verified | Implemented |
| `/v1/media/:id/signed-url` | GET | Media | Bearer | Authenticated | `media_files` + Supabase Storage | `ParseUUIDPipe` | Build Verified | Implemented |
| `/v1/media/:id` | DELETE | Media | Bearer | Owner / `super_admin` | `media_files` + Supabase Storage | `ParseUUIDPipe` | Build Verified | Implemented |
| `/v1/notifications` | GET | Notifications | Bearer | Authenticated | `notifications` | `ListNotificationsQueryDto` | Build Verified | Implemented |
| `/v1/notifications/devices` | POST | Notifications | Bearer | Authenticated | `user_devices` | `RegisterDeviceDto` | Build Verified | Implemented |
| `/v1/notifications/devices/:token` | DELETE | Notifications | Bearer | Authenticated | `user_devices` | Param `token` | Build Verified | Implemented |
| `/v1/notifications/read-all` | PUT | Notifications | Bearer | Authenticated | `notifications` | N/A | Build Verified | Implemented |
| `/v1/notifications/:id/read` | PUT | Notifications | Bearer | Authenticated | `notifications` | `ParseUUIDPipe` | Build Verified | Implemented |
| `/v1/community/links` | GET | Community | Bearer | Authenticated | `community_links` | N/A | Build Verified | Implemented |
| `/v1/admin/*` | GET/POST/PUT/PATCH/DELETE | Super Admin | Bearer | `super_admin` | All platform + `audit_logs` | Admin DTOs | E2E RBAC Tested | Implemented |
# nbi-backend
