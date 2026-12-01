-- NBI (Notice Board India) Initial PostgreSQL Schema Migration
-- Compatible with Supabase PostgreSQL 15+ and Prisma Migrate

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('super_admin', 'institution', 'teacher', 'parent', 'student');
CREATE TYPE "ProfileSubRole" AS ENUM ('Student', 'Parent');
CREATE TYPE "UserStatus" AS ENUM ('active', 'inactive', 'suspended', 'deleted');
CREATE TYPE "WorkspaceStatus" AS ENUM ('pending', 'active', 'suspended');
CREATE TYPE "InstitutionStatus" AS ENUM ('pending', 'active', 'suspended');
CREATE TYPE "WorkspaceMemberRole" AS ENUM ('owner', 'admin', 'teacher', 'viewer');
CREATE TYPE "PostCategory" AS ENUM ('announcements', 'homework', 'events', 'fees');
CREATE TYPE "BadgeType" AS ENUM ('urgent', 'homework', 'events', 'fees', 'announcement');
CREATE TYPE "PostStatus" AS ENUM ('draft', 'published', 'scheduled', 'archived');
CREATE TYPE "ReportStatus" AS ENUM ('submitted', 'under_review', 'resolved', 'dismissed');
CREATE TYPE "NotificationType" AS ENUM ('announcement', 'homework', 'event', 'fee', 'system');
CREATE TYPE "NotificationDeliveryStatus" AS ENUM ('pending', 'sent', 'partial', 'failed', 'skipped');
CREATE TYPE "AdEventType" AS ENUM ('impression', 'click');
CREATE TYPE "MediaPurpose" AS ENUM ('school_logo', 'post_attachment', 'avatar', 'ad_media');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "full_name" VARCHAR(150) NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "phone" VARCHAR(20) NOT NULL,
    "country_code" VARCHAR(10) NOT NULL DEFAULT '+91',
    "role" "UserRole" NOT NULL DEFAULT 'parent',
    "profile_sub_role" "ProfileSubRole",
    "avatar_url" TEXT,
    "is_verified" BOOLEAN NOT NULL DEFAULT false,
    "status" "UserStatus" NOT NULL DEFAULT 'active',
    "status_label" VARCHAR(60) NOT NULL DEFAULT 'Active Member',
    "terms_accepted_at" TIMESTAMPTZ(6),
    "deleted_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "user_profiles" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "bio" TEXT,
    "designation" VARCHAR(120),
    "city" VARCHAR(100),
    "pincode" VARCHAR(12),
    "metadata" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "user_profiles_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "otp_verifications" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID,
    "phone" VARCHAR(20) NOT NULL,
    "country_code" VARCHAR(10) NOT NULL DEFAULT '+91',
    "email" VARCHAR(255),
    "full_name" VARCHAR(150),
    "role" "UserRole",
    "purpose" VARCHAR(40) NOT NULL DEFAULT 'auth',
    "otp_hash" VARCHAR(255) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "max_attempts" INTEGER NOT NULL DEFAULT 5,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "resend_available_at" TIMESTAMPTZ(6) NOT NULL,
    "verified_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "otp_verifications_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "auth_sessions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "refresh_token_hash" VARCHAR(255) NOT NULL,
    "device_info" VARCHAR(255),
    "ip_address" VARCHAR(64),
    "user_agent" VARCHAR(512),
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "revoked_at" TIMESTAMPTZ(6),
    "replaced_by_session_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "auth_sessions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "user_settings" (
    "user_id" UUID NOT NULL,
    "push_notifications" BOOLEAN NOT NULL DEFAULT true,
    "sms_weather_alerts" BOOLEAN NOT NULL DEFAULT true,
    "daily_digest_email" BOOLEAN NOT NULL DEFAULT true,
    "privacy_settings" JSONB,
    "security_settings" JSONB,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "user_settings_pkey" PRIMARY KEY ("user_id")
);

CREATE TABLE "notification_preferences" (
    "user_id" UUID NOT NULL,
    "announcements" BOOLEAN NOT NULL DEFAULT true,
    "homework" BOOLEAN NOT NULL DEFAULT true,
    "events" BOOLEAN NOT NULL DEFAULT true,
    "fees" BOOLEAN NOT NULL DEFAULT true,
    "quiet_hours_start" VARCHAR(10),
    "quiet_hours_end" VARCHAR(10),
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "notification_preferences_pkey" PRIMARY KEY ("user_id")
);

CREATE TABLE "user_devices" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "fcm_token" VARCHAR(512) NOT NULL,
    "platform" VARCHAR(30) NOT NULL DEFAULT 'web',
    "device_name" VARCHAR(120),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "last_seen_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "user_devices_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "institutions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" VARCHAR(200) NOT NULL,
    "location" VARCHAR(255) NOT NULL,
    "city" VARCHAR(120) NOT NULL,
    "pincode" VARCHAR(12) NOT NULL,
    "badge_color" VARCHAR(16) NOT NULL DEFAULT '#1E3A8A',
    "crest_url" TEXT,
    "institution_type" VARCHAR(120),
    "institution_code" VARCHAR(64),
    "is_verified" BOOLEAN NOT NULL DEFAULT false,
    "status" "InstitutionStatus" NOT NULL DEFAULT 'active',
    "deleted_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "institutions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "institution_classes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "name" VARCHAR(40) NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "institution_classes_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "institution_divisions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "name" VARCHAR(20) NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "institution_divisions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "workspaces" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "owner_user_id" UUID NOT NULL,
    "institution_name" VARCHAR(200) NOT NULL,
    "workspace_name" VARCHAR(120) NOT NULL,
    "institution_type" VARCHAR(120) NOT NULL,
    "institution_code" VARCHAR(64) NOT NULL,
    "school_logo_url" TEXT,
    "admin_full_name" VARCHAR(150) NOT NULL,
    "admin_designation" VARCHAR(120) NOT NULL,
    "admin_email" VARCHAR(255) NOT NULL,
    "admin_mobile" VARCHAR(20) NOT NULL,
    "status" "WorkspaceStatus" NOT NULL DEFAULT 'active',
    "status_label" VARCHAR(60) NOT NULL DEFAULT 'Active & Verified',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "workspaces_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "workspace_members" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "member_role" "WorkspaceMemberRole" NOT NULL DEFAULT 'admin',
    "designation" VARCHAR(120),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "workspace_members_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "user_institution_subscriptions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "selected_class_id" UUID,
    "selected_division_id" UUID,
    "selected_class" VARCHAR(40),
    "selected_division" VARCHAR(20),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "user_institution_subscriptions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "muted_institutions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "muted_institutions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "posts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "author_id" UUID NOT NULL,
    "category" "PostCategory" NOT NULL,
    "badge_text" VARCHAR(60) NOT NULL,
    "badge_type" "BadgeType" NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "content" TEXT NOT NULL,
    "target_class" VARCHAR(40),
    "target_division" VARCHAR(20),
    "is_urgent" BOOLEAN NOT NULL DEFAULT false,
    "is_pinned_by_admin" BOOLEAN NOT NULL DEFAULT false,
    "status" "PostStatus" NOT NULL DEFAULT 'published',
    "published_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "scheduled_for" TIMESTAMPTZ(6),
    "likes_count" INTEGER NOT NULL DEFAULT 0,
    "deleted_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "posts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "post_attachments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "post_id" UUID NOT NULL,
    "file_url" TEXT NOT NULL,
    "storage_path" TEXT,
    "file_name" VARCHAR(255) NOT NULL,
    "file_size_label" VARCHAR(40) NOT NULL,
    "file_size_bytes" INTEGER NOT NULL DEFAULT 0,
    "mime_type" VARCHAR(120) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "post_attachments_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "post_likes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "post_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "post_likes_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "post_bookmarks" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "post_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "post_bookmarks_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "post_pins" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "post_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "post_pins_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "post_reports" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "post_id" UUID NOT NULL,
    "reporter_id" UUID NOT NULL,
    "reason" VARCHAR(500) NOT NULL,
    "status" "ReportStatus" NOT NULL DEFAULT 'submitted',
    "reviewed_by_id" UUID,
    "review_notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "post_reports_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "notifications" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "institution_id" UUID,
    "post_id" UUID,
    "type" "NotificationType" NOT NULL DEFAULT 'announcement',
    "title" VARCHAR(200) NOT NULL,
    "body" TEXT NOT NULL,
    "data" JSONB,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "read_at" TIMESTAMPTZ(6),
    "delivery_status" "NotificationDeliveryStatus" NOT NULL DEFAULT 'pending',
    "sent_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "sponsored_ads" (
    "id" SERIAL NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "description" TEXT NOT NULL,
    "media_url" TEXT NOT NULL,
    "thumbnail_url" TEXT,
    "is_video" BOOLEAN NOT NULL DEFAULT false,
    "action_text" VARCHAR(80) NOT NULL,
    "action_url" TEXT,
    "discount_tag" VARCHAR(60),
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "impressions_count" INTEGER NOT NULL DEFAULT 0,
    "clicks_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "sponsored_ads_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ad_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "ad_id" INTEGER NOT NULL,
    "user_id" UUID,
    "event_type" "AdEventType" NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ad_events_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "community_links" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "platform" VARCHAR(50) NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "subtitle" VARCHAR(120) NOT NULL,
    "url" TEXT NOT NULL,
    "icon_key" VARCHAR(50) NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "community_links_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "media_files" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "uploaded_by_id" UUID NOT NULL,
    "purpose" "MediaPurpose" NOT NULL,
    "bucket" VARCHAR(80) NOT NULL,
    "storage_path" TEXT NOT NULL,
    "public_url" TEXT,
    "file_name" VARCHAR(255) NOT NULL,
    "file_size_bytes" INTEGER NOT NULL,
    "file_size_label" VARCHAR(40) NOT NULL,
    "mime_type" VARCHAR(120) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "media_files_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "role_permissions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "role" "UserRole" NOT NULL,
    "permission" VARCHAR(100) NOT NULL,
    "description" VARCHAR(255),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "actor_id" UUID,
    "action" VARCHAR(120) NOT NULL,
    "resource_type" VARCHAR(80) NOT NULL,
    "resource_id" VARCHAR(120),
    "ip_address" VARCHAR(64),
    "user_agent" VARCHAR(512),
    "metadata" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "app_configurations" (
    "key" VARCHAR(120) NOT NULL,
    "value" JSONB NOT NULL,
    "description" VARCHAR(255),
    "is_public" BOOLEAN NOT NULL DEFAULT false,
    "updated_by_id" UUID,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "app_configurations_pkey" PRIMARY KEY ("key")
);

-- Indexes & Unique Constraints
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");
CREATE UNIQUE INDEX "users_phone_key" ON "users"("phone");
CREATE INDEX "users_role_status_idx" ON "users"("role", "status");
CREATE INDEX "users_deleted_at_idx" ON "users"("deleted_at");

CREATE UNIQUE INDEX "user_profiles_user_id_key" ON "user_profiles"("user_id");
CREATE INDEX "otp_verifications_phone_purpose_created_at_idx" ON "otp_verifications"("phone", "purpose", "created_at" DESC);
CREATE INDEX "otp_verifications_expires_at_idx" ON "otp_verifications"("expires_at");

CREATE INDEX "auth_sessions_user_id_revoked_at_idx" ON "auth_sessions"("user_id", "revoked_at");
CREATE INDEX "auth_sessions_refresh_token_hash_idx" ON "auth_sessions"("refresh_token_hash");
CREATE INDEX "auth_sessions_expires_at_idx" ON "auth_sessions"("expires_at");

CREATE UNIQUE INDEX "user_devices_fcm_token_key" ON "user_devices"("fcm_token");
CREATE INDEX "user_devices_user_id_is_active_idx" ON "user_devices"("user_id", "is_active");

CREATE UNIQUE INDEX "institutions_institution_code_key" ON "institutions"("institution_code");
CREATE INDEX "institutions_status_deleted_at_idx" ON "institutions"("status", "deleted_at");
CREATE INDEX "institutions_city_idx" ON "institutions"("city");
CREATE INDEX "institutions_pincode_idx" ON "institutions"("pincode");
CREATE INDEX "institutions_name_idx" ON "institutions"("name");
CREATE INDEX "institutions_search_trgm_idx" ON "institutions" USING GIN (("name" || ' ' || "location" || ' ' || "city" || ' ' || "pincode") gin_trgm_ops);

CREATE UNIQUE INDEX "institution_classes_institution_id_name_key" ON "institution_classes"("institution_id", "name");
CREATE INDEX "institution_classes_institution_id_is_active_sort_order_idx" ON "institution_classes"("institution_id", "is_active", "sort_order");

CREATE UNIQUE INDEX "institution_divisions_institution_id_name_key" ON "institution_divisions"("institution_id", "name");
CREATE INDEX "institution_divisions_institution_id_is_active_sort_order_idx" ON "institution_divisions"("institution_id", "is_active", "sort_order");

CREATE UNIQUE INDEX "workspaces_institution_id_key" ON "workspaces"("institution_id");
CREATE UNIQUE INDEX "workspaces_workspace_name_key" ON "workspaces"("workspace_name");
CREATE UNIQUE INDEX "workspaces_institution_code_key" ON "workspaces"("institution_code");
CREATE INDEX "workspaces_owner_user_id_idx" ON "workspaces"("owner_user_id");
CREATE INDEX "workspaces_status_idx" ON "workspaces"("status");

CREATE UNIQUE INDEX "workspace_members_workspace_id_user_id_key" ON "workspace_members"("workspace_id", "user_id");
CREATE INDEX "workspace_members_user_id_is_active_idx" ON "workspace_members"("user_id", "is_active");

CREATE UNIQUE INDEX "user_institution_subscriptions_user_id_institution_id_key" ON "user_institution_subscriptions"("user_id", "institution_id");
CREATE INDEX "user_institution_subscriptions_institution_id_selected_clas_idx" ON "user_institution_subscriptions"("institution_id", "selected_class", "selected_division");

CREATE UNIQUE INDEX "muted_institutions_user_id_institution_id_key" ON "muted_institutions"("user_id", "institution_id");

CREATE INDEX "posts_institution_id_status_published_at_idx" ON "posts"("institution_id", "status", "published_at" DESC);
CREATE INDEX "posts_category_status_published_at_idx" ON "posts"("category", "status", "published_at" DESC);
CREATE INDEX "posts_institution_id_target_class_target_division_idx" ON "posts"("institution_id", "target_class", "target_division");
CREATE INDEX "posts_deleted_at_idx" ON "posts"("deleted_at");

CREATE INDEX "post_attachments_post_id_idx" ON "post_attachments"("post_id");
CREATE UNIQUE INDEX "post_likes_post_id_user_id_key" ON "post_likes"("post_id", "user_id");
CREATE INDEX "post_likes_user_id_idx" ON "post_likes"("user_id");
CREATE UNIQUE INDEX "post_bookmarks_post_id_user_id_key" ON "post_bookmarks"("post_id", "user_id");
CREATE INDEX "post_bookmarks_user_id_created_at_idx" ON "post_bookmarks"("user_id", "created_at" DESC);
CREATE UNIQUE INDEX "post_pins_post_id_user_id_key" ON "post_pins"("post_id", "user_id");
CREATE INDEX "post_pins_user_id_idx" ON "post_pins"("user_id");

CREATE INDEX "post_reports_status_created_at_idx" ON "post_reports"("status", "created_at" DESC);
CREATE INDEX "post_reports_post_id_idx" ON "post_reports"("post_id");

CREATE INDEX "notifications_user_id_is_read_created_at_idx" ON "notifications"("user_id", "is_read", "created_at" DESC);
CREATE INDEX "notifications_post_id_idx" ON "notifications"("post_id");

CREATE INDEX "sponsored_ads_is_active_sort_order_idx" ON "sponsored_ads"("is_active", "sort_order");
CREATE INDEX "ad_events_ad_id_event_type_created_at_idx" ON "ad_events"("ad_id", "event_type", "created_at");
CREATE UNIQUE INDEX "community_links_platform_key" ON "community_links"("platform");
CREATE INDEX "community_links_is_active_sort_order_idx" ON "community_links"("is_active", "sort_order");

CREATE UNIQUE INDEX "media_files_storage_path_key" ON "media_files"("storage_path");
CREATE INDEX "media_files_uploaded_by_id_purpose_idx" ON "media_files"("uploaded_by_id", "purpose");

CREATE UNIQUE INDEX "role_permissions_role_permission_key" ON "role_permissions"("role", "permission");
CREATE INDEX "role_permissions_role_idx" ON "role_permissions"("role");

CREATE INDEX "audit_logs_actor_id_created_at_idx" ON "audit_logs"("actor_id", "created_at" DESC);
CREATE INDEX "audit_logs_resource_type_resource_id_idx" ON "audit_logs"("resource_type", "resource_id");
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs"("created_at" DESC);

-- Foreign Keys
ALTER TABLE "user_profiles" ADD CONSTRAINT "user_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "otp_verifications" ADD CONSTRAINT "otp_verifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "auth_sessions" ADD CONSTRAINT "auth_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "user_settings" ADD CONSTRAINT "user_settings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "notification_preferences" ADD CONSTRAINT "notification_preferences_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "user_devices" ADD CONSTRAINT "user_devices_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "institution_classes" ADD CONSTRAINT "institution_classes_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "institution_divisions" ADD CONSTRAINT "institution_divisions_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "workspaces" ADD CONSTRAINT "workspaces_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "workspaces" ADD CONSTRAINT "workspaces_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "workspace_members" ADD CONSTRAINT "workspace_members_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "workspace_members" ADD CONSTRAINT "workspace_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "user_institution_subscriptions" ADD CONSTRAINT "user_institution_subscriptions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "user_institution_subscriptions" ADD CONSTRAINT "user_institution_subscriptions_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "user_institution_subscriptions" ADD CONSTRAINT "user_institution_subscriptions_selected_class_id_fkey" FOREIGN KEY ("selected_class_id") REFERENCES "institution_classes"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "user_institution_subscriptions" ADD CONSTRAINT "user_institution_subscriptions_selected_division_id_fkey" FOREIGN KEY ("selected_division_id") REFERENCES "institution_divisions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "muted_institutions" ADD CONSTRAINT "muted_institutions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "muted_institutions" ADD CONSTRAINT "muted_institutions_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "posts" ADD CONSTRAINT "posts_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "posts" ADD CONSTRAINT "posts_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "post_attachments" ADD CONSTRAINT "post_attachments_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "post_likes" ADD CONSTRAINT "post_likes_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "post_likes" ADD CONSTRAINT "post_likes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "post_bookmarks" ADD CONSTRAINT "post_bookmarks_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "post_bookmarks" ADD CONSTRAINT "post_bookmarks_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "post_pins" ADD CONSTRAINT "post_pins_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "post_pins" ADD CONSTRAINT "post_pins_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "post_reports" ADD CONSTRAINT "post_reports_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "post_reports" ADD CONSTRAINT "post_reports_reporter_id_fkey" FOREIGN KEY ("reporter_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "post_reports" ADD CONSTRAINT "post_reports_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "posts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ad_events" ADD CONSTRAINT "ad_events_ad_id_fkey" FOREIGN KEY ("ad_id") REFERENCES "sponsored_ads"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ad_events" ADD CONSTRAINT "ad_events_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "media_files" ADD CONSTRAINT "media_files_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "app_configurations" ADD CONSTRAINT "app_configurations_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
