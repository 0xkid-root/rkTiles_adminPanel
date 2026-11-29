# RK Tiles — Admin Dealer Cart Activity API

Frontend integration for the existing **Dealer Cart Activity** module (`/admin/dealer-cart-activity`, sidebar unchanged). **Read-only. Admin auth + role. No body.** Reuses shared `httpClient` (repo uses `httpClient`, not Axios), cookie auth, `ApiError`, existing `Modal`/`StatCard`/`ProductPhoto`/`StatusBadge`, React Query. **No redesign, no duplicate page, no new dependencies.** "Cart selections only — not orders/sales; central inventory not reduced."

**Base URL:** `http://localhost:5000/api/v1/admin/dealer-cart-activity`

Service: `services/dealer-cart-activity/dealer-cart-activity.service.ts` → `dealerCartActivityService`. Types: `dealer-cart-activity.types.ts`. UI: `components/admin/dealer-cart-activity/cart-activity-view.tsx` + `dealer-cart-detail-modal.tsx`. React Query `['dealer-cart-activity', …]`.

## API #1 — Listing
`GET /admin/dealer-cart-activity?page=1&limit=10` → `getDealerCartActivityList({page,limit})`.
```json
{ "success": true, "message": "Dealer cart activity retrieved successfully",
  "data": [ { "cartId": "...",
      "dealer": { "_id": "DEALER_MONGO_ID", "email": "...", "businessName": "...", "dealerId": "RKD-000009", "ownerName": "...", "mobile": "...", "approvalStatus": "approved", "accountStatus": "active" },
      "uniqueProductsCount": 2, "totalQuantity": 2, "distinctCategoriesCount": 2, "distinctCategories": ["Outdoor Tiles","Wooden Tiles"],
      "cartLastUpdated": "ISO", "items": [ CartItem ] } ],
  "pagination": { "page": 1, "limit": 10, "total": 1, "totalPages": 1 } }
```
`data` = array. Backend pagination `page/limit/total/totalPages`; default `page=1,limit=10`; `totalPages≥1`; no invented filters. Connected `table-footer` Previous/Next + rows-per-page; page reset on size change; uses returned metadata. Listing columns preserved (DEALER, DEALER ID, BUSINESS, UNIQUE PRODUCTS, TOTAL QUANTITY, CATEGORIES, + LAST UPDATED, View details) + `cart-stats` cards. List summary uses `distinctCategories`.

## API #2 — Detail
`GET /admin/dealer-cart-activity/:dealerId` → `getDealerCartActivity(dealerId)`.
`dealerId` = **dealer MongoDB `_id`** (`data[].dealer._id` / `data.dealer._id`), **NOT** `dealer.dealerId` (RKD-…). No body. `data` = object.
```json
{ "success": true, "message": "Dealer cart activity retrieved successfully",
  "data": { "dealer": { "_id": "...", "name": "...", "email": "...", "role": "dealer", "businessName": "...", "dealerId": "RKD-000009", "ownerName": "...", "mobile": "...", "gstNumber": "...", "businessType": "...",
        "address": { "street": "", "city": "", "state": "", "pincode": "", "country": "India" },
        "approvalStatus": "approved", "accountStatus": "active", "verificationStatus": "verified", "isActive": true,
        "createdAt": "DATE", "updatedAt": "DATE", "approvedAt": "DATE", "approvedBy": "ADMIN_ID", "lastLoginAt": "DATE" },
    "uniqueProductsCount": 2, "totalQuantity": 2, "distinctCategoriesCount": 2,
    "categoryWiseSummary": [ { "category": "Outdoor Tiles", "count": 1, "totalQuantity": 1 } ],
    "cartLastUpdated": "DATE", "items": [ CartItem ] } }
```
Detail has richer dealer fields than listing; handled independently. **Dealer info:** name, businessName, dealerId, email, mobile, gstNumber, businessType, address, approvalStatus, accountStatus, verificationStatus, createdAt, approvedAt, lastLoginAt. **Cart summary:** uniqueProductsCount, totalQuantity, distinctCategoriesCount, cartLastUpdated. **categoryWiseSummary:** `category`,`count`,`totalQuantity`. **CartProduct** (`items[].product`): `_id`,`name`,`SKU`,`category{_id,name,slug}`,`images[]`,`size`,`finish`,`price`,`isVisible`,`isActive`; **CartItem**: `_id`,`product`,`quantity`,`addedAt`,`updatedAt`. **Cart product display:** image (existing `ProductPhoto`, `/placeholder.svg` fallback for missing/invalid `images[0]`), name, SKU, category.name, size, finish, price (`formatMoney`), `quantity`, `addedAt`, `updatedAt`. Detail summary uses `categoryWiseSummary` (not list `distinctCategories`).

## Data handling
Product id `items[].product._id`; category `items[].product.category.name`; images `items[].product.images`; qty `items[].quantity`. Handle null/missing; empty cart → empty state (no crash). Dates via shared `formatDate`/`formatDateTime`. **No mixing list vs detail fields.** No `password`.

## UI / states
Existing `Modal` for detail (no new page/route/layout); `PageHeading`, `StatCard`, `panel`, `table-scroll`, `table-footer`, `empty-state`, `empty-inline`, `form-error`, `cart-stats`, `cart-summary-cards`, `dealer-*`. **Loading**, **error + Retry**, **empty** list/cart/category states. Sidebar `Dealer Cart Activity` unchanged. **Admin auth + role unchanged.** No unrelated module changes; no new deps.

## Auth
Existing admin cookie + shared `httpClient` `credentials:'include'`. Not logged in → auth error; non-admin → access denied.
