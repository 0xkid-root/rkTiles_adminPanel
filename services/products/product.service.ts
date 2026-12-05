import { httpClient, type ApiResponse } from '@/lib/http';
import type {
  BackendProduct,
  CreateProductPayload,
  ProductQueryParams,
  UpdateProductPayload,
} from './product.types';

/** Backend GET /products paginated envelope. */
export interface ProductListResponse extends ApiResponse<BackendProduct[]> {
  pagination?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

const PRODUCT_PAGE_SIZE = 100; // backend maxLimit for GET /products

export const productService = {
  /**
   * Get products with filters (Admin/Public).
   *
   * Pagination:
   *  - If `params.page` is provided, returns exactly that single page (backend contract preserved).
   *  - Otherwise retrieves EVERY page using the backend `pagination` metadata
   *    (page 1..totalPages, `limit` default 100 = backend max) and concatenates `data`.
   *    No products are silently omitted when total exceeds `limit`.
   *    Requests are sequential, each page requested once (no duplicates, no infinite loop).
   */
  async getAll(params?: ProductQueryParams): Promise<ApiResponse<BackendProduct[]>> {
    const { page: requestedPage, limit, ...rest } = params ?? {};
    const safeLimit = Math.min(Math.max(1, limit ?? PRODUCT_PAGE_SIZE), PRODUCT_PAGE_SIZE);

    // Single explicitly-requested page -> preserve original one-request behavior.
    if (requestedPage !== undefined) {
      return httpClient.get<ApiResponse<BackendProduct[]>>('/products', {
        params: { ...rest, page: requestedPage, limit: safeLimit } as Record<string, string | number | boolean | undefined | null>,
      });
    }

    // Fetch all pages.
    const collected: BackendProduct[] = [];
    let page = 1;
    let totalPages = 1;
    let success = true;
    let message: string | undefined;

    do {
      const res = await httpClient.get<ProductListResponse>('/products', {
        params: { ...rest, page, limit: safeLimit } as Record<string, string | number | boolean | undefined | null>,
      });
      success = res?.success ?? success;
      message = res?.message ?? message;
      const chunk = Array.isArray(res?.data) ? res.data : [];
      collected.push(...chunk);
      totalPages = Math.max(1, res?.pagination?.totalPages ?? 1);
      page += 1;
    } while (page <= totalPages);

    return { success, message, data: collected };
  },

  /**
   * Get single product by ID.
   */
  async getById(id: string): Promise<ApiResponse<BackendProduct>> {
    return httpClient.get<ApiResponse<BackendProduct>>(`/products/${id}`);
  },

  /**
   * Create a new tile product (Admin only).
   */
  async create(payload: CreateProductPayload): Promise<ApiResponse<BackendProduct>> {
    return httpClient.post<ApiResponse<BackendProduct>>('/products', payload);
  },

  /**
   * Update product details (Admin only).
   */
  async update(id: string, payload: UpdateProductPayload): Promise<ApiResponse<BackendProduct>> {
    return httpClient.patch<ApiResponse<BackendProduct>>(`/products/${id}`, payload);
  },

  /**
   * Toggle product active status (Admin only).
   */
  async updateStatus(id: string, isActive: boolean): Promise<ApiResponse<{ _id: string; isActive: boolean }>> {
    return httpClient.patch<ApiResponse<{ _id: string; isActive: boolean }>>(`/products/${id}/status`, { isActive });
  },

  /**
   * Toggle product visibility on public catalogue (Admin only).
   */
  async updateVisibility(id: string, isVisible: boolean): Promise<ApiResponse<{ _id: string; isVisible: boolean }>> {
    return httpClient.patch<ApiResponse<{ _id: string; isVisible: boolean }>>(`/products/${id}/visibility`, { isVisible });
  },

  /**
   * Toggle featured product status (Admin only).
   */
  async updateFeatured(id: string, isFeatured: boolean): Promise<ApiResponse<{ _id: string; isFeatured: boolean }>> {
    return httpClient.patch<ApiResponse<{ _id: string; isFeatured: boolean }>>(`/products/${id}/featured`, { isFeatured });
  },

  /**
   * Safely delete product (soft-deactivates if in cart, hard-deletes otherwise).
   */
  async delete(id: string): Promise<ApiResponse<any>> {
    return httpClient.delete<ApiResponse<any>>(`/products/${id}`);
  },
};

export default productService;
