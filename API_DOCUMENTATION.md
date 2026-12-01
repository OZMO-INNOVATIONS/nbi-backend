# Notice Board India (NBI) — Complete REST API Documentation

> **Version:** `1.0.0`  
> **Base Path (local):** `http://localhost:3000/v1`  
> **Base Path (Render live):** `https://nbi-backend-140m.onrender.com/v1`  
> **Base Path (production domain):** `https://api.noticeboardindia.in/v1`  
> **Interactive Swagger UI:** `https://nbi-backend-140m.onrender.com/api/docs` (`/api/docs`)  
> **Content-Type:** `application/json` (and `multipart/form-data` for logo/media/attachment uploads)  
> **Date Format:** ISO-8601 UTC strings (e.g., `2026-11-30T08:45:00.000Z`)

---

## Table of Contents

1. [Global Conventions & Envelopes](#1-global-conventions--envelopes)
2. [Error Codes Reference](#2-error-codes-reference)
3. [Module 1: System & Metadata (`/v1/health`, `/v1/app/config`, `/v1/roles`)](#3-module-1-system--metadata)
4. [Module 2: Authentication (`/v1/auth`)](#4-module-2-authentication)
5. [Module 3: User Profile, Subscriptions & Settings (`/v1/user`)](#5-module-3-user-profile-subscriptions--settings)
6. [Module 4: Workspaces (`/v1/workspaces`)](#6-module-4-workspaces)
7. [Module 5: Institutions & Class/Division Configuration (`/v1/institutions`)](#7-module-5-institutions--classdivision-configuration)
8. [Module 6: School Feed, Posts, Interactions & Sponsored Store (`/v1/feed`)](#8-module-6-school-feed-posts-interactions--sponsored-store)
9. [Module 7: Media Storage (`/v1/media`)](#9-module-7-media-storage)
10. [Module 8: Notifications & Devices (`/v1/notifications`)](#10-module-8-notifications--devices)
11. [Module 9: Community (`/v1/community`)](#11-module-9-community)
12. [Module 10: Super Admin (`/v1/admin`)](#12-module-10-super-admin)
13. [Flutter (`nbi_web`) Integration Guide](#13-flutter-nbi_web-integration-guide)

---

## 1. Global Conventions & Envelopes

### Authentication Header
All protected endpoints require a valid session-bound JWT access token:
```http
Authorization: Bearer <accessToken>
```

### Standard Success Envelope
Every `2xx` JSON response is wrapped by `ResponseTransformInterceptor`:
```json
{
  "status": "success",
  "message": "Optional human-readable message",
  "data": {},
  "meta": {
    "timestamp": "2026-11-30T08:45:00.000Z"
  }
}
```

### Standard Paginated Envelope
Paginated endpoints accept `?page=1&limit=20` (`limit` max `100`):
```json
{
  "status": "success",
  "data": [],
  "meta": {
    "timestamp": "2026-11-30T08:45:00.000Z",
    "pagination": {
      "page": 1,
      "limit": 20,
      "total": 48,
      "hasNext": true,
      "nextCursor": "550e8400-e29b-41d4-a716-446655440000"
    }
  }
}
```
*(Note: `nextCursor` is included on cursor-capable endpoints such as `GET /v1/feed/posts`.)*

### Standard Error Envelope
Every `4xx` / `5xx` error is formatted by `GlobalHttpExceptionFilter`:
```json
{
  "status": "error",
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Please check the submitted fields.",
    "details": {
      "validationErrors": [
        "Must be a valid 10-digit Indian mobile number"
      ]
    }
  }
}
```

---

## 2. Error Codes Reference

| HTTP Status | Error `code` | Description |
|---|---|---|
| `400` | `VALIDATION_ERROR` | DTO validation failure, unknown fields (`forbidNonWhitelisted`), or malformed input |
| `400` | `INVALID_OTP` | Entered 4-digit OTP does not match or no active session exists |
| `400` | `PHONE_VERIFICATION_REQUIRED` | Attempted to change `phone` in `/user/profile/update` without OTP flow |
| `400` | `INVALID_INSTITUTION` / `INVALID_CLASS_SELECTION` / `INVALID_DIVISION_SELECTION` | Class/division does not belong to the institution |
| `400` | `INVALID_TARGET_CLASS` / `INVALID_TARGET_DIVISION` | Post target class/division does not exist for the institution |
| `400` | `FILE_REQUIRED` / `UNSUPPORTED_MEDIA_TYPE` / `FILE_TOO_LARGE` / `INVALID_FILE_SIGNATURE` | Media upload validation failure |
| `401` | `UNAUTHORIZED` / `INVALID_TOKEN` / `SESSION_REVOKED` | Missing, expired, or revoked access token |
| `401` | `INVALID_REFRESH_TOKEN` / `REFRESH_TOKEN_EXPIRED` / `REFRESH_TOKEN_REUSED` | Refresh token invalid, expired, or reused (revokes all sessions) |
| `403` | `FORBIDDEN_ROLE` / `FORBIDDEN_PERMISSION` / `INSTITUTION_ACCESS_DENIED` | Insufficient role, RBAC permission, or institution ownership |
| `403` | `ACCOUNT_INACTIVE` | User account is suspended, inactive, or soft-deleted |
| `404` | `NOT_FOUND` / `*_NOT_FOUND` | Requested user, workspace, institution, post, media, report, ad, or OTP session not found |
| `409` | `UNIQUE_CONSTRAINT_VIOLATION` / `EMAIL_ALREADY_IN_USE` / `PHONE_ALREADY_IN_USE` | Duplicate email or mobile number |
| `409` | `WORKSPACE_SLUG_TAKEN` / `INSTITUTION_CODE_EXISTS` | Duplicate workspace URL slug or institution code |
| `410` | `OTP_EXPIRED` | OTP TTL (default 300s) elapsed |
| `423` | `MAX_ATTEMPTS_EXCEEDED` | OTP verification attempts exceeded (default 5) |
| `429` | `RATE_LIMIT_EXCEEDED` / `OTP_RATE_LIMIT` / `RESEND_COOLDOWN_ACTIVE` | Throttler limit or 30s OTP resend cooldown active |
| `503` | `SMS_PROVIDER_NOT_CONFIGURED` / `SMS_DELIVERY_FAILED` / `STORAGE_NOT_CONFIGURED` | Upstream SMS gateway or Supabase Storage not configured |

---

## 3. Module 1: System & Metadata

### `GET /v1/health`
Health and database readiness probe.
- **Auth:** Public
- **Response (`200 OK`):**
```json
{
  "status": "success",
  "data": {
    "service": "nbi-backend",
    "status": "ok",
    "database": "connected",
    "uptimeSeconds": 142
  },
  "meta": { "timestamp": "2026-11-30T08:45:00.000Z" }
}
```
*(Note: `database` can be `"connected"`, `"disconnected"`, or `"not_configured"`.)*

### `GET /v1/app/config`
Returns public client configuration flags from `app_configurations`.
- **Auth:** Public
- **Response (`200 OK`):**
```json
{
  "status": "success",
  "data": {
    "otpConfig": {
      "length": 4,
      "expirySeconds": 300,
      "resendCooldownSeconds": 30
    },
    "studentRoleEnabled": true,
    "feedCategories": [
      { "key": "all", "label": "All" },
      { "key": "announcements", "label": "Announcements" },
      { "key": "homework", "label": "Homework" },
      { "key": "events", "label": "Events" },
      { "key": "fees", "label": "Fees" }
    ]
  },
  "meta": { "timestamp": "2026-11-30T08:45:00.000Z" }
}
```

### `GET /v1/roles`
Returns selectable onboarding roles for `SelectRoleScreen`. Includes `student` when `student_role_enabled` is `true` in `app_configurations`.
- **Auth:** Public
- **Response (`200 OK`):**
```json
{
  "status": "success",
  "data": [
    {
      "role": "institution",
      "title": "Institution / Admin",
      "description": "I manage the overall operations, publish official school notices, and configure our workspace.",
      "tagText": "Create Workspace"
    },
    {
      "role": "teacher",
      "title": "Teacher / Faculty",
      "description": "I manage classes, create posts, share homework, and communicate updates with students & parents.",
      "tagText": "Join Institution"
    },
    {
      "role": "parent",
      "title": "Parent / Guardian",
      "description": "I want to follow my child’s school, receive timely notices, homework updates, and fee reminders.",
      "tagText": "Follow School"
    }
  ],
  "meta": { "timestamp": "2026-11-30T08:45:00.000Z" }
}
```

---

## 4. Module 2: Authentication

### `POST /v1/auth/send-otp`
Generates and sends a 4-digit OTP for signup or login.
- **Auth:** Public
- **Rate Limit:** 5 requests/minute per IP + max 5 OTPs per phone per 10 minutes + 30s cooldown
- **Request Body:**
```json
{
  "fullName": "Rahul Sharma",
  "email": "rahul.sharma@gmail.com",
  "phone": "8787878888",
  "countryCode": "+91",
  "role": "institution",
  "termsAgreed": true
}
```
- **Validation Rules:**
  - `fullName`: non-empty string, max 150 chars
  - `email`: valid email (normalized lowercase)
  - `phone`: 10-digit Indian mobile (`^[6-9]\d{9}$`)
  - `countryCode`: optional (`^\+\d{1,4}$`, default `"+91"`)
  - `role`: `institution | teacher | parent | student` (`super_admin` is rejected)
  - `termsAgreed`: must be `true`
- **Response (`200 OK`):**
```json
{
  "status": "success",
  "message": "OTP sent successfully",
  "data": {
    "otpSessionId": "550e8400-e29b-41d4-a716-446655440000",
    "phone": "+918787878888",
    "expiresInSeconds": 300,
    "resendAfterSeconds": 30
  },
  "meta": { "timestamp": "2026-11-30T08:45:00.000Z" }
}
```
- **Errors:** `400 VALIDATION_ERROR`, `429 OTP_RATE_LIMIT`, `429 RESEND_COOLDOWN_ACTIVE`, `503 SMS_PROVIDER_NOT_CONFIGURED`

---

### `POST /v1/auth/resend-otp`
Resends a fresh 4-digit OTP after the 30-second cooldown elapses.
- **Auth:** Public
- **Rate Limit:** 5 requests/minute per IP
- **Request Body:**
```json
{
  "phone": "8787878888",
  "email": "rahul.sharma@gmail.com",
  "otpSessionId": "550e8400-e29b-41d4-a716-446655440000"
}
```
- **Response (`200 OK`):**
```json
{
  "status": "success",
  "message": "OTP resent successfully",
  "data": {
    "otpSessionId": "550e8400-e29b-41d4-a716-446655440000",
    "phone": "+918787878888",
    "expiresInSeconds": 300,
    "resendAfterSeconds": 30
  },
  "meta": { "timestamp": "2026-11-30T08:45:35.000Z" }
}
```
- **Errors:** `404 OTP_SESSION_NOT_FOUND`, `429 RESEND_COOLDOWN_ACTIVE`

---

### `POST /v1/auth/verify-otp`
Verifies the 4-digit OTP, creates or authenticates the user, creates an `auth_sessions` record, and returns tokens + `nextStep`.
- **Auth:** Public
- **Rate Limit:** 10 requests/minute per IP
- **Request Body:** (accepts either `otp` string **or** `otpDigits` 4-element string array)
```json
{
  "phone": "8787878888",
  "otp": "1234",
  "role": "institution",
  "fullName": "Rahul Sharma",
  "email": "rahul.sharma@gmail.com",
  "otpSessionId": "550e8400-e29b-41d4-a716-446655440000"
}
```
- **Response (`200 OK`):**
```json
{
  "status": "success",
  "data": {
    "accessToken": "eyJhbGciOiJIUzI1NiIs...",
    "refreshToken": "eyJhbGciOiJIUzI1NiIs...",
    "expiresIn": 3600,
    "isNewUser": true,
    "nextStep": "create_workspace",
    "user": {
      "id": "b3b8c9d0-1111-4444-8888-222233334444",
      "fullName": "Rahul Sharma",
      "email": "rahul.sharma@gmail.com",
      "phone": "8787878888",
      "role": "institution",
      "isVerified": true,
      "status": "Active Member"
    }
  },
  "meta": { "timestamp": "2026-11-30T08:46:00.000Z" }
}
```
- **`nextStep` values:**
  - `"create_workspace"` (`institution` without an owned/managed workspace)
  - `"select_institution"` (`teacher`/`parent`/`student` with 0 followed institutions)
  - `"school_feed"` (onboarding complete)
- **Errors:** `400 INVALID_OTP`, `403 ACCOUNT_INACTIVE`, `409 EMAIL_ALREADY_IN_USE`, `410 OTP_EXPIRED`, `423 MAX_ATTEMPTS_EXCEEDED`

---

### `POST /v1/auth/refresh`
Rotates the refresh token (revokes old session, detects reuse and revokes all user sessions if reused) and returns a fresh token pair.
- **Auth:** Public (requires valid `refreshToken`)
- **Request Body:**
```json
{
  "refreshToken": "eyJhbGciOiJIUzI1NiIs..."
}
```
- **Response (`200 OK`):**
```json
{
  "status": "success",
  "data": {
    "accessToken": "eyJhbGciOiJIUzI1NiIs...",
    "refreshToken": "eyJhbGciOiJIUzI1NiIs...",
    "expiresIn": 3600
  },
  "meta": { "timestamp": "2026-11-30T09:45:00.000Z" }
}
```
- **Errors:** `401 INVALID_REFRESH_TOKEN`, `401 REFRESH_TOKEN_EXPIRED`, `401 REFRESH_TOKEN_REUSED`, `401 SESSION_NOT_FOUND`

---

### `POST /v1/auth/logout`
Revokes the current session (or all active sessions when `allDevices: true`).
- **Auth:** Bearer Token
- **Request Body:**
```json
{
  "allDevices": false
}
```
- **Response (`200 OK`):**
```json
{
  "status": "success",
  "message": "Logged out successfully",
  "data": { "loggedOut": true },
  "meta": { "timestamp": "2026-11-30T09:50:00.000Z" }
}
```

---

### `GET /v1/auth/session`
Returns the current authenticated session user and computed onboarding `nextStep`.
- **Auth:** Bearer Token
- **Response (`200 OK`):**
```json
{
  "status": "success",
  "data": {
    "sessionId": "550e8400-e29b-41d4-a716-446655440000",
    "nextStep": "school_feed",
    "user": {
      "id": "b3b8c9d0-1111-4444-8888-222233334444",
      "fullName": "Rahul Sharma",
      "email": "rahul.sharma@gmail.com",
      "phone": "8787878888",
      "role": "institution",
      "profileSubRole": null,
      "avatarUrl": null,
      "isVerified": true,
      "status": "Active Member"
    }
  },
  "meta": { "timestamp": "2026-11-30T09:51:00.000Z" }
}
```

---

## 5. Module 3: User Profile, Subscriptions & Settings

### `GET /v1/user/profile`
Fetches the authenticated user's profile and followed institutions with selected class/division.
- **Auth:** Bearer Token
- **Response (`200 OK`):**
```json
{
  "status": "success",
  "data": {
    "id": "b3b8c9d0-1111-4444-8888-222233334444",
    "fullName": "Rahul Dev Sharma",
    "email": "rahul.sharma@nbi-school.edu.in",
    "phone": "9876543210",
    "role": "parent",
    "profileSubRole": "Student",
    "avatarUrl": "https://your-project.supabase.co/storage/v1/object/public/nbi-public/avatar/...",
    "isVerified": true,
    "status": "Active Member",
    "bio": null,
    "designation": null,
    "city": "Thiruvananthapuram",
    "pincode": "695006",
    "followedSchools": [
      {
        "institutionId": "11111111-2222-4333-8444-555555555555",
        "name": "Kendriya Vidyalaya Pangode",
        "crestUrl": "https://...",
        "badgeColor": "#1E3A8A",
        "location": "Pangode, Thiruvananthapuram",
        "city": "Thiruvananthapuram",
        "selectedClass": "10",
        "selectedDivision": "A"
      }
    ]
  },
  "meta": { "timestamp": "2026-11-30T10:00:00.000Z" }
}
```

### `PUT /v1/user/profile/update`
Updates profile fields. If `phone` differs from the current phone, returns `400 PHONE_VERIFICATION_REQUIRED` (use the phone-change OTP endpoints below).
- **Auth:** Bearer Token
- **Request Body:** (all fields optional)
```json
{
  "fullName": "Rahul Dev Sharma",
  "email": "rahul.sharma@nbi-school.edu.in",
  "phone": "9876543210",
  "profileSubRole": "Parent",
  "avatarUrl": "https://...",
  "bio": "Parent of Class 10A student",
  "designation": "Parent",
  "city": "Thiruvananthapuram",
  "pincode": "695006"
}
```
- **Response (`200 OK`):** Same shape as `GET /v1/user/profile` with `"message": "Profile updated successfully"`.

### `POST /v1/user/phone/request-change`
Sends a 4-digit OTP to a new 10-digit Indian mobile number to verify ownership before updating.
- **Auth:** Bearer Token
- **Request Body:** `{ "newPhone": "9876543211" }`
- **Response (`200 OK`):**
```json
{
  "status": "success",
  "message": "Verification OTP sent to new phone number",
  "data": {
    "otpSessionId": "...",
    "phone": "+919876543211",
    "expiresInSeconds": 300
  },
  "meta": { "timestamp": "2026-11-30T10:02:00.000Z" }
}
```
- **Errors:** `409 PHONE_ALREADY_IN_USE`

### `POST /v1/user/phone/verify-change`
Verifies the phone-change OTP and updates `users.phone`.
- **Auth:** Bearer Token
- **Request Body:** `{ "newPhone": "9876543211", "otp": "1234" }`
- **Response (`200 OK`):** `{ "status": "success", "message": "Phone number updated successfully", "data": { "phone": "9876543211", "verified": true }, ... }`

### `GET /v1/user/subscriptions`
Lists followed institutions with selected class, division, and `isMuted` flag.
- **Auth:** Bearer Token
- **Response (`200 OK`):** Array of `{ institutionId, name, location, city, crestUrl, badgeColor, selectedClass, selectedDivision, isMuted }`.

### `GET /v1/user/settings`
Reads notification, privacy, security, and category preferences.
- **Auth:** Bearer Token
- **Response (`200 OK`):**
```json
{
  "status": "success",
  "data": {
    "pushNotifications": true,
    "smsWeatherAlerts": true,
    "dailyDigestEmail": true,
    "privacySettings": {},
    "securitySettings": {},
    "categoryPreferences": {
      "announcements": true,
      "homework": true,
      "events": true,
      "fees": true,
      "quietHoursStart": null,
      "quietHoursEnd": null
    }
  },
  "meta": { "timestamp": "2026-11-30T10:05:00.000Z" }
}
```

### `PUT /v1/user/settings`
Updates user settings and category notification preferences.
- **Auth:** Bearer Token
- **Request Body:** (all fields optional)
```json
{
  "pushNotifications": true,
  "smsWeatherAlerts": false,
  "dailyDigestEmail": true,
  "privacySettings": { "showPhoneToTeachers": false },
  "securitySettings": { "twoFactorEnabled": true },
  "categoryPreferences": {
    "announcements": true,
    "homework": true,
    "events": true,
    "fees": false,
    "quietHoursStart": "22:00",
    "quietHoursEnd": "06:30"
  }
}
```
- **Response (`200 OK`):** Updated settings payload with `"message": "Settings updated successfully"`.

### `DELETE /v1/user/account`
Soft-deletes (`status = deleted`) the user account, revokes all active `auth_sessions`, and deactivates registered `user_devices`.
- **Auth:** Bearer Token
- **Response (`200 OK`):** `{ "status": "success", "message": "Account deactivated successfully", "data": { "deactivated": true }, ... }`

---

## 6. Module 4: Workspaces

### `GET /v1/workspaces`
Lists workspaces owned or managed by the authenticated user.
- **Auth:** Bearer Token
- **Response (`200 OK`):** Array of workspace summary objects (`id`, `institutionId`, `institutionName`, `workspaceName`, `workspaceUrl`, `institutionType`, `institutionCode`, `schoolLogoUrl`, `adminFullName`, `adminDesignation`, `adminEmail`, `adminMobile`, `status`, `createdDate`).

### `GET /v1/workspaces/metadata`
Returns dropdown options for `CreateWorkspaceScreen`.
- **Auth:** Bearer Token
- **Response (`200 OK`):**
```json
{
  "status": "success",
  "data": {
    "institutionTypes": [
      "Higher Secondary School",
      "High School & Primary",
      "Degree College / University",
      "Coaching & Entrance Academy",
      "International School"
    ],
    "designations": [
      "Principal / Headmaster",
      "Director / Chairperson",
      "Dean / Administrator",
      "Vice Principal",
      "IT Admin / Technical Officer",
      "Trustee / Correspondent"
    ]
  },
  "meta": { "timestamp": "2026-11-30T10:10:00.000Z" }
}
```

### `GET /v1/workspaces/check-subdomain?workspaceName=oxford-high-school-workspace`
Checks slug availability and returns suggested alternatives if taken.
- **Auth:** Bearer Token
- **Query Params:** `workspaceName` (required)
- **Response (`200 OK`):**
```json
{
  "status": "success",
  "data": {
    "workspaceName": "oxford-high-school-workspace",
    "available": true,
    "suggestedAlternatives": []
  },
  "meta": { "timestamp": "2026-11-30T10:11:00.000Z" }
}
```

### `POST /v1/workspaces/create`
Atomically creates an `Institution`, default `InstitutionClass` (`LKG`, `UKG`, `1`–`10`) and `InstitutionDivision` (`A`–`E`), `Workspace`, owner `WorkspaceMember`, and `UserInstitutionSubscription`.
- **Auth:** Bearer Token | **Roles:** `institution`, `super_admin` | **Permission:** `workspace:create`
- **Content-Type:** `multipart/form-data` (optional `schoolLogo` file field) **or** `application/json` (optional `schoolLogoUrl`)
- **Fields:**
  - `institutionName` (required, max 200)
  - `workspaceName` (required, lowercase slug `^[a-z0-9]+(?:-[a-z0-9]+)*$`)
  - `institutionType` (required, max 120)
  - `institutionCode` (required, unique, uppercased, max 64)
  - `schoolLogo` (optional file: `png/jpg/jpeg/webp/svg`) OR `schoolLogoUrl` (optional URL)
  - `adminFullName` (required)
  - `adminDesignation` (required)
  - `adminEmail` (required, valid email)
  - `adminMobile` (required, `^[6-9]\d{9}$`)
  - `location`, `city`, `pincode` (optional; 6-digit pincode)
- **Response (`201 Created`):**
```json
{
  "status": "success",
  "data": {
    "id": "ws-uuid",
    "institutionId": "inst-uuid",
    "institutionName": "Oxford High School",
    "workspaceName": "oxford-high-school-workspace",
    "workspaceUrl": "nbi.in/oxford-high-school-workspace",
    "institutionType": "Higher Secondary School",
    "institutionCode": "NBI-SCH-8842",
    "schoolLogoUrl": "https://...",
    "adminFullName": "Rahul Sharma",
    "adminDesignation": "Principal / Headmaster",
    "adminEmail": "principal@oxfordhigh.edu.in",
    "adminMobile": "8787878888",
    "status": "Active & Verified",
    "createdDate": "2026-11-30T10:15:00.000Z"
  },
  "meta": { "timestamp": "2026-11-30T10:15:00.000Z" }
}
```
- **Errors:** `409 WORKSPACE_SLUG_TAKEN`, `409 INSTITUTION_CODE_EXISTS`, `403 FORBIDDEN_ROLE`

### `GET /v1/workspaces/:id` & `GET /v1/workspaces/:id/members`
Returns workspace details and active members (only accessible to owner, active workspace member, or `super_admin`).

### `POST /v1/workspaces/:id/members`
Adds or updates a workspace member by mobile number.
- **Auth:** Bearer Token | **Roles:** `institution`, `super_admin`
- **Request Body:** `{ "phone": "9876543210", "memberRole": "teacher", "designation": "Senior Math Faculty" }` (`memberRole`: `owner | admin | teacher | viewer`)

### `DELETE /v1/workspaces/:id/members/:memberId`
Deactivates a non-owner workspace member.
- **Auth:** Bearer Token | **Roles:** `institution`, `super_admin`

---

## 7. Module 5: Institutions & Class/Division Configuration

### `GET /v1/institutions` & `GET /v1/institutions/search`
Lists or searches active institutions by `name`, `location`, `city`, or `pincode` with `isFollowing` computed for the current user.
- **Auth:** Bearer Token
- **Query Params:** `?q=Pangode&city=Thiruvananthapuram&pincode=695006&page=1&limit=20`
- **Response (`200 OK`):** Paginated array:
```json
{
  "status": "success",
  "data": [
    {
      "id": "11111111-2222-4333-8444-555555555555",
      "name": "Kendriya Vidyalaya Pangode",
      "location": "Pangode, Thiruvananthapuram",
      "city": "Thiruvananthapuram",
      "pincode": "695006",
      "badgeColor": "#1E3A8A",
      "crestUrl": "https://...",
      "institutionType": "Higher Secondary School",
      "isVerified": true,
      "isFollowing": false
    }
  ],
  "meta": {
    "timestamp": "2026-11-30T10:20:00.000Z",
    "pagination": { "page": 1, "limit": 20, "total": 1, "hasNext": false }
  }
}
```

### `POST /v1/institutions/follow`
Follows or unfollows one institution, or batch-follows multiple institutions.
- **Auth:** Bearer Token
- **Request Body (Single Toggle):** `{ "institutionId": "11111111-2222-4333-8444-555555555555", "follow": true }`
- **Request Body (Batch):** `{ "institutionIds": ["11111111-...", "22222222-..."] }`
- **Response (`200 OK`):**
```json
{
  "status": "success",
  "data": {
    "followedInstitutionIds": ["11111111-..."],
    "totalFollowing": 1
  },
  "meta": { "timestamp": "2026-11-30T10:21:00.000Z" }
}
```

### `DELETE /v1/institutions/follow/:institutionId`
Unfollows a single institution and returns updated `{ followedInstitutionIds, totalFollowing }`.

### `GET /v1/institutions/classes`
Returns available classes/divisions and saved selection for the user's followed institutions.
- **Auth:** Bearer Token
- **Query Params:** `?institutionIds=uuid1,uuid2` (optional)
- **Response (`200 OK`):**
```json
{
  "status": "success",
  "data": [
    {
      "id": "11111111-2222-4333-8444-555555555555",
      "name": "Kendriya Vidyalaya Pangode",
      "crestUrl": "https://...",
      "classes": ["LKG", "UKG", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10"],
      "divisions": ["A", "B", "C", "D", "E"],
      "selectedClass": "10",
      "selectedDivision": "A"
    }
  ],
  "meta": { "timestamp": "2026-11-30T10:22:00.000Z" }
}
```

### `POST /v1/institutions/classes`
Validates that each `selectedClass` and `selectedDivision` belong to that institution and persists the selections.
- **Auth:** Bearer Token
- **Request Body:**
```json
{
  "configs": [
    {
      "institutionId": "11111111-2222-4333-8444-555555555555",
      "selectedClass": "10",
      "selectedDivision": "A"
    }
  ]
}
```
- **Response (`200 OK`):** Same array format as `GET /v1/institutions/classes`.

### `GET /v1/institutions/:id` & `GET /v1/institutions/:id/classes`
Returns institution details (including `isFollowing`, `selectedClass`, `selectedDivision`, `classes`, `divisions`) or just its configured `classes` & `divisions`.

### `PUT /v1/institutions/:id/classes`
Replaces active classes and divisions configured for an institution.
- **Auth:** Bearer Token | **Roles:** `institution`, `super_admin` | **Guard:** `InstitutionAccessGuard`
- **Request Body:** `{ "classes": ["LKG", "UKG", "1", "2"], "divisions": ["A", "B", "C"] }`

---

## 8. Module 6: School Feed, Posts, Interactions & Sponsored Store

### `GET /v1/feed/posts`
Returns personalized notices filtered at the database level by followed/managed institutions, configured class/division, category, search query, and bookmarks.
- **Auth:** Bearer Token
- **Query Params:**
  - `category`: `all | announcements | homework | events | fees` (default `all`)
  - `q`: searches `title`, `content`, `institution.name`
  - `institutionId`: UUID filter
  - `bookmarkedOnly`: `true | false`
  - `excludeMuted`: `true | false`
  - `page` (default `1`), `limit` (default `20`), `cursor` (optional post UUID for keyset pagination)
- **Response (`200 OK`):**
```json
{
  "status": "success",
  "data": [
    {
      "id": "post-uuid",
      "institutionId": "inst-uuid",
      "schoolName": "Kendriya Vidyalaya Pangode",
      "schoolLogo": "https://...",
      "authorMeta": "Admin • Just now",
      "category": "announcements",
      "badgeText": "📌 URGENT",
      "badgeType": "urgent",
      "title": "School Closed Tomorrow Due to Weather",
      "content": "Dear Parents, due to severe weather warnings...",
      "targetClass": "10",
      "targetDivision": "A",
      "isUrgent": true,
      "attachmentName": "Ch4_Fractions_Guide.pdf",
      "attachmentSize": "1.2 MB",
      "attachmentUrl": "https://...",
      "attachments": [
        {
          "id": "att-uuid",
          "fileUrl": "https://...",
          "fileName": "Ch4_Fractions_Guide.pdf",
          "fileSizeLabel": "1.2 MB",
          "mimeType": "application/pdf"
        }
      ],
      "likesCount": 124,
      "isLiked": false,
      "isBookmarked": false,
      "isPinned": false,
      "isMuted": false,
      "status": "published",
      "createdAt": "2026-11-30T08:30:00.000Z"
    }
  ],
  "meta": {
    "timestamp": "2026-11-30T10:30:00.000Z",
    "pagination": {
      "page": 1,
      "limit": 20,
      "total": 1,
      "hasNext": false,
      "nextCursor": null
    }
  }
}
```

### `GET /v1/feed/categories`
Returns active feed filter chips (`all`, `announcements`, `homework`, `events`, `fees`).

### `POST /v1/feed/posts`
Creates and publishes or schedules a notice, optionally attaching a file (`multipart/form-data` field `attachment`) or pre-uploaded `attachmentUrl`, and dispatches notifications to eligible followers.
- **Auth:** Bearer Token | **Roles:** `institution`, `teacher`, `super_admin` | **Permission:** `post:create` | **Guard:** `InstitutionAccessGuard`
- **Fields:**
  - `institutionId` (UUID, required)
  - `category`: `announcements | homework | events | fees` (required)
  - `title` (required, max 255), `content` (required)
  - `badgeType` (optional: `urgent | homework | events | fees | announcement`), `badgeText` (optional)
  - `targetClass`, `targetDivision` (optional; validated against institution)
  - `isUrgent`, `isPinnedByAdmin` (optional booleans; `isPinnedByAdmin` honored only for `institution` / `super_admin`)
  - `status`: `draft | published | scheduled | archived` (default `published`), `scheduledFor` (ISO-8601)
  - `attachment` (multipart file) OR `attachmentUrl`, `attachmentName`, `attachmentSize`, `attachmentMimeType`
- **Response (`201 Created`):** Formatted post object.

### `GET /v1/feed/posts/:id`
Returns a single post with per-user `isLiked`, `isBookmarked`, `isPinned`, `isMuted` flags.

### `PUT /v1/feed/posts/:id` & `DELETE /v1/feed/posts/:id`
Updates or archives/soft-deletes a post.
- **Auth:** Bearer Token | **Roles:** `institution`, `teacher`, `super_admin` | **Permissions:** `post:update` / `post:delete` (teachers can edit/delete only their own posts).

### `POST /v1/feed/posts/like`
Atomically toggles or sets post like status and updates `likesCount`.
- **Auth:** Bearer Token | **Permission:** `post:interact`
- **Request Body:** `{ "postId": "post-uuid", "isLiked": true }` (`isLiked` optional to toggle)
- **Response (`200 OK`):** `{ "postId": "post-uuid", "isLiked": true, "likesCount": 125 }`

### `POST /v1/feed/posts/bookmark`
Toggles or sets bookmark status.
- **Auth:** Bearer Token | **Permission:** `post:interact`
- **Request Body:** `{ "postId": "post-uuid", "isBookmarked": true }`
- **Response (`200 OK`):** `{ "postId": "post-uuid", "isBookmarked": true }`

### `POST /v1/feed/posts/pin`
Pins or unpins a post (`scope: "personal"` for current user, or `scope: "admin"` for `institution` / `super_admin`).
- **Auth:** Bearer Token | **Permission:** `post:interact`
- **Request Body:** `{ "postId": "post-uuid", "isPinned": true, "scope": "personal" }`
- **Response (`200 OK`):** `{ "postId": "post-uuid", "isPinned": true }`

### `POST /v1/feed/schools/mute`
Mutes or unmutes alerts/notifications for an institution.
- **Auth:** Bearer Token
- **Request Body:** `{ "institutionId": "inst-uuid", "isMuted": true }`
- **Response (`200 OK`):** `{ "institutionId": "inst-uuid", "isMuted": true }`

### `POST /v1/feed/posts/report`
Files a moderation report for a post.
- **Auth:** Bearer Token | **Permission:** `post:interact`
- **Request Body:** `{ "postId": "post-uuid", "reason": "Incorrect information" }`
- **Response (`201 Created`):** `{ "reportId": "rep-uuid", "status": "submitted" }`

### `GET /v1/feed/sponsored`
Returns active sponsored store slides ordered by `sortOrder ASC`.
- **Auth:** Bearer Token
- **Response (`200 OK`):** Array of `{ id, title, description, mediaUrl, thumbnailUrl, isVideo, actionText, actionUrl, discountTag }`.

### `POST /v1/feed/sponsored/:adId/track`
Records an ad impression or click and increments `impressionsCount` / `clicksCount`.
- **Auth:** Bearer Token
- **Request Body:** `{ "event": "impression" }` (`impression | click`)
- **Response (`200 OK`):** `{ "tracked": true, "adId": 1, "event": "impression" }`

---

## 9. Module 7: Media Storage

### `POST /v1/media/upload`
Uploads validated files to Supabase Storage (`nbi-public` or `nbi-private`).
- **Auth:** Bearer Token | **Permission:** `media:upload`
- **Content-Type:** `multipart/form-data`
- **Form Fields:**
  - `file`: Binary file (`png/jpg/jpeg/webp/svg` for `school_logo`; `png/jpg/jpeg/webp` for `avatar`; `pdf/png/jpg/jpeg/webp` for `post_attachment`; images/`mp4` for `ad_media`)
  - `purpose`: `school_logo | post_attachment | avatar | ad_media`
- **Response (`201 Created`):**
```json
{
  "status": "success",
  "data": {
    "id": "media-uuid",
    "url": "https://...",
    "storagePath": "post_attachment/user-uuid/file.pdf",
    "fileName": "Ch4_Fractions_Guide.pdf",
    "fileSizeLabel": "1.2 MB",
    "fileSizeBytes": 1258291,
    "mimeType": "application/pdf"
  },
  "meta": { "timestamp": "2026-11-30T10:35:00.000Z" }
}
```

### `GET /v1/media/:id/signed-url`
Issues a 1-hour signed download URL for private storage assets.
- **Auth:** Bearer Token
- **Response (`200 OK`):** `{ "id": "media-uuid", "url": "https://...", "expiresInSeconds": 3600 }`

### `DELETE /v1/media/:id`
Deletes a media file from Supabase Storage and `media_files` (uploader or `super_admin` only).
- **Auth:** Bearer Token
- **Response (`200 OK`):** `{ "deleted": true }`

---

## 10. Module 8: Notifications & Devices

### `GET /v1/notifications`
Lists notifications for the authenticated user with `unreadCount` and pagination.
- **Auth:** Bearer Token
- **Query Params:** `?page=1&limit=20&unreadOnly=true`

### `POST /v1/notifications/devices`
Registers or refreshes an FCM device token.
- **Auth:** Bearer Token
- **Request Body:** `{ "fcmToken": "fcm-token-string", "platform": "web", "deviceName": "Chrome on macOS" }`

### `DELETE /v1/notifications/devices/:token`
Deactivates an FCM device token.
- **Auth:** Bearer Token

### `PUT /v1/notifications/read-all` & `PUT /v1/notifications/:id/read`
Marks all or a single notification as read.
- **Auth:** Bearer Token

---

## 11. Module 9: Community

### `GET /v1/community/links`
Returns active NBI community social channel links (`WhatsApp`, `Telegram`, `Instagram`, etc.).
- **Auth:** Bearer Token
- **Response (`200 OK`):**
```json
{
  "status": "success",
  "data": [
    {
      "id": "link-uuid",
      "platform": "whatsapp",
      "title": "WhatsApp Channel",
      "subtitle": "50k+ Members",
      "url": "https://whatsapp.com/channel/noticeboardindia",
      "iconKey": "whatsapp",
      "sortOrder": 1
    }
  ],
  "meta": { "timestamp": "2026-11-30T10:40:00.000Z" }
}
```

---

## 12. Module 10: Super Admin

All endpoints below require `Authorization: Bearer <token>` with `role = super_admin` and the listed RBAC permission:

| Method & Path | Permission | Purpose |
|---|---|---|
| `GET /v1/admin/dashboard/stats` | `admin:dashboard:read` | Platform totals (users, teachers, parents, institutions, workspaces, posts, open reports, ad impressions/clicks) |
| `GET /v1/admin/users` | `admin:users:manage` | Paginated user list with `?role=&status=&q=` filters |
| `PATCH /v1/admin/users/:id/status` | `admin:users:manage` | Update user status (`active \| inactive \| suspended \| deleted`); revokes sessions when non-active |
| `PATCH /v1/admin/users/:id/role` | `admin:users:manage` | Update user role (`super_admin \| institution \| teacher \| parent \| student`) |
| `GET /v1/admin/institutions` | `admin:institutions:manage` | Paginated institution list including pending approvals |
| `PATCH /v1/admin/institutions/:id/status` | `admin:institutions:manage` | Update institution `status` (`pending \| active \| suspended`) and `isVerified` |
| `GET /v1/admin/workspaces` | `admin:workspaces:manage` | Paginated workspace list |
| `PATCH /v1/admin/workspaces/:id/status` | `admin:workspaces:manage` | Update workspace `status` (`pending \| active \| suspended`) |
| `GET /v1/admin/reports` | `admin:reports:manage` | Paginated reported posts queue |
| `PATCH /v1/admin/reports/:id` | `admin:reports:manage` | Moderate report (`submitted \| under_review \| resolved \| dismissed`) + optional `archivePost: true` |
| `GET /v1/admin/ads` | `admin:ads:manage` | List all sponsored ads with impression/click counters |
| `POST /v1/admin/ads` | `admin:ads:manage` | Create sponsored ad |
| `PUT /v1/admin/ads/:id` | `admin:ads:manage` | Update sponsored ad |
| `DELETE /v1/admin/ads/:id` | `admin:ads:manage` | Delete sponsored ad |
| `POST /v1/admin/community-links` | `admin:community:manage` | Upsert a community link by `platform` |
| `DELETE /v1/admin/community-links/:id` | `admin:community:manage` | Delete a community link |
| `GET /v1/admin/configs` | `admin:config:manage` | List all `app_configurations` |
| `PUT /v1/admin/configs/:key` | `admin:config:manage` | Upsert configuration `{ value, description, isPublic }` |
| `GET /v1/admin/roles/permissions` | `admin:config:manage` | List configured `role_permissions` |
| `PUT /v1/admin/roles/:role/permissions` | `admin:config:manage` | Replace permissions for `:role` and clear RBAC cache |
| `GET /v1/admin/audit-logs` | `admin:audit:read` | Paginated `audit_logs` with `?action=&resourceType=` filters |

---

## 13. Flutter (`nbi_web`) Integration Guide

### Endpoint Alignment with `lib/core/network/api_endpoints.dart`

| `api_endpoints.dart` Constant | Backend Endpoint | Notes |
|---|---|---|
| `sendOtp` | `POST /v1/auth/send-otp` | Returns `otpSessionId`; OTP is never returned in response |
| `resendOtp` | `POST /v1/auth/resend-otp` | Respects `30s` cooldown |
| `verifyOtp` | `POST /v1/auth/verify-otp` | Accepts `otp` string or `otpDigits` list; returns `accessToken`, `refreshToken`, `nextStep`, `user` |
| *(Add)* `refreshToken` | `POST /v1/auth/refresh` | Call automatically on `401` responses |
| *(Add)* `logout` | `POST /v1/auth/logout` | Revokes active session on sign-out |
| *(Add)* `authSession` | `GET /v1/auth/session` | Optional session check on splash screen |
| `userProfile` | `GET /v1/user/profile` | Includes `followedSchools` array |
| `updateProfile` | `PUT /v1/user/profile/update` | Changing `phone` requires `/user/phone/request-change` + `verify-change` |
| *(Add)* `userSettings` | `GET` / `PUT /v1/user/settings` | Wire `SettingsContent` toggles directly |
| `workspaces` | `GET /v1/workspaces` | Lists managed workspaces |
| `createWorkspace` | `POST /v1/workspaces/create` | Supports `multipart/form-data` (`schoolLogo`) or JSON (`schoolLogoUrl`) |
| `checkSubdomain` | `GET /v1/workspaces/check-subdomain` | Returns `available` & `suggestedAlternatives` |
| `institutions` | `GET /v1/institutions` | Paginated list with `isFollowing` |
| `searchInstitutions` | `GET /v1/institutions/search` | Supports `?q=&city=&pincode=` |
| `followInstitution` | `POST /v1/institutions/follow` | Supports `{ institutionId, follow }` or `{ institutionIds: [...] }` |
| `classDivisions` | `GET` / `POST /v1/institutions/classes` | Validates class & division against institution config |
| `feedPosts` | `GET /v1/feed/posts` | Supports `category`, `q`, `institutionId`, `bookmarkedOnly`, `page`, `limit`, `cursor` |
| `feedCategories` | `GET /v1/feed/categories` | Returns category filter chips |
| `sponsoredAds` | `GET /v1/feed/sponsored` | Returns `AdSlideModel` list (`int id`) |
| `likePost` | `POST /v1/feed/posts/like` | Returns updated `likesCount` |
| `bookmarkPost` | `POST /v1/feed/posts/bookmark` | Persists bookmark in PostgreSQL |
| *(Add)* `pinPost` | `POST /v1/feed/posts/pin` | Personal or admin-level pin |
| *(Add)* `reportPost` | `POST /v1/feed/posts/report` | Files moderation report |
| *(Add)* `muteSchool` | `POST /v1/feed/schools/mute` | Mutes/unmutes institution alerts |
| *(Add)* `communityLinks` | `GET /v1/community/links` | Replaces hardcoded `CommunityWidget` links |
| *(Add)* `mediaUpload` | `POST /v1/media/upload` | Uploads files to Supabase Storage |

### Required Frontend Adjustments Before Live Wiring
1. **HTTP Client & Interceptor (`lib/core/network/api_client.dart`):** Add `dio` or `http` to `pubspec.yaml`, attach `Authorization: Bearer <accessToken>`, and handle `401` token refresh via `POST /v1/auth/refresh`.
2. **Preserve Institution UUIDs (`InstitutionBottomBar` -> `ClassDivisionProvider`):** Pass full `InstitutionModel` objects instead of school name strings so backend UUIDs are retained when calling `GET`/`POST /v1/institutions/classes`.
3. **Sync Auth User to Profile & Subscriptions:** Hydrate `ProfileProvider` and `ClassDivisionProvider` from `GET /v1/user/profile` after `verifyOtp` instead of hardcoded `ProfileModel.defaultProfile` and static `_FollowingSchoolCard` entries.
4. **Model Updates:** Support `attachmentUrl` in `PostModel`, network `crestUrl` + hex `badgeColor` parsing in `InstitutionModel`, and trigger `PUT /v1/user/settings` when `SettingsContent` toggles change.
5. **Countdown Fix:** Ensure `AuthProvider._startRedirectCountdown()` reaches `0` (matching `WorkspaceProvider`) so `SignupSuccessStep` auto-redirects properly.
