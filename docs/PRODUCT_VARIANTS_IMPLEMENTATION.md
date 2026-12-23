# Product Variants Implementation (Backend)

**Project:** `rk_tiles_backend`  
**Document path:** `docs/PRODUCT_VARIANTS_IMPLEMENTATION.md`  
**Purpose:** Single backend reference for Admin Panel, Website, and Android integration of Product Variants.  
**Scope:** Documents the implemented backend behavior as inspected from source code (no API behavior changes in this documentation task).

---

## 1. Relevant backend files (inspected)

- `src/models/Product.js` — product + variant schema, JSON sanitization
- `src/modules/products/product.validation.js` — create/update/status/visibility/featured validation
- `src/modules/products/product.service.js` — create/update/list/detail/variant sync, ImageKit cleanup
- `src/modules/products/product.controller.js` — product handlers
- `src/modules/products/product.routes.js` — product routes
- `src/models/Cart.js` — dealer cart schema (variant-aware cart items)
- `src/modules/dealerCart/dealerCart.validation.js` — cart validation
- `src/modules/dealerCart/dealerCart.service.js` — cart add/update/remove/summary logic
- `src/modules/dealerCart/dealerCart.controller.js` — cart handlers
- `src/modules/dealerCart/dealerCart.routes.js` — cart routes
- `src/models/Order.js` — order + order item schema (variant snapshot fields)
- `src/modules/orders/order.service.js` — order placement/cancel/stock deduction & restore
- `src/modules/orders/order.controller.js` — order handlers
- `src/modules/orders/order.validation.js` — order validation
- `src/modules/orders/order.constants.js` — order statuses/cancellable statuses
- `src/modules/orders/dealerOrder.routes.js` — dealer order routes
- `src/modules/orders/adminOrder.routes.js` — admin order routes
- `src/modules/inventory/inventory.validation.js` — inventory validation (`variantId` support)
- `src/modules/inventory/inventory.service.js` — adjust/set/list/summary/history (variant-aware)
- `src/modules/inventory/inventory.controller.js` — inventory handlers
- `src/modules/inventory/inventory.routes.js` — inventory routes
- `src/models/InventoryHistory.js` — stock history schema (variant-aware)
- `src/modules/image-upload/imageUpload.routes.js` — admin image upload route
- `src/modules/image-upload/imageUpload.controller.js` — upload handler
- `src/modules/image-upload/imageUpload.validation.js` — upload validation
- `src/modules/image-upload/imageUpload.constants.js` — upload type/folder/limits
- `src/modules/image-upload/imageUpload.service.js` — ImageKit upload/delete/transform (reused)
- `src/routes/index.js` — route mounting
- `src/app.js`, `src/config/env.js` — API prefix (`/api/v1` default)
- `tests/product-variants.test.js` — automated variant tests (actual execution)
- `tests/order-management.test.js` — existing order regression coverage (actual execution)

---

## 2. Product structure

### A. Parent product vs child variants

- A **Product** is the parent record.
- A product may have **zero or more variants** (`variants` array).
- **Variants are optional**. `variants` defaults to `undefined` (no forced empty variant record for normal products).
- Variants are stored as embedded subdocuments in the Product (`_id` auto-created by Mongoose).

### B. Shared product fields (parent)

Defined in `src/models/Product.js` (existing + added spec fields):

| Field | Type | Notes |
|---|---|---|
| `name` | String, required | Trimmed, indexed |
| `slug` | String, required, unique | Lowercase, generated from name |
| `SKU` | String, required, unique | Uppercase/trimmed |
| `category` | ObjectId (`Category`), required | Indexed |
| `description` | String | Optional |
| `images` | `[String]` | URL array, default `[]` |
| `imageFileId` | String | Internal ImageKit fileId (`select:false`, not returned in API JSON) |
| `manufacturer` | String | Optional |
| `size` | String | Optional (tile size) |
| `series` | String | Optional |
| `weight` | Number, min 0 | Optional (added; validated) |
| `thickness` | Number, min 0 | Optional (added; validated) |
| `coverageArea` | String | Optional |
| `piecesPerBox` | Integer, min 0 | Optional |
| `finish` | String | Optional |
| `surface` | String | Optional (surface/material) |
| `color` | String | Optional |
| `price` | Number, min 0 | Optional; used for normal products and as fallback when variant price not set |
| `stockQuantity` | Integer, min 0, default 0 | **Normal product stock**. For variant products, parent stock is kept at `0` and variant stocks are used |
| `lowStockThreshold` | Integer, min 0, default 10 | Used for low-stock checks (also used as threshold for variant stock evaluation) |
| `variants` | `[Variant]` | Optional; absent/undefined for normal products |
| `isFeatured` | Boolean, default false |  |
| `isVisible` | Boolean, default true |  |
| `isActive` | Boolean, default true |  |
| `createdBy` / `updatedBy` | ObjectId (`User`) | Audit refs |
| `createdAt` / `updatedAt` | Date | Timestamps |

### C. Variant fields (child)

Defined in `src/models/Product.js` (`variantSchema`):

| Field | Type | Notes |
|---|---|---|
| `_id` | ObjectId | Auto-created; used as `variantId` in cart/order/inventory APIs |
| `sku` | String, required | Uppercase/trimmed (variant SKU / Product ID) |
| `design` | String, required | Colour / Design name |
| `price` | Number, min 0 | Optional variant-specific price; if omitted, order/cart pricing falls back to parent `price` |
| `stockQuantity` | Integer, min 0, default 0 | Variant stock (source of truth for variant products) |
| `imageUrl` | String | Optional variant image URL |
| `imageFileId` | String | Optional ImageKit fileId (`select:false`, stripped from API JSON) |
| `isActive` | Boolean, default true | Inactive variant cannot be selected/ordered |

### D. Normal vs variant product behavior

- **Normal product (no variants):**
  - Existing create/update/list/detail/cart/order behavior remains the same.
  - Parent `stockQuantity` is used.
  - No `variantId` is used in cart/order.
- **Variant product (has variants):**
  - Variants hold individual stock (`variants[].stockQuantity`).
  - Parent `stockQuantity` is set/kept at `0` by product create/update logic when variants exist (parent stock is not used for variant orders).
  - Cart/order require variant selection.
  - Stock deduction/restoration happens on the selected variant only.

### E. Backward compatibility (implemented)

- Existing products without `variants` remain valid.
- No forced variant creation.
- Existing product/cart/order endpoints kept.
- Existing order/cart records remain valid (new fields default/null/empty).

---

## 3. Product APIs

**Base mount:** `/api/v1/products` (see `src/routes/index.js`)  
**Default API prefix:** `/api/v1` (`src/config/env.js`)

### A. Routes (exact)

| Method | Route | Auth | Purpose |
|---|---|---|---|
| GET | `/api/v1/products` | Optional auth (`optionalAuth`) | List products (admin sees all; public sees active/visible only) |
| GET | `/api/v1/products/featured` | Public | Featured products |
| GET | `/api/v1/products/slug/:slug` | Optional auth | Product detail by slug |
| GET | `/api/v1/products/category/:categoryId` | Optional auth | Products by category |
| GET | `/api/v1/products/:id` | Optional auth | Product detail by ID |
| POST | `/api/v1/products` | Admin (`authenticate + authorizeRoles(admin)`) | Create product |
| PATCH | `/api/v1/products/:id` | Admin | Update product (including variants add/edit/remove) |
| PATCH | `/api/v1/products/:id/status` | Admin | Update `isActive` |
| PATCH | `/api/v1/products/:id/visibility` | Admin | Update `isVisible` |
| PATCH | `/api/v1/products/:id/featured` | Admin | Update `isFeatured` |
| DELETE | `/api/v1/products/:id` | Admin | Delete (or soft-deactivate if referenced in carts) |

### B. Create product payload (actual validation)

`POST /api/v1/products` body (`createProductSchema`):
- Required: `name` (min 2), `SKU` (min 2), `category` (ObjectId)
- Optional: `description`, `images[]` (URLs), `imageFileId`, `size`, `finish`, `surface`, `color`, `manufacturer`, `series`, `weight` (>=0), `thickness` (>=0), `coverageArea`, `piecesPerBox` (int >=0), `price` (>=0), `stockQuantity` (int >=0, default 0), `lowStockThreshold` (int >=0, default 10), `variants[]`, `isFeatured`, `isVisible`, `isActive`

`variants[]` item (`variantBaseSchema`):
- `_id` (ObjectId, optional; not needed on create)
- `sku` (string, required)
- `design` (string, required)
- `price` (number >= 0, optional)
- `stockQuantity` (int >= 0, optional, default 0 on create)
- `imageUrl` (valid URL or empty string, optional)
- `imageFileId` (string, optional)
- `isActive` (boolean, optional)

### C. Update product payload (actual validation)

`PATCH /api/v1/products/:id` body (`updateProductSchema`): all fields optional (same set as create) **except**:
- `stockQuantity` is **rejected** on normal product update (`"stockQuantity cannot be changed through product update..."`).
- For variant products, existing variant `stockQuantity` changes via product update are also rejected (service returns error directing to inventory adjust/set with `variantId`).

### D. How variants are added / updated / removed

Implemented in `ProductService.updateProduct` when `variants` is present in request body:

- Request `variants` is treated as the desired variant list.
- **Update existing variant:** include its existing `_id` + fields to update.
  - `sku`, `design`, `price`, `imageUrl`, `imageFileId`, `isActive` can be updated.
  - If `stockQuantity` is sent and differs from current variant stock -> **400** (use inventory endpoint).
- **Add new variant:** include variant without `_id`.
  - Initial `stockQuantity` is allowed.
  - Service creates initial inventory history record for newly added variant when stock > 0 and no history exists yet.
- **Remove variant:** omit it from the `variants` array.
  - Removed variant cart items (`items.variantId` match) are pulled from carts.
  - Removed/replaced variant ImageKit assets are cleaned up safely (after successful DB save; shared-reference check).

Additional service validations:
- Duplicate variant SKU within request is rejected (`409`).
- Variant SKU cannot equal parent product SKU.
- Variant SKU conflict with other product top-level SKUs / other products' variant SKUs is rejected (`409`).

### E. Existing variant IDs

- Use the variant subdocument `_id` returned by product APIs as `variantId` for cart, order (stored from cart), and inventory operations.
- On update, `_id` is how the service matches an incoming variant to an existing variant.

---

## 4. Product API JSON examples (working / code-based)

> The examples below are based on actual route/validation/service code. They are **code-verified request/response shapes** (not invented routes/fields). Values like IDs/dates are illustrative placeholders.

### A. Create a normal product (no variants)

**Request** `POST /api/v1/products` (Admin Bearer token)
```json
{
  "name": "Royal Beige Marble Tile",
  "SKU": "RBM-60120",
  "category": "65f1a2b3c4d5e6f7a8b9c0d1",
  "description": "Premium marble finish tile",
  "manufacturer": "RK Tiles",
  "series": "Royal",
  "size": "600x1200",
  "weight": 28.5,
  "thickness": 9,
  "coverageArea": "1.44 sq.m",
  "piecesPerBox": 2,
  "finish": "Glossy",
  "surface": "Polished",
  "color": "Beige",
  "price": 450,
  "stockQuantity": 100,
  "lowStockThreshold": 10,
  "isActive": true,
  "isVisible": true
}
```

**Response (201, shape)**
```json
{
  "success": true,
  "message": "Product created successfully",
  "data": {
    "_id": "<productId>",
    "name": "Royal Beige Marble Tile",
    "SKU": "RBM-60120",
    "slug": "royal-beige-marble-tile",
    "stockQuantity": 100,
    "weight": 28.5,
    "thickness": 9,
    "category": { "_id": "...", "name": "...", "slug": "...", "image": "..." }
  }
}
```

### B. Create a product with multiple variants

**Request** `POST /api/v1/products` (Admin Bearer token)
```json
{
  "name": "6272 - Digital Wall Tiles",
  "SKU": "6272",
  "category": "65f1a2b3c4d5e6f7a8b9c0d1",
  "manufacturer": "RK Tiles",
  "series": "Digital",
  "size": "300x600",
  "weight": 12,
  "thickness": 8,
  "coverageArea": "1.44 sq.m",
  "piecesPerBox": 8,
  "finish": "Glossy",
  "surface": "Ceramic",
  "color": "Mixed",
  "price": 399,
  "variants": [
    { "sku": "6272-D", "design": "DARK", "price": 399, "stockQuantity": 139 },
    { "sku": "6272-L", "design": "LIGHT", "price": 399, "stockQuantity": 191 },
    { "sku": "6272-HLA", "design": "HL-A", "price": 399, "stockQuantity": 152 },
    { "sku": "6272-F", "design": "FLOOR", "price": 399, "stockQuantity": 88 }
  ]
}
```

**Notes (actual behavior):**
- For variant products, service stores parent `stockQuantity` as `0`.
- Initial inventory history rows are created for variants with initial stock > 0 (variant-aware history records).

### C. Update variants (add / edit / remove in one request)

**Request** `PATCH /api/v1/products/:id` (Admin Bearer token)
```json
{
  "variants": [
    {
      "_id": "66aa11111111111111111111",
      "sku": "6272-D",
      "design": "DARK MATTE",
      "price": 410,
      "stockQuantity": 139
    },
    {
      "_id": "66aa22222222222222222222",
      "sku": "6272-L",
      "design": "LIGHT",
      "price": 399,
      "stockQuantity": 191,
      "imageUrl": "https://ik.imagekit.io/<id>/rk-tiles/products/rk_....webp",
      "imageFileId": "<imagekit_file_id>"
    },
    {
      "sku": "6272-NEW",
      "design": "NEW DESIGN",
      "price": 420,
      "stockQuantity": 25
    }
  ]
}
```

**What this does (actual):**
- Updates existing variants with matching `_id`s (`DARK` renamed/price updated; `LIGHT` image metadata updated).
- Adds `6272-NEW` (no `_id`).
- Removes any existing variant not included in the array (e.g. HL-A / FLOOR) and cleans up removed-variant cart references + ImageKit file (safe cleanup rules).

---

## 5. Dealer cart (variant-aware)

**Base mount:** `/api/v1/dealer/cart`  
**Auth (all cart routes):** `authenticate + authorizeRoles(dealer) + requireApprovedDealer`

### A. Routes (exact)

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/v1/dealer/cart` | Get cart (creates empty cart if missing) |
| DELETE | `/api/v1/dealer/cart` | Clear cart |
| POST | `/api/v1/dealer/cart/items` | Add item |
| PATCH | `/api/v1/dealer/cart/items/:productId` | Update quantity |
| DELETE | `/api/v1/dealer/cart/items/:productId` | Remove item |

### B. Add / update / remove payloads

**Add item** `POST /api/v1/dealer/cart/items`
```json
{
  "productId": "6b2bebb8955045c92336534b",
  "variantId": "6b2bebb8955045c92336534c",
  "quantity": 2
}
```
- `productId`: required ObjectId
- `variantId`: optional in schema, but **required by service for variant products**
- `quantity`: required positive integer

**Update quantity** `PATCH /api/v1/dealer/cart/items/:productId`
```json
{
  "variantId": "6b2bebb8955045c92336534c",
  "quantity": 5
}
```
- `quantity` required.
- `variantId` optional in schema; needed to disambiguate when same product has multiple variant lines in cart.
- Backward-compat fallback in service: if no `variantId` is sent and exactly one cart line exists for that product, that line is updated.

**Remove item** `DELETE /api/v1/dealer/cart/items/:productId?variantId=<variantId>`
- `variantId` may be passed as query (or body; controller reads query first, then body).
- Service removes matching variant line. If no `variantId` is passed, it removes the non-variant line; if only one matching product line exists (backward-compat case), it removes it.

### C. Cart behavior (actual)

- **Normal product:** no `variantId` required; existing behavior preserved.
- **Variant product:** variant selection required (`"Please select a product variant"` if missing).
- Variant must belong to product and be active.
- Variant stock is validated on cart add/update (`Insufficient stock. Available quantity: ...` / out of stock).
- Different variants of the same product are stored as **separate cart line items** (cart item identity is product + variantId).
- Re-adding same product+variant increments quantity (additive).

### D. Cart response structure (actual)

`ApiResponse.success` envelope with `data` from `DealerCartService.calculateCartSummary()`:

```json
{
  "success": true,
  "message": "Cart retrieved successfully",
  "data": {
    "_id": "<cartId>",
    "dealer": "<dealerId>",
    "items": [
      {
        "_id": "<cartItemId>",
        "product": { "_id": "...", "name": "...", "SKU": "...", "price": 399, "variants": ["..."], "category": {"...": "..."} },
        "variantId": "6b2bebb8955045c92336534c",
        "variantSku": "6272-D",
        "variantDesign": "DARK",
        "quantity": 2,
        "unitPrice": 399,
        "availableStock": 139,
        "lineTotal": 798,
        "addedAt": "...",
        "updatedAt": "..."
      }
    ],
    "totalUniqueProducts": 1,
    "totalQuantity": 2,
    "distinctCategoriesCount": 1,
    "updatedAt": "...",
    "createdAt": "..."
  }
}
```

Notes:
- `unitPrice`/`availableStock`/`lineTotal` are computed in cart summary (variant-aware).
- Invalid/deactivated/unavailable variant lines are filtered out from summary.

---

## 6. Orders (variant-aware)

**Mounts:** `/api/v1/dealer/orders` and `/api/v1/admin/orders`

### A. Exact order placement route

- **Method:** `POST`
- **URL:** `/api/v1/dealer/orders`
- **Auth:** `authenticate + authorizeRoles(dealer) + requireApprovedDealer`
- **Body:** none required / not read by controller. Service reads items from the authenticated dealer's cart.

Example:
```json
{}
```

### B. How selected variants are saved in order items

`OrderService.createDealerOrder()` reads cart items, resolves variant from product variants, and stores an order snapshot per item (`orderItemSchema`):
- `product` (parent product ObjectId)
- `variantId` (ObjectId or `null` for normal product)
- `variantSku` (string)
- `variantDesign` (string)
- `productName`
- `sku` (variant SKU for variant items; product SKU for normal items)
- `quantity`
- `unitPrice`
- `lineTotal`

### C. How variant prices are calculated

In `buildOrderSnapshot()`:
- Variant product: `rawPrice = variant.price` if not null/undefined, else fallback to `product.price`
- Normal product: uses `product.price`
- Missing/undefined price becomes `0`
- `unitPrice = roundMoney(rawPrice)`; `lineTotal = roundMoney(unitPrice * quantity)`

### D. How stock is deducted

- Order creation runs in a Mongo transaction (`withInventoryTransaction`) with per-dealer submission lock.
- Stock is deducted atomically with conditional `findOneAndUpdate`.
- **Variant item:** decrements only `variants.$[v].stockQuantity` (arrayFilter on selected variant). Parent product stock is not decremented.
- **Normal item:** decrements product `stockQuantity`.
- Inventory history is created per deducted line (variant-aware fields included).

### E. Cancellation routes (exact)

**Dealer cancellation**
- **Method:** `PATCH`
- **URL:** `/api/v1/dealer/orders/:orderId/cancel`
- **Auth:** dealer + approved
- **Body (optional):**
```json
{ "reason": "Customer requested cancellation" }
```
- Restriction: dealer can cancel only `CONFIRMED` orders.

**Admin cancellation**
- **Method:** `PATCH`
- **URL:** `/api/v1/admin/orders/:orderId/cancel`
- **Auth:** admin
- **Body (optional):** same `reason` shape.
- Restriction: admin can cancel `CONFIRMED` or `PROCESSING` orders (`ORDER_CANCELLABLE_STATUSES`).

### F. How stock is restored after cancellation

`OrderService.cancelOrder()` (transaction):
- Loads order and validates ownership (dealer route passes dealer scope).
- Rejects already cancelled / invalid status.
- For each order item:
  - **Variant item:** increments `variants.$[v].stockQuantity` only (arrayFilter by `item.variantId`), creates `INVENTORY_ADJUSTMENT_TYPES.INCREASE` history with variant fields.
  - **Normal item:** increments product `stockQuantity`, creates normal increase history.
- Marks order cancelled (`status`, `cancellationReason`, `cancelledBy`, `cancelledByRole`, `cancelledAt`, `inventoryRestoredAt`).

---

## 7. Inventory (variant-aware)

**Base mount:** `/api/v1/admin/inventory`  
**Auth:** admin (all routes)

### A. Routes (exact)

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/v1/admin/inventory` | List inventory |
| GET | `/api/v1/admin/inventory/summary` | Inventory summary |
| GET | `/api/v1/admin/inventory/low-stock` | Low-stock products |
| GET | `/api/v1/admin/inventory/out-of-stock` | Out-of-stock products |
| GET | `/api/v1/admin/inventory/:productId/history` | Product history (optional `variantId` query filter) |
| PATCH | `/api/v1/admin/inventory/:productId/adjust` | Increase/decrease stock |
| PATCH | `/api/v1/admin/inventory/:productId/set` | Set absolute stock |

### B. Adjust / set payloads

**Adjust stock** `PATCH /api/v1/admin/inventory/:productId/adjust`
```json
{
  "adjustmentType": "increase",
  "quantity": 10,
  "reason": "Manual correction",
  "variantId": "6b2bebb8955045c92336534c"
}
```
- `adjustmentType`: `increase` | `decrease` (required)
- `quantity`: positive integer (required)
- `reason`: required (min 2 chars after trim)
- `variantId`: optional in schema; **required by service when product has variants**

**Set stock** `PATCH /api/v1/admin/inventory/:productId/set`
```json
{
  "quantity": 139,
  "reason": "Stock recount",
  "variantId": "6b2bebb8955045c92336534c"
}
```
- `quantity`: integer >= 0
- `reason`: required
- `variantId`: required by service when product has variants

**History filter (optional)** `GET /api/v1/admin/inventory/:productId/history?variantId=<variantId>`

### C. Inventory history fields (actual)

`InventoryHistory` stores:
- `product` (ObjectId)
- `variantId` (ObjectId, null/default for normal products)
- `variantSku` (string)
- `variantDesign` (string)
- `adjustmentType` (`increase|decrease|set|initial`)
- `previousQuantity`
- `adjustmentQuantity`
- `newQuantity`
- `reason`
- `adjustedBy`
- `createdAt`

### D. Low-stock / out-of-stock behavior

- **Normal products:** unchanged logic (`stockQuantity <= 0` out of stock; `> 0 && <= lowStockThreshold` low stock).
- **Variant products:**
  - Inventory decoration computes per-variant `isLowStock` / `isOutOfStock` using product `lowStockThreshold`.
  - Aggregate product row includes `hasVariants`, `variants`, `totalVariantStock`, and aggregate flags.
  - Summary counts a variant product as out-of-stock if any variant is out of stock (and as low-stock if any variant is low-stock by threshold).
  - Low-stock/out-of-stock list endpoints include variant products when any variant matches the condition.
- For mixed normal+variant status filtering (`GET /inventory?status=...`), service applies status filtering after decoration.

---

## 8. Images (product / variant)

### A. Upload endpoint (existing, reused)

- **Method:** `POST`
- **URL:** `/api/v1/admin/image-upload`
- **Auth:** admin
- **Content-Type:** `multipart/form-data`
- **Fields:**
  - `image` (file) — required
  - `type` (string) — required, allowlist: `category` | `product`
- For product/variant images use `type=product`.

Response data (actual): `{ url, fileId, type }` (ImageKit URL + fileId).

### B. How to use for variant images

1. Upload image via `POST /api/v1/admin/image-upload` with `type=product`.
2. Save returned `url` as variant `imageUrl` and returned `fileId` as variant `imageFileId` via product create/update API (`variants[]`).

### C. Replacement / deletion behavior (actual)

- Product service reuses existing ImageKit cleanup logic (`cleanupReplacedImageKitAsset` / `ImageUploadService.deleteImageByFileId`).
- Cleanup is attempted only after successful DB save.
- Old ImageKit file is deleted only when:
  - old `fileId` exists,
  - image reference actually changed, and
  - no shared reference is found (checks product imageFileId, category imageFileId, and other products' `variants.imageFileId`, excluding current product where applicable).
- Variant image cleanup is handled on:
  - variant removal,
  - variant image replacement/change (including stale fileId clearing when URL changes and no new fileId supplied).
- Parent product image handling remains unchanged.

---

## 9. Testing / verification status

### A. Automated tests (actual execution)

Executed in this workspace during implementation:

1. `node --test tests/product-variants.test.js`  
   **Result:** PASS (`15/15`, `fail 0`)

2. `node --test tests/**/*.test.js` (full backend suite)  
   **Result:** PASS (`# tests 116`, `# pass 116`, `# fail 0`)

**Automated coverage added in `tests/product-variants.test.js`:**
- Create product without variants (backward compatible)
- Update product without variants
- Create product with multiple variants
- Update individual variant
- Remove variant safely (including cart cleanup)
- Reject duplicate variant SKUs
- Add normal product to cart
- Add variant product to cart
- Reject missing variant selection for variant product
- Reject insufficient variant stock
- Place normal product order
- Place variant product order + deduct stock from correct variant only
- Existing cart/order behavior remains compatible (normal product)
- Weight/thickness validation
- Variant cancel restores stock to correct variant only

### B. Postman-tested routes/scenarios (user-reported)

The user stated: "I have already implemented Product Variants in the backend and tested the main APIs through Postman."  
Specific Postman request/response logs were **not** included in this chat, so this document does **not** claim individual Postman cases beyond that user-reported statement.

### C. Known limitations / pending tests

- No dedicated automated test was added for variant ImageKit upload+replacement end-to-end via multipart upload route (ImageKit/external service dependent). Code path is implemented using existing upload/cleanup services.
- Variant SKU uniqueness is enforced in service-level checks (request + DB lookups) but there is no new Mongo unique index on nested `variants.sku`.
- Cart-time stock blocking is enforced for **variant** products (as required). Non-variant cart behavior was kept compatible with existing implementation/tests (order placement remains the authoritative stock check for normal products).
- Inventory status listing for mixed normal+variant products uses service-side filtering after decoration for correctness; acceptable for current scope but not optimized for very large datasets.

---

## 10. Quick integration notes (for Admin/Website/Android)

- Use parent product for shared specs; use `variants[]` for color/design-specific SKU/price/stock/image.
- For variant products, always pass `variantId` when adding to cart / adjusting-setting stock.
- Dealer order placement is cart-based (`POST /api/v1/dealer/orders` with no item payload).
- Order items contain variant snapshot fields (`variantId`, `variantSku`, `variantDesign`) for history/display.
- Cancellation restores stock to the same variant that was ordered.
