# Database Schema — Notice Board India (Supabase PostgreSQL)

All tables live in the `public` schema of the existing Supabase PostgreSQL database and are managed through **Prisma ORM** (`prisma/schema.prisma`) with SQL migrations in `prisma/migrations/`.

---

## Entity Groups

### 1. Authentication & Users
- `users`: Core user identity (`id`, `full_name`, `email` unique, `phone` unique, `country_code`, `role`, `profile_sub_role`, `avatar_url`, `is_verified`, `status`, `terms_accepted_at`, `deleted_at`).
- `user_profiles`: Extended user profile fields (`bio`, `designation`, `city`, `pincode`, `metadata`).
- `otp_verifications`: Hashed 4-digit OTP sessions with `attempts`, `max_attempts`, `expires_at`, `resend_available_at`, `verified_at`.
- `auth_sessions`: Rotating refresh token sessions (`refresh_token_hash`, `revoked_at`, `replaced_by_session_id`, `expires_at`).
- `user_settings`: Notification toggles (`push_notifications`, `sms_weather_alerts`, `daily_digest_email`) + `privacy_settings` / `security_settings` JSONB.
- `notification_preferences`: Category-level flags (`announcements`, `homework`, `events`, `fees`) & quiet hours.
- `user_devices`: FCM device tokens (`fcm_token` unique, `platform`, `is_active`, `last_seen_at`).

### 2. Institutions, Workspaces & Subscriptions
- `institutions`: Educational institutions (`name`, `location`, `city`, `pincode`, `badge_color`, `crest_url`, `institution_type`, `institution_code` unique, `is_verified`, `status`, `deleted_at`) with trigram GIN index for fast partial search.
- `institution_classes` & `institution_divisions`: Normalized class and division options per institution with `(institution_id, name)` unique constraints.
- `workspaces`: Institution admin workspace (`institution_id` unique FK, `owner_user_id`, `workspace_name` unique slug, `institution_code` unique, admin metadata).
- `workspace_members`: Workspace membership and roles (`owner`, `admin`, `teacher`, `viewer`).
- `user_institution_subscriptions`: Followed schools per user with `(user_id, institution_id)` unique constraint and validated `selected_class_id` / `selected_division_id`.
- `muted_institutions`: User-level school mute records with `(user_id, institution_id)` unique constraint.

### 3. Feed, Posts & Interactions
- `posts`: Institution notices (`category`, `badge_text`, `badge_type`, `title`, `content`, `target_class`, `target_division`, `is_urgent`, `is_pinned_by_admin`, `status`, `published_at`, `scheduled_for`, `likes_count`, `deleted_at`).
- `post_attachments`: Uploaded attachments linked to `posts`.
- `post_likes`, `post_bookmarks`, `post_pins`: Unique `(post_id, user_id)` join tables preventing duplicate interactions.
- `post_reports`: Moderation queue (`reason`, `status`, `reviewed_by_id`, `review_notes`).

### 4. Notifications, Marketing, Media & System
- `notifications`: Persisted user notification records + FCM delivery status.
- `sponsored_ads` & `ad_events`: Carousel advertisements and impression/click analytics.
- `community_links`: Dynamic social channels (WhatsApp, Telegram, Instagram).
- `media_files`: Metadata registry pointing to Supabase Storage buckets/paths.
- `role_permissions`: Configurable RBAC permission matrix per `UserRole`.
- `audit_logs`: Immutable security and administrative audit trail.
- `app_configurations`: Dynamic platform settings (`is_public` flag separates client vs admin configs).
