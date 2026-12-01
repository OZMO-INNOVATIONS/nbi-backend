# Architecture — NBI Backend

## Modular Monolith Structure

```text
src/
├── main.ts                      # Express bootstrap, Helmet, CORS, ValidationPipe, Swagger (/api/docs)
├── app.module.ts                # Root module, global Guards, Interceptors, Exception Filter, Throttler
├── config/
│   └── env.config.ts            # Typed configuration & production secret validation
├── prisma/
│   ├── prisma.module.ts         # Global Prisma lifecycle management
│   └── prisma.service.ts
├── common/
│   ├── decorators/              # @Public, @Roles, @RequirePermissions, @CurrentUser
│   ├── dto/                     # PaginationQueryDto
│   ├── filters/                 # GlobalHttpExceptionFilter -> standard error envelope
│   ├── guards/                  # JwtAuthGuard, RolesGuard, PermissionsGuard, InstitutionAccessGuard
│   ├── interceptors/            # ResponseTransformInterceptor -> standard success/pagination envelope
│   ├── interfaces/              # ApiSuccessResponse, ApiErrorResponse, PaginatedPayload
│   ├── services/                # SupabaseService (Storage), CacheService (Redis or in-memory TTL)
│   └── utils/                   # Input sanitization, slugify, relative timestamps
└── modules/
    ├── audit/                   # Global AuditService + AuditRepository
    ├── auth/                    # OTP lifecycle, SMS provider adapter, JWT + refresh token rotation
    ├── users/                   # Profile, phone change verification, subscriptions, settings
    ├── media/                   # Supabase Storage uploads, magic-byte validation, signed URLs
    ├── workspaces/              # Transactional workspace + institution creation, member management
    ├── institutions/            # Search, follow/unfollow, class & division configuration
    ├── notifications/           # DB notifications + optional FCM & BullMQ/Redis async dispatch
    ├── feed/                    # DB-scoped feed, post CRUD, atomic like/bookmark/pin/mute/report, ads
    ├── community/               # Dynamic community links
    ├── system/                  # Health check, public app config, onboarding roles
    └── admin/                   # Super Admin dashboard, moderation, RBAC management, audit logs
```

---

## Request Lifecycle

```text
HTTP Request
  -> Helmet / Compression / CORS
  -> ThrottlerGuard (Rate Limiting)
  -> JwtAuthGuard (validates JWT + active non-revoked AuthSession)
  -> RolesGuard & PermissionsGuard & InstitutionAccessGuard
  -> ValidationPipe (DTO validation, whitelist, transform, sanitization)
  -> Controller (HTTP mapping only)
  -> Service (business logic, transactions, audit logging)
  -> Repository / PrismaService -> Supabase PostgreSQL
  -> ResponseTransformInterceptor / GlobalHttpExceptionFilter
```

---

## Cost-Efficient Optional Infrastructure

- **Redis & BullMQ:** When `REDIS_URL` is provided, `CacheService` uses Redis and `NotificationsService` processes pushes via BullMQ workers. When omitted, `CacheService` uses a bounded in-memory TTL cache and notifications dispatch asynchronously in-process — zero mandatory Redis dependency.
- **Firebase Cloud Messaging:** When `FIREBASE_SERVICE_ACCOUNT` is provided, push notifications are delivered via FCM alongside PostgreSQL notification records. When omitted, PostgreSQL notifications still work cleanly.
