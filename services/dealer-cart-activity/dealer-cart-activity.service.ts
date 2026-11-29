import { httpClient } from '@/lib/http';
import type {
  CartActivityListQuery,
  DealerCartActivityDetailResponse,
  DealerCartActivityListResponse,
} from './dealer-cart-activity.types';

/** Admin Dealer Cart Activity base route (admin-only, read-only). */
const CART_ACTIVITY_BASE = '/admin/dealer-cart-activity';

/**
 * Dealer Cart Activity service. Reuses the shared `httpClient`. No request body.
 * Do not confuse `dealer._id` (MongoDB id) with `dealer.dealerId` (RKD-…).
 */
export const dealerCartActivityService = {
  /**
   * API #1 — GET /admin/dealer-cart-activity?page&limit
   * Paginated listing of dealer carts. `data` is an array.
   */
  async getDealerCartActivityList(params?: CartActivityListQuery): Promise<DealerCartActivityListResponse> {
    return httpClient.get<DealerCartActivityListResponse>(CART_ACTIVITY_BASE, {
      params: { page: params?.page, limit: params?.limit },
    });
  },

  /**
   * API #2 — GET /admin/dealer-cart-activity/:dealerId
   * Individual dealer cart detail. `data` is an object.
   * `dealerId` MUST be the dealer's MongoDB `_id` (`data[].dealer._id`), NOT `dealer.dealerId`.
   */
  async getDealerCartActivity(dealerId: string): Promise<DealerCartActivityDetailResponse> {
    return httpClient.get<DealerCartActivityDetailResponse>(
      `${CART_ACTIVITY_BASE}/${encodeURIComponent(dealerId)}`
    );
  },
};

export default dealerCartActivityService;
