export interface BackendProductCategory {
  _id: string;
  name: string;
  slug?: string;
  image?: string;
  isActive?: boolean;
  isVisible?: boolean;
}

export interface BackendProductVariant {
  _id: string;
  sku: string;
  design: string;
  price?: number;
  stockQuantity: number;
  imageUrl?: string;
  isActive?: boolean;
}

export interface BackendProduct {
  _id: string;
  name: string;
  slug: string;
  SKU: string;
  category: BackendProductCategory | string;
  description?: string;
  images?: string[];
  size?: string;
  finish?: string;
  surface?: string;
  color?: string;
  manufacturer?: string;
  series?: string;
  weight?: number;
  thickness?: number;
  coverageArea?: string;
  piecesPerBox?: number;
  price?: number;
  stockQuantity: number;
  lowStockThreshold: number;
  variants?: BackendProductVariant[];
  isFeatured?: boolean;
  isActive: boolean;
  isVisible: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface ProductVariantPayload {
  /** Preserve existing variant identity on update. Omit for new variants. */
  _id?: string;
  sku: string;
  design: string;
  /** Optional; when omitted backend falls back to parent product price. */
  price?: number;
  /** Initial stock for create/new variant. Do NOT send changed values for existing variants via product update. */
  stockQuantity?: number;
  imageUrl?: string;
  /** ImageKit fileId for a newly uploaded variant image. */
  imageFileId?: string;
  isActive?: boolean;
}

export interface CreateProductPayload {
  name: string;
  SKU: string;
  category: string;
  description?: string;
  images?: string[];
  /** ImageKit fileId for the active image (optional, backward compatible). */
  imageFileId?: string;
  size?: string;
  finish?: string;
  surface?: string;
  color?: string;
  manufacturer?: string;
  series?: string;
  weight?: number;
  thickness?: number;
  coverageArea?: string;
  piecesPerBox?: number;
  price?: number;
  stockQuantity?: number;
  lowStockThreshold?: number;
  /** Omit for normal products. */
  variants?: ProductVariantPayload[];
  isFeatured?: boolean;
  isActive?: boolean;
  isVisible?: boolean;
}

export interface UpdateProductPayload {
  name?: string;
  SKU?: string;
  category?: string;
  description?: string;
  images?: string[];
  /** ImageKit fileId for the active image (optional, backward compatible). */
  imageFileId?: string;
  size?: string;
  finish?: string;
  surface?: string;
  color?: string;
  manufacturer?: string;
  series?: string;
  weight?: number;
  thickness?: number;
  coverageArea?: string;
  piecesPerBox?: number;
  price?: number;
  lowStockThreshold?: number;
  /**
   * When managing an existing variant product, send the complete variant list.
   * Omit for normal product edits that do not manage variants.
   */
  variants?: ProductVariantPayload[];
  isFeatured?: boolean;
  isActive?: boolean;
  isVisible?: boolean;
}

export interface ProductQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  category?: string;
  size?: string;
  finish?: string;
  surface?: string;
  color?: string;
  isFeatured?: boolean;
  minPrice?: number;
  maxPrice?: number;
  sort?: string;
}
