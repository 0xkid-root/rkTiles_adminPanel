# Dealer Order API (Implemented)

## Overview

This document describes the **actual implemented** Dealer Order Management APIs in `D:\rk_tiles_backend`.

Implemented workflow:

1. Approved dealer logs in.
2. Dealer browses products and uses the existing cart APIs (`/api/v1/dealer/cart`).
3. Cart operations do **not** deduct central inventory.
4. Dealer submits the cart as a final order: `POST /api/v1/dealer/orders`.
5. Backend validates cart/products, checks latest MongoDB stock for every item, and rejects the whole order if any item is insufficient.
6. On success, backend atomically (MongoDB transaction): deducts stock, creates Order, creates InventoryHistory decrease records, clears cart.
7. Dealer can list/view own orders. Admin can list/view/update status/cancel orders.
8. Cancellation restores stock and creates InventoryHistory increase records in one transaction.

No payment gateway. No admin approval before confirmation. No separate checkout system.

## Authentication / Authorization

- Dealer endpoints: `authenticate` + `authorizeRoles('dealer')` + `requireApprovedDealer`.
  - Pending dealer: `403` with pending approval message.
  - Rejected dealer: `403` with rejection remarks.
  - Suspended dealer: `403`.
  - Inactive/suspended user (auth middleware): `403`.
  - Missing/invalid token: `401`.
- Admin endpoints: `authenticate` + `authorizeRoles('admin')`.
  - Non-admin: `403`.
- A dealer can only access their own orders; accessing another dealer's order returns `403`.

Auth header:

```http
Authorization: Bearer <JWT>
Content-Type: application/json
```

## Common response envelope

Success (from `src/utils/ApiResponse.js`):

```json
{
  "success": true,
  "message": "...",
  "data": {}
}
```

Paginated success:

```json
{
  "success": true,
  "message": "...",
  "data": [],
  "pagination": { "page": 1, "limit": 10, "total": 0, "totalPages": 1 }
}
```

Error (from `src/middleware/errorHandler.middleware.js`):

```json
{
  "success": false,
  "message": "...",
  "errors": [ { "field": "body.field", "message": "..." } ],
  "data": {}
}
```

`errors` and `data` appear only when applicable. `stack` appears only in development.

## Order model (actual)

Source: `src/models/Order.js`

| Field | Type | Notes |
|---|---|---|
| `_id` | ObjectId | Mongo id |
| `orderNumber` | String | Required, unique, indexed. Format: `RK-ORD-YYYYMMDD-<6-digit-ms>-<6-hex>` |
| `dealer` | ObjectId ref `User` | Required, indexed |
| `items[]` | Array | Embedded order item snapshots |
| `items[].product` | ObjectId ref `Product` | Product reference |
| `items[].productName` | String | Snapshot |
| `items[].sku` | String | Snapshot, default `""` |
| `items[].quantity` | Integer >= 1 | Required |
| `items[].unitPrice` | Number >= 0 | Snapshot from `Product.price` (missing price treated as 0) |
| `items[].lineTotal` | Number >= 0 | `round(unitPrice * quantity)` to 2 decimals |
| `totalQuantity` | Integer >= 1 | Sum of item quantities |
| `totalAmount` | Number >= 0 | Sum of line totals (2 decimals) |
| `status` | String enum | `CONFIRMED`, `PROCESSING`, `DISPATCHED`, `COMPLETED`, `CANCELLED` |
| `orderDate` | Date | Default now |
| `cancellationReason` | String | Optional |
| `cancelledBy` | ObjectId ref `User` | Optional |
| `cancelledByRole` | `admin`/`dealer` | Optional |
| `cancelledAt` | Date | Optional |
| `inventoryRestoredAt` | Date | Optional |
| `createdAt` / `updatedAt` | Date | Timestamps |

Indexes: `orderNumber` unique, `dealer`, `status`, `{ dealer: 1, createdAt: -1 }`, `{ createdAt: -1 }`.

## Status rules (actual)

Allowed forward transitions (`PATCH /admin/orders/:orderId/status`):
- `CONFIRMED` -> `PROCESSING` | `DISPATCHED` | `COMPLETED`
- `PROCESSING` -> `DISPATCHED` | `COMPLETED`
- `DISPATCHED` -> `COMPLETED`
- `COMPLETED` -> none
- `CANCELLED` -> none

Cancellation transitions (cancel endpoints only):
- Admin may cancel: `CONFIRMED`, `PROCESSING` (conservative rule; DISPATCHED/COMPLETED not cancellable by API).
- Dealer may cancel: `CONFIRMED` only.
- `CANCELLED` cannot be cancelled again.
- Status endpoint rejects `CANCELLED` with message directing to cancel endpoint (ensures inventory restoration).

No inventory change on status updates. Cancellation restores inventory once.

## Inventory / cart behavior

- Add/update/remove/clear cart: **no stock deduction** (existing cart service unchanged).
- Order submit:
  - validates non-empty cart, positive integer quantities, product exists/active/visible, category active/visible.
  - reads current product stock from MongoDB inside transaction.
  - insufficient stock => `409`, no order, no stock change, no history, cart preserved.
  - success => atomic transaction: conditional stock deduction (`stockQuantity >= requested`), order create, InventoryHistory `decrease` per item, cart cleared.
- Inventory history for order deduction:
  - `adjustmentType`: `decrease`
  - `previousQuantity`: stock before deduction
  - `adjustmentQuantity`: ordered quantity
  - `newQuantity`: stock after deduction
  - `reason`: `Dealer order <orderNumber> confirmed`
  - `adjustedBy`: dealer user id (User ref; auditable)
- Cancellation history:
  - `adjustmentType`: `increase`
  - reason: `Dealer order <orderNumber> cancelled: <reason>` (reason suffix only when provided)
  - `adjustedBy`: cancelling admin/dealer user id

Central stock only (`Product.stockQuantity`). No separate dealer/Admin stock.

---

# Dealer Endpoints

## 1. Create Order (submit cart)

- **Purpose:** Convert authenticated dealer's current cart into a CONFIRMED order.
- **Method:** `POST`
- **URL:** `/api/v1/dealer/orders`
- **Auth:** Dealer JWT + approved + active.
- **Headers:** `Authorization: Bearer <dealerToken>`
- **Body:** none
- **Success:** `201`

```json
{
  "success": true,
  "message": "Order placed successfully",
  "data": {
    "_id": "665f1a...",
    "orderNumber": "RK-ORD-20260324-123456-A1B2C3",
    "dealer": { "_id": "...", "dealerId": "RKD-...", "businessName": "...", "ownerName": "...", "email": "...", "mobile": "..." },
    "items": [
      {
        "_id": "...",
        "product": { "_id": "...", "name": "Royal White Marble", "SKU": "RWM-001", "slug": "royal-white-marble", "images": [], "price": 150, "stockQuantity": 17, "category": "..." },
        "productName": "Royal White Marble",
        "sku": "RWM-001",
        "quantity": 3,
        "unitPrice": 150,
        "lineTotal": 450
      }
    ],
    "totalQuantity": 3,
    "totalAmount": 450,
    "status": "CONFIRMED",
    "orderDate": "2026-03-24T10:00:00.000Z",
    "createdAt": "...",
    "updatedAt": "..."
  }
}
```

**Errors:**
- `400` empty cart / unavailable product / invalid cart quantity.
```json
{ "success": false, "message": "Cart is empty. Add products before placing an order." }
```
- `409` insufficient stock (structured data):
```json
{
  "success": false,
  "message": "Insufficient stock for one or more products",
  "data": {
    "items": [
      {
        "productId": "665f...",
        "productName": "Royal White Marble",
        "requestedQuantity": 120,
        "availableQuantity": 100
      }
    ]
  }
}
```
- `409` duplicate submission lock:
```json
{ "success": false, "message": "An order submission is already in progress for this dealer. Please try again." }
```
- `401` missing/invalid token.
- `403` pending/rejected/suspended/not dealer.

## 2. List Dealer Orders

- **Purpose:** List logged-in dealer's own orders.
- **Method:** `GET`
- **URL:** `/api/v1/dealer/orders`
- **Auth:** Dealer JWT + approved + active.
- **Query params:** `page` (default 1), `limit` (default 10, max 100), `status` (enum), `sort` (`oldest`, `amount_desc`, `amount_asc`; default newest).
- **Success:** `200`

```json
{
  "success": true,
  "message": "Orders fetched successfully",
  "data": [ { "_id": "...", "orderNumber": "RK-ORD-...", "status": "CONFIRMED", "totalQuantity": 3, "totalAmount": 450, "items": [/* snapshots */], "orderDate": "..." } ],
  "pagination": { "page": 1, "limit": 10, "total": 1, "totalPages": 1 }
}
```

**Errors:** `400` invalid status query; `401`/`403` auth.

## 3. Get Dealer Order Detail

- **Purpose:** Get one own order.
- **Method:** `GET`
- **URL:** `/api/v1/dealer/orders/:orderId`
- **Auth:** Dealer JWT + approved + active.
- **Params:** `orderId` valid Mongo ObjectId.
- **Success:** `200`

```json
{ "success": true, "message": "Order fetched successfully", "data": { "_id": "...", "orderNumber": "RK-ORD-...", "dealer": { /* dealer fields */ }, "items": [/* populated product snapshots */], "status": "CONFIRMED", "totalQuantity": 3, "totalAmount": 450 } }
```

**Errors:**
- `403` another dealer's order: `{ "success": false, "message": "You do not have access to this order" }`
- `404` not found.
- `400` invalid ObjectId (CastError mapped to 404 by existing handler).

## 4. Cancel Dealer Order

- **Purpose:** Dealer cancels own order (only when CONFIRMED).
- **Method:** `PATCH`
- **URL:** `/api/v1/dealer/orders/:orderId/cancel`
- **Auth:** Dealer JWT + approved + active.
- **Body (optional):**
```json
{ "reason": "Changed my mind" }
```
`reason` optional; if present must be trimmed min length 2.
- **Success:** `200`

```json
{ "success": true, "message": "Order cancelled successfully", "data": { "_id": "...", "status": "CANCELLED", "cancellationReason": "Changed my mind", "cancelledByRole": "dealer", "cancelledAt": "...", "inventoryRestoredAt": "..." } }
```

**Errors:**
- `400` already cancelled / not CONFIRMED / invalid transition.
- `403` not own order.
- `404` not found.

# Admin Endpoints

## 5. List All Orders

- **Purpose:** Admin lists dealer orders with filters.
- **Method:** `GET`
- **URL:** `/api/v1/admin/orders`
- **Auth:** Admin JWT.
- **Query params:** `page`, `limit`, `search` (matches orderNumber or dealer businessName/ownerName/dealerId/email), `status`, `dealerId` (ObjectId or dealerId code), `fromDate` (ISO datetime), `toDate` (ISO datetime), `sort` (`oldest`, `amount_desc`, `amount_asc`, `status`).
- **Success:** `200` paginated list.

## 6. Get Admin Order Detail

- **Method:** `GET`
- **URL:** `/api/v1/admin/orders/:orderId`
- **Auth:** Admin JWT.
- **Success:** `200` order with populated dealer/cancelledBy/items.product.

## 7. Update Order Status

- **Purpose:** Move order forward through fulfillment states.
- **Method:** `PATCH`
- **URL:** `/api/v1/admin/orders/:orderId/status`
- **Auth:** Admin JWT.
- **Body:**
```json
{ "status": "PROCESSING" }
```
Allowed values: `CONFIRMED|PROCESSING|DISPATCHED|COMPLETED|CANCELLED` (but `CANCELLED` is rejected here; use cancel endpoint).
- **Success:** `200`
```json
{ "success": true, "message": "Order status updated successfully", "data": { "_id": "...", "status": "PROCESSING" } }
```
- **Errors:** `400` invalid transition / cancelled status via this endpoint; `404` not found.

## 8. Cancel Order (Admin)

- **Purpose:** Admin cancels order and restores inventory atomically.
- **Method:** `PATCH`
- **URL:** `/api/v1/admin/orders/:orderId/cancel`
- **Auth:** Admin JWT.
- **Body (optional):** `{ "reason": "Dealer requested cancellation" }`
- **Success:** `200` cancelled order payload.
- **Errors:** `400` already cancelled / not cancellable status (DISPATCHED/COMPLETED protected by default rule).

# Postman Testing Sequence

1. **Admin login** - `POST /api/v1/auth/admin/login` -> save `adminToken`.
2. **Dealer login** (approved) - `POST /api/v1/auth/dealer/login` -> save `dealerToken`.
3. **List products** - `GET /api/v1/products` (public) pick active product IDs and note stock.
4. **Add to cart** - `POST /api/v1/dealer/cart/items` `{ "productId": "<id>", "quantity": 2 }`.
5. **Update cart quantity** - `PATCH /api/v1/dealer/cart/items/:productId` `{ "quantity": 3 }`.
6. **Get cart** - `GET /api/v1/dealer/cart` verify totals.
7. **Submit order** - `POST /api/v1/dealer/orders` (no body). Expect 201 and cart cleared.
8. **Dealer list orders** - `GET /api/v1/dealer/orders?page=1&limit=10`.
9. **Dealer order detail** - `GET /api/v1/dealer/orders/:orderId`.
10. **Admin list orders** - `GET /api/v1/admin/orders?status=CONFIRMED&search=RK-ORD`.
11. **Admin order detail** - `GET /api/v1/admin/orders/:orderId`.
12. **Admin update status** - `PATCH /api/v1/admin/orders/:orderId/status` `{ "status": "PROCESSING" }`.
13. **Admin cancel** - `PATCH /api/v1/admin/orders/:orderId/cancel` `{ "reason": "Dealer requested cancellation" }`.
14. **Verify stock restored** - `GET /api/v1/admin/inventory/:productId/history` (admin) and product stock endpoint.

Negative checks:
- Submit empty cart -> 400.
- Submit quantity greater than stock -> 409 with `data.items[].availableQuantity`.
- Reuse same order cancel -> 400 already cancelled.
- Dealer A fetch Dealer B order -> 403.

# Important business rules / limitations

- Central stock is `Product.stockQuantity`; no separate dealer stock.
- Stock is deducted only on successful order creation, never on cart operations.
- Order creation is transactional (MongoDB replica set/sharded cluster required). If transaction unsupported, API returns 500 with clear message.
- Duplicate rapid submissions are blocked by per-dealer `OrderSubmissionLock` (unique index + TTL safety cleanup).
- Order prices are backend snapshots from `Product.price` at order time; missing price stored as `0`.
- Dealer self-cancel is intentionally limited to `CONFIRMED` orders. Admin cancel is limited to `CONFIRMED`/`PROCESSING` to avoid restoring stock for potentially dispatched/completed orders.
- Cancellation restores stock once and records inventory history; no silent deletes.
- Existing cart and inventory APIs/contracts preserved.
