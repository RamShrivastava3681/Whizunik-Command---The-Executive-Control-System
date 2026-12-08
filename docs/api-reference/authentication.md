# API Reference — Authentication

Base path: `/api/auth`. All endpoints are public (no JWT) except `GET /auth/me`
and `PUT /auth/profile`.

## POST /auth/signup

**Purpose:** Register a new user account. No session cookie is issued; the
client must call `POST /auth/login` afterward.

**Auth:** None (public)

**Rate limits:** `signupLimiter` (10 per IP per 60 min), `authSlowDown`

**Request body:**
| Field | Type | Required | Validation |
|---|---|---|---|
| email | string | Yes | Valid email format, max 254 chars, normalized to lowercase |
| password | string | Yes | 6–128 chars |
| companyName | string | No | Max 200 chars |
| contactName | string | No | Max 200 chars |

**Example request:**
```http
POST /api/auth/signup
Content-Type: application/json

{
  "email": "buyer@example.com",
  "password": "Str0ng!Pass",
  "companyName": "Buyer Co",
  "contactName": "Buyer User"
}
```

**Success response (201):**
```json
{
  "user": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "email": "buyer@example.com",
    "companyName": "Buyer Co",
    "contactName": "Buyer User",
    "roles": ["client"]
  }
}
```

**Errors:**
- `400` — validation error message
- `409` — `{ error: "Email already registered" }`
- `500` — `{ error: "Signup failed" }`

**Database entities:** `User` (pk `USER#<id>`), `UserEmail` pointer
(pk `USEREMAIL#<email>`)

**Related endpoints:** `POST /auth/login`

---

## POST /auth/login

**Purpose:** Validate credentials, issue a JWT, set the `auth_token` httpOnly
cookie, and record login presence.

**Auth:** None (public)

**Rate limits:** `loginLimiter` (30 failed per IP per 15 min),
`accountLoginLimiter` (10 failed per account+IP per 15 min),
`authSlowDown`

**Request body:**
| Field | Type | Required |
|---|---|---|
| email | string | Yes |
| password | string | Yes |

**Example request:**
```http
POST /api/auth/login
Content-Type: application/json

{
  "email": "buyer@example.com",
  "password": "Str0ng!Pass"
}
```

**Success response (200):**
```json
{
  "user": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "email": "buyer@example.com",
    "companyName": "Buyer Co",
    "contactName": "Buyer User",
    "roles": ["client"]
  }
}
```
The `auth_token` cookie is set on the response (httpOnly, SameSite=Strict,
Secure in production, max-age = JWT expiry).

**Errors:**
- `400` — `"Email and password required"` or input too large
- `401` — `{ error: "Invalid credentials" }` (opaque; same message for
  unknown user or wrong password)
- `500` — `{ error: "Login failed" }`

**Database entities:** `User`, `UserEmail` pointer

**Related endpoints:** `POST /auth/signup`, `GET /auth/me`, `POST /auth/logout`

---

## POST /auth/logout

**Purpose:** Clear the `auth_token` session cookie. Unauthenticated calls are
accepted.

**Auth:** None (public)

**Request body:** None

**Success response (200):**
```json
{ "success": true }
```

**Errors:** None documented (always returns 200)

**Related endpoints:** `POST /auth/login`

---

## GET /auth/me

**Purpose:** Return the authenticated user's profile (without `passwordHash`).
Presence fields (`lastSeenAt`, `lastSeenIp`, `lastSeenGeo`) are included for
the user themself.

**Auth:** JWT required (cookie or `Authorization: Bearer`)

**Request:** None

**Success response (200):** Full `User` record minus `passwordHash`.

**Errors:**
- `401` — `{ error: "No token provided" }` or
  `{ error: "Invalid or expired token" }` or
  `{ error: "Account no longer exists" }`
- `404` — `{ error: "User not found" }`
- `500` — `{ error: err.message }`

**Database entities:** `User`

**Related endpoints:** `PUT /auth/profile`, `GET /users/:id`

---

## PUT /auth/profile

**Purpose:** Update the authenticated user's own profile.

**Auth:** JWT required

**Request body:**
| Field | Type | Required | Validation |
|---|---|---|---|
| companyName | string | No | Max 500 chars |
| contactName | string | No | Max 500 chars |
| email | string | No | Valid email format, max 254 chars |
| photoUrl | string | No | Max 500 chars |
| address | string | No | Max 500 chars |
| phone | string | No | Max 500 chars |
| photo_url | string | No | Snake_case alias for photoUrl |

Email change logs a security event (`auth.email_changed`) but does not revoke
previously issued JWTs (stateless).

**Example request:**
```http
PUT /api/auth/profile
Content-Type: application/json

{
  "companyName": "Buyer Co Ltd",
  "contactName": "Jane Doe",
  "phone": "+91-9876543210"
}
```

**Success response (200):** Updated user record without `passwordHash`.

**Errors:**
- `400` — validation error
- `401` — not authenticated
- `500` — `{ error: "Failed to update profile" }`

**Database entities:** `User`, `UserEmail` pointer (on email change)

**Related endpoints:** `GET /auth/me`
