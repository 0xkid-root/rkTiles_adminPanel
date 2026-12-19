/**
 * RK Tiles – Admin Order Management types.
 * Backend contract: /api/v1/admin/orders (admin-only).
 * Statuses/transitions match backend order.constants.js exactly.
 */

export type OrderStatus = 'CONFIRMED' | 'PROCESSING' | 'DISPATCHED' | 'COMPLETED' | 'CANCELLED';

export const ORDER_STATUSES: OrderStatus[] = [
  'CONFIRMED',
  'PROCESSING',
  'DISPATCHED',
  'COMPLETED',
  'CANCELLED',
];

/** Forward status transitions allowed by PATCH /admin/orders/:orderId/status. */
export const ORDER_STATUS_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  CONFIRMED: ['PROCESSING', 'DISPATCHED', 'COMPLETED'],
  PROCESSING: ['DISPATCHED', 'COMPLETED'],
  DISPATCHED: ['COMPLETED'],
  COMPLETED: [],
  CANCELLED: [],
};

/** Admin may cancel only CONFIRMED or PROCESSING orders. */
export const ADMIN_CANCELLABLE_STATUSES: OrderStatus[] = ['CONFIRMED', 'PROCESSING'];

export type OrderSort = 'oldest' | 'amount_desc' | 'amount_asc' | 'status';

export interface OrderDealer {
  _id: string;
  dealerId?: string | null;
  businessName?: string | null;
  ownerName?: string | null;
  name?: string | null;
  email?: string | null;
  mobile?: string | null;
  role?: string | null;
}

export interface OrderProductCategory {
  _id?: string | null;
  name?: string | null;
  slug?: string | null;
}

export interface OrderProduct {
  _id: string;
  name?: string | null;
  SKU?: string | null;
  slug?: string | null;
  images?: (string | null)[] | null;
  price?: number | null;
  stockQuantity?: number | null;
  category?: OrderProductCategory | string | null;
  size?: string | null;
  finish?: string | null;
  surface?: string | null;
  color?: string | null;
  isVisible?: boolean | null;
  isActive?: boolean | null;
}

export interface OrderItem {
  _id?: string | null;
  product?: OrderProduct | string | null;
  productName: string;
  sku?: string | null;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface OrderCancelledBy {
  _id?: string | null;
  name?: string | null;
  email?: string | null;
  role?: string | null;
}

export interface Order {
  _id: string;
  orderNumber: string;
  dealer: OrderDealer | string | null;
  items: OrderItem[];
  totalQuantity: number;
  totalAmount: number;
  status: OrderStatus;
  orderDate?: string | null;
  cancellationReason?: string | null;
  cancelledBy?: OrderCancelledBy | string | null;
  cancelledByRole?: 'admin' | 'dealer' | null;
  cancelledAt?: string | null;
  inventoryRestoredAt?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface OrderPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface OrderListQuery {
  page?: number;
  limit?: number;
  search?: string;
  status?: OrderStatus;
  dealerId?: string;
  fromDate?: string;
  toDate?: string;
  sort?: OrderSort;
}

export interface OrderApiResponse<T> {
  success: boolean;
  message?: string;
  data: T;
}

export interface OrderListResponse extends OrderApiResponse<Order[]> {
  pagination: OrderPagination;
}

export type OrderDetailResponse = OrderApiResponse<Order>;

export interface UpdateOrderStatusPayload {
  status: OrderStatus;
}

export interface CancelOrderPayload {
  reason?: string;
}
