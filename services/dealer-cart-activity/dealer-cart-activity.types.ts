/**
 * RK Tiles — Admin Dealer Cart Activity API types.
 * Base: /api/v1/admin/dealer-cart-activity · Admin auth · read-only.
 * List (`data` = array) and detail (`data` = object) shapes are independent.
 */

/** Product category reference on a cart product. */
export interface CartProductCategory {
  _id?: string | null;
  name?: string | null;
  slug?: string | null;
}

/** Product embedded in a cart item. */
export interface CartProduct {
  _id: string;
  name?: string | null;
  SKU?: string | null;
  category?: CartProductCategory | string | null;
  images?: (string | null)[] | null;
  size?: string | null;
  finish?: string | null;
  surface?: string | null;
  color?: string | null;
  price?: number | null;
  isVisible?: boolean | null;
  isActive?: boolean | null;
}

/** A single cart line. */
export interface CartItem {
  _id?: string | null;
  product: CartProduct;
  quantity: number;
  addedAt?: string | null;
  updatedAt?: string | null;
}

/* ------------------------------ API #1: listing ------------------------------ */

/** Compact dealer on the listing endpoint. */
export interface CartActivityDealer {
  _id: string;
  email?: string | null;
  businessName?: string | null;
  dealerId?: string | null;
  ownerName?: string | null;
  mobile?: string | null;
  approvalStatus?: string | null;
  accountStatus?: string | null;
}

/** One dealer-cart record in the listing. */
export interface DealerCartActivity {
  cartId?: string | null;
  dealer: CartActivityDealer;
  uniqueProductsCount: number;
  totalQuantity: number;
  distinctCategoriesCount: number;
  distinctCategories: string[];
  cartLastUpdated?: string | null;
  items: CartItem[];
}

/** Backend pagination metadata. */
export interface CartActivityPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

/** GET /admin/dealer-cart-activity */
export interface DealerCartActivityListResponse {
  success: boolean;
  message?: string;
  data: DealerCartActivity[];
  pagination: CartActivityPagination;
}

/** GET /admin/dealer-cart-activity list query. */
export interface CartActivityListQuery {
  page?: number;
  limit?: number;
}

/* ------------------------------ API #2: detail ------------------------------ */

/** Full dealer on the detail endpoint (more fields than listing). */
export interface CartActivityDetailDealer {
  _id: string;
  name?: string | null;
  email?: string | null;
  role?: string | null;
  businessName?: string | null;
  dealerId?: string | null;
  ownerName?: string | null;
  mobile?: string | null;
  gstNumber?: string | null;
  businessType?: string | null;
  address?: {
    street?: string | null;
    city?: string | null;
    state?: string | null;
    pincode?: string | null;
    country?: string | null;
  } | null;
  approvalStatus?: string | null;
  accountStatus?: string | null;
  verificationStatus?: string | null;
  isActive?: boolean | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  approvedAt?: string | null;
  approvedBy?: string | null | { _id?: string | null; name?: string | null; email?: string | null };
  lastLoginAt?: string | null;
}

/** Category-wise breakdown row. */
export interface CategoryWiseSummary {
  category?: string | null;
  count: number;
  totalQuantity: number;
}

/** GET /admin/dealer-cart-activity/:dealerId → data */
export interface DealerCartActivityDetail {
  dealer: CartActivityDetailDealer;
  uniqueProductsCount: number;
  totalQuantity: number;
  distinctCategoriesCount: number;
  categoryWiseSummary: CategoryWiseSummary[];
  cartLastUpdated?: string | null;
  items: CartItem[];
}

/** GET /admin/dealer-cart-activity/:dealerId */
export interface DealerCartActivityDetailResponse {
  success: boolean;
  message?: string;
  data: DealerCartActivityDetail;
}
