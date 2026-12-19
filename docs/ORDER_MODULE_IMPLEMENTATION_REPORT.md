# Order Module Implementation Report

## What existed before implementation

- Express + MongoDB + Mongoose backend with JWT auth, admin/dealer roles, dealer approval middleware.
- Dealer cart (`Cart` model, `/api/v1/dealer/cart` CRUD) with no stock deduction.
- Admin cart activity (`/api/v1/admin/dealer-cart-activity`).
- Product model with `stockQuantity`, `lowStockThreshold`, `price`.
- Inventory module (`/api/v1/admin/inventory`) with transaction-backed adjust/set and `InventoryHistory` (`initial|increase|decrease|set`).
- `withInventoryTransaction()` helper using Mongoose session + `session.withTransaction()`.
- Order-related models/routes did not exist.

## What was implemented

- Dealer order submission from existing cart with transactional stock deduction, order creation, inventory history, and cart clearing.
- Dealer order listing/detail/cancel (own orders only; cancel limited to CONFIRMED).
- Admin order listing/detail/status update/cancel.
- Structured insufficient-stock error with product-level requested/available quantities.
- Duplicate submission protection (per-dealer lock + unique index).
- Safe stock deduction using conditional atomic `$inc` updates inside transaction.
- Cancellation with one-time stock restoration and increase history in transaction.
- API and implementation report documentation.

## Files created

- `src/models/Order.js`
- `src/models/OrderSubmissionLock.js`
- `src/modules/orders/order.constants.js`
- `src/modules/orders/order.utils.js`
- `src/modules/orders/order.validation.js`
- `src/modules/orders/order.service.js`
- `src/modules/orders/order.controller.js`
- `src/modules/orders/dealerOrder.routes.js`
- `src/modules/orders/adminOrder.routes.js`
- `tests/order-management.test.js`
- `docs/DEALER_ORDER_API.md`
- `docs/ORDER_MODULE_IMPLEMENTATION_REPORT.md`

## Files modified

- `src/routes/index.js` - mounted `/dealer/orders` and `/admin/orders`.
- `src/middleware/errorHandler.middleware.js` - preserve `error.data` in JSON error responses (needed for insufficient-stock item details; backward compatible).

## New database models and indexes

### Order (`orders`)
- `orderNumber`: String, required, unique, indexed.
- `dealer`: ObjectId ref User, required, indexed.
- `items[]`: product ref + productName + sku + quantity + unitPrice + lineTotal snapshots.
- `totalQuantity`, `totalAmount`, `status` enum, `orderDate`.
- cancellation fields: `cancellationReason`, `cancelledBy`, `cancelledByRole`, `cancelledAt`, `inventoryRestoredAt`.
- timestamps.
- Indexes: `orderNumber unique`, `dealer`, `status`, `{dealer, createdAt}`, `{createdAt}`.

### OrderSubmissionLock (`ordersubmissionlocks`)
- `dealer`: ObjectId ref User, required, unique.
- `createdAt`: Date default now, TTL `expires: 120` seconds (safety cleanup only; normal path deletes lock).

## Implemented routes

Dealer (auth + dealer role + approved):
- `POST /api/v1/dealer/orders` - submit cart as order.
- `GET /api/v1/dealer/orders` - list own orders (pagination/status/sort).
- `GET /api/v1/dealer/orders/:orderId` - own order detail.
- `PATCH /api/v1/dealer/orders/:orderId/cancel` - cancel own CONFIRMED order.

Admin (auth + admin role):
- `GET /api/v1/admin/orders` - list orders (pagination/search/status/dealerId/date/sort).
- `GET /api/v1/admin/orders/:orderId` - detail.
- `PATCH /api/v1/admin/orders/:orderId/status` - forward status update.
- `PATCH /api/v1/admin/orders/:orderId/cancel` - cancel order and restore stock.

## Transaction behaviour

Uses existing `withInventoryTransaction()` (session + `withTransaction`, snapshot read concern, majority write concern). MongoDB replica set/sharded cluster required.

Order creation transaction:
1. Acquire per-dealer submission lock (unique doc) before transaction; also read lock in transaction.
2. Read cart + populated products inside session.
3. Validate cart/items/products/category/quantities/prices.
4. For each item: conditional atomic deduction `findOneAndUpdate({_id, isActive, isVisible, stockQuantity: {$gte: qty}}, {$inc: {stockQuantity: -qty}})`; insufficient/race => conflict with item details.
5. Create Order (retry on orderNumber duplicate).
6. Create InventoryHistory decrease docs (`reason: Dealer order <orderNumber> confirmed`, `adjustedBy` dealer).
7. Clear cart items and save.
8. Commit. Any failure rolls back all writes. Lock deleted in finally.

Cancellation transaction:
1. Load order in session; validate ownership (dealer path), not cancelled, cancellable status.
2. For each item: atomic `$inc` stock restore, create InventoryHistory increase record.
3. Mark order CANCELLED with actor/timestamp/reason/restoration timestamp.
4. Commit.

## Inventory integration

- Central stock remains `Product.stockQuantity`.
- Cart APIs unchanged and still do not deduct stock.
- Order deduction uses existing `InventoryHistory` model and existing `decrease`/`increase` types.
- `adjustedBy` stores the acting User id (dealer for dealer order confirmation/cancel-by-dealer, admin for admin cancel). This is schema-compatible (User ref) and auditable.
- Admin inventory summary/dashboard endpoints unchanged.

## Security rules

- Dealer ownership enforced for dealer order detail/cancel.
- Admin-only order management routes.
- ObjectId validation via Zod where applicable.
- Positive integer quantities enforced by cart/order validation and schema.
- Prices/stock/product details trusted from DB, not client.
- Duplicate submission mitigated by lock + unique index.
- Concurrent oversell prevented by conditional atomic stock updates in transaction.
- No secrets/credentials in code/docs.

## Tests executed and actual results

Commands run (all in `D:\rk_tiles_backend`):

1. `node --check` for all new/modified order-related modules - **PASS**.
2. `node --test tests/order-management.test.js` - **PASS** (14/14).
3. `npm test` (full suite: `node --test tests/**/*.test.js`) - **PASS** (101 tests, 0 fail).

Order test coverage includes: successful single/multi-product order, empty cart, insufficient stock, partial insufficient among many, cart/stock/history unchanged on failure, dealer own-order access control, admin list/detail, valid/invalid status transitions, cancel restoration once + duplicate cancel rejection, dealer cancel rules, concurrent orders no oversell, duplicate rapid submission protection, transaction rollback on history failure, existing cart endpoints unaffected.

No production database was used. Tests use `mongodb-memory-server` replica set.

## Remaining issues / business-rule notes

- Dealer self-cancel is limited to `CONFIRMED`; admin cancel limited to `CONFIRMED`/`PROCESSING`. DISPATCHED/COMPLETED cancellation is intentionally blocked to avoid restoring stock after possible physical dispatch. If business wants it, add an explicit policy/permission flow.
- `OrderSubmissionLock` TTL (120s) is only crash-safety cleanup; normal path deletes lock. On a replica set this is safe.
- Product `price` may be missing in legacy data; implementation snapshots missing price as `0` (existing schema allows missing price). Consider making price required for orderable products if business requires.
- No order-number sequence collection; uniqueness is enforced by unique index + retry.
- No email/notification on order placement/cancellation.

## Deployment / migration requirements

- MongoDB must remain replica set or sharded cluster (transactions already required by inventory module).
- No manual migration required; Mongoose will create indexes on startup when autoIndex is enabled. For production with autoIndex disabled, create indexes for `orders.orderNumber` (unique), `orders.dealer`, `orders.status`, `orders.dealer+createdAt`, `orders.createdAt`, and `ordersubmissionlocks.dealer` (unique, TTL on createdAt).
- Deploy backend code only; no frontend/mobile changes.
