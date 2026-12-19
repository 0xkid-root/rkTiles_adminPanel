import { httpClient } from '@/lib/http';
import type {
  CancelOrderPayload,
  OrderDetailResponse,
  OrderListQuery,
  OrderListResponse,
  UpdateOrderStatusPayload,
} from './order.types';

const ORDERS_BASE = '/admin/orders';

function idPath(id: string, suffix = ''): string {
  return `${ORDERS_BASE}/${encodeURIComponent(id)}${suffix}`;
}

export const orderService = {
  /** GET /admin/orders - paginated admin order list. */
  async getOrders(params?: OrderListQuery): Promise<OrderListResponse> {
    return httpClient.get<OrderListResponse>(ORDERS_BASE, {
      params: {
        page: params?.page,
        limit: params?.limit,
        search: params?.search?.trim() || undefined,
        status: params?.status || undefined,
        dealerId: params?.dealerId?.trim() || undefined,
        fromDate: params?.fromDate || undefined,
        toDate: params?.toDate || undefined,
        sort: params?.sort || undefined,
      },
    });
  },

  /** GET /admin/orders/:orderId - admin order detail. */
  async getOrder(orderId: string): Promise<OrderDetailResponse> {
    return httpClient.get<OrderDetailResponse>(idPath(orderId));
  },

  /** PATCH /admin/orders/:orderId/status - forward status transition. */
  async updateStatus(orderId: string, payload: UpdateOrderStatusPayload): Promise<OrderDetailResponse> {
    return httpClient.patch<OrderDetailResponse>(idPath(orderId, '/status'), payload);
  },

  /** PATCH /admin/orders/:orderId/cancel - cancel and restore inventory. */
  async cancelOrder(orderId: string, payload?: CancelOrderPayload): Promise<OrderDetailResponse> {
    return httpClient.patch<OrderDetailResponse>(idPath(orderId, '/cancel'), payload ?? {});
  },
};

export default orderService;
