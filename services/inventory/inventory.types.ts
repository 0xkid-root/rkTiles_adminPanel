export interface InventoryCategory {
  _id: string;
  name: string;
  slug: string;
}

export interface InventoryVariant {
  _id: string;
  sku: string;
  design: string;
  price?: number;
  stockQuantity: number;
  imageUrl?: string;
  isActive?: boolean;
  isLowStock?: boolean;
  isOutOfStock?: boolean;
}

export interface InventoryItem {
  _id: string;
  name: string;
  SKU: string;
  category: InventoryCategory | string | null;
  stockQuantity: number;
  lowStockThreshold: number;
  isLowStock?: boolean;
  isOutOfStock?: boolean;
  price?: number;
  size?: string;
  updatedAt?: string;
  hasVariants?: boolean;
  totalVariantStock?: number;
  hasOutOfStockVariant?: boolean;
  hasLowStockVariant?: boolean;
  variants?: InventoryVariant[];
}

export interface InventorySummary {
  totalProducts: number;
  totalStockUnits: number;
  lowStockProducts: number;
  outOfStockProducts: number;
  activeProducts?: number;
}

export interface InventoryPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface InventoryListResponse {
  success: boolean;
  message?: string;
  data: InventoryItem[];
  pagination?: InventoryPagination;
}

export interface InventorySummaryResponse {
  success: boolean;
  message?: string;
  data: InventorySummary;
}

export type StockAdjustmentType = 'increase' | 'decrease' | 'set' | 'initial';

export interface StockHistoryActor {
  _id: string;
  name: string;
  email: string;
}

export interface StockHistoryRecord {
  _id: string;
  product: string;
  variantId?: string | null;
  variantSku?: string;
  variantDesign?: string;
  adjustmentType: StockAdjustmentType;
  previousQuantity: number;
  adjustmentQuantity: number;
  newQuantity: number;
  reason: string;
  adjustedBy: StockHistoryActor | string;
  createdAt: string;
}

export interface StockHistoryResponse {
  success: boolean;
  message?: string;
  data: StockHistoryRecord[];
  pagination?: InventoryPagination;
}

export interface AdjustStockPayload {
  adjustmentType: 'increase' | 'decrease';
  quantity: number;
  reason: string;
  variantId?: string;
}

export interface SetStockPayload {
  quantity: number;
  reason: string;
  variantId?: string;
}

export interface StockMutationResult {
  product: {
    _id: string;
    name: string;
    SKU: string;
    stockQuantity: number;
  };
  variant?: {
    _id: string;
    sku?: string;
    design?: string;
    stockQuantity: number;
  } | null;
  historyRecord: StockHistoryRecord | null;
}

export interface StockMutationResponse {
  success: boolean;
  message?: string;
  data: StockMutationResult;
}

export interface InventoryQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  status?: 'low_stock' | 'out_of_stock';
}
