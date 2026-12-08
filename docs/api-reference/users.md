# API Reference — Users & Admin Management

Base path: `/api/admin/users` and `/api/users/:id`. All endpoints require JWT.
Role-based restrictions are enforced per endpoint.

## GET /admin/users

**Purpose:** List all users in the shared portfolio.

**Auth:** JWT + `factor_admin` (`requireAdmin`)

**Query parameters:** None

**Success response (200):** Array of user records without `passwordHash`.
Super admins also see `lastSeenAt`, `lastSeenIp`, `lastSeenGeo`; other admins
have presence fields stripped.

**Errors:**
- `401` — not authenticated
- `403` — missing `factor_admin` role
- `500` — `{ error: err.message }`

**Database entities:** `User`

---

## POST /admin/users/create

**Purpose:** Create a new user (super admin only). The `super_admin` role can
never be assigned through this endpoint.

**Auth:** JWT + `super_admin` (`requireSuperAdmin`) + `auditAdminAction`

**Request body:**
| Field | Type | Required | Validation |
|---|---|---|---|
| email | string | Yes | Valid email format |
| password | string | Yes | 6–128 chars |
| contactName | string | No | |
| role | string | No | One of known roles except `super_admin`; defaults to `client` |
| managerId | string | No | Must be a user with `reporting_manager` role |

**Example request:**
```http
POST /api/admin/users/create
Content-Type: application/json

{
  "email": "sales@example.com",
  "password": "Str0ng!Pass",
  "contactName": "Sales Rep",
  "role": "sales_rep",
  "managerId": "manager-user-id"
}
```

**Success response (201):** Created user record without `passwordHash`.

**Errors:**
- `400` — validation error, unknown role, invalid manager
- `409` — `{ error: "Email already registered" }`
- `404` — `{ error: "Reporting manager not found" }`
- `500` — `{ error: "Failed to create user" }`

**Database entities:** `User`, `UserEmail` pointer

---

## PUT /admin/users/role

**Purpose:** Add or remove a role on a user (super admin only). `super_admin`
can only be granted to the designated super admin account and cannot be revoked
from it.

**Auth:** JWT + `super_admin` + `auditAdminAction`

**Request body:**
| Field | Type | Required | Validation |
|---|---|---|---|
| userId | string | Yes | Existing user id |
| role | string | Yes | One of known roles |
| add | boolean | No | `true` to add, `false`/omitted to remove |

**Errors:**
- `400` — unknown role, super_admin restrictions
- `404` — `{ error: "User not found" }`
- `500` — `{ error: "Failed to update user role" }`

**Database entities:** `User`

---

## DELETE /admin/users/:userId

**Purpose:** Delete a user (super admin only). Cannot delete yourself or the
designated super admin account.

**Auth:** JWT + `super_admin` + `auditAdminAction`

**Path parameters:**
| Parameter | Type | Description |
|---|---|---|
| userId | string | User id to delete |

**Success response (200):**
```json
{ "success": true, "id": "<userId>" }
```

**Errors:**
- `400` — cannot delete self or designated super admin
- `404` — `{ error: "User not found" }`
- `500` — `{ error: "Failed to delete user" }`

**Database entities:** `User`, `UserEmail` pointer

---

## GET /admin/users/managers

**Purpose:** List all users with the `reporting_manager` role.

**Auth:** JWT + `factor_admin`

**Success response (200):** Array of manager user records (presence fields
stripped).

---

## PUT /admin/users/:userId/assign-manager

**Purpose:** Assign or clear a reporting manager for a user (super admin only).

**Auth:** JWT + `super_admin` + `auditAdminAction`

**Path parameters:**
| Parameter | Type | Description |
|---|---|---|
| userId | string | Target user id |

**Request body:**
| Field | Type | Required |
|---|---|---|
| managerId | string | No | Manager user id (must have `reporting_manager` role); null clears |

**Success response (200):** Update result.

**Errors:**
- `400` — manager is not a reporting manager
- `404` — user or manager not found
- `500` — `{ error: err.message }`

---

## GET /admin/users/:managerId/reports

**Purpose:** List users reporting to a manager. Admins or the manager themself
may call this.

**Auth:** JWT + (`factor_admin` OR `userId === managerId`)

**Path parameters:**
| Parameter | Type | Description |
|---|---|---|
| managerId | string | Manager user id |

**Success response (200):** Array of report user records (presence stripped).

**Errors:**
- `403` — access denied
- `500` — `{ error: err.message }`

---

## GET /users/:id

**Purpose:** Public profile of a single user. Accessible by the user themself,
any admin, or the user's reporting manager. Presence fields are hidden from
non-self, non-super-admin callers.

**Auth:** JWT required

**Path parameters:**
| Parameter | Type | Description |
|---|---|---|
| id | string | Target user id |

**Success response (200):** User record without `passwordHash`.

**Errors:**
- `403` — `{ error: "Access denied" }`
- `404` — `{ error: "User not found" }`
- `500` — `{ error: err.message }`

**Database entities:** `User`

**Related endpoints:** `GET /auth/me`, `PUT /auth/profile`
