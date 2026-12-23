'use client';

import React, { useState, type FormEvent } from 'react';
import { Pencil, Plus, Search, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { Product, ProductVariant, State } from '@/lib/admin/store';
import { productImage } from '@/lib/admin/store';
import { productService, type BackendProduct, type ProductVariantPayload } from '@/services/products';
import { categoryService } from '@/services/categories';
import { ApiError } from '@/lib/http';
import { PageHeading } from '@/components/admin/layout/page-heading';
import { StatusBadge } from '@/components/admin/shared/status-badge';
import { ProductPhoto } from '@/components/admin/shared/product-photo';
import { formatMoney } from '@/components/admin/shared/formatters';
import { Modal } from '@/components/admin/admin-extras';
import { AdminRefreshButton } from '@/components/admin/shared/AdminRefreshButton';
import { ProductShareButton } from '@/components/admin/shared/product-share-button';
import { ImageUploadField, type UploadedImageValue } from '@/components/admin/shared/image-upload-field';
import { resolveProductImagePayload } from '@/services/uploads';

interface ProductsViewProps {
  data: State;
  update: (fn: (s: State) => State) => void;
}

type VariantFormRow = {
  key: string;
  id?: string;
  sku: string;
  design: string;
  price: string;
  stockQuantity: string;
  isActive: boolean;
  isExisting: boolean;
  originalStockQuantity: number;
};

function makeVariantRow(variant?: ProductVariant): VariantFormRow {
  return {
    key: variant?.id || `new-${Math.random().toString(36).slice(2, 10)}`,
    id: variant?.id,
    sku: variant?.sku || '',
    design: variant?.design || '',
    price: variant?.price === undefined || variant?.price === null ? '' : String(variant.price),
    stockQuantity: String(variant?.stockQuantity ?? 0),
    isActive: variant?.isActive ?? true,
    isExisting: Boolean(variant?.id),
    originalStockQuantity: variant?.stockQuantity ?? 0,
  };
}

function mapBackendProduct(p: BackendProduct): Product {
  const catId = typeof p.category === 'object' && p.category !== null ? p.category._id : (p.category || '');
  const images = Array.isArray(p.images)
    ? p.images.filter((u): u is string => typeof u === 'string' && u.trim() !== '').map((u) => u.trim())
    : [];
  const variants: ProductVariant[] = Array.isArray(p.variants)
    ? p.variants.map((v) => ({
        id: v._id,
        sku: v.sku,
        design: v.design,
        price: v.price,
        stockQuantity: v.stockQuantity ?? 0,
        imageUrl: v.imageUrl || '',
        isActive: v.isActive ?? true,
      }))
    : [];

  return {
    id: p._id,
    name: p.name,
    sku: p.SKU,
    slug: typeof p.slug === 'string' ? p.slug : undefined,
    categoryId: catId,
    images,
    size: p.size || '600 A- 1200 mm',
    finish: p.finish || 'Polished',
    surface: p.surface || 'GVT',
    color: p.color || 'White',
    manufacturer: p.manufacturer || '',
    series: p.series || '',
    weight: typeof p.weight === 'number' ? p.weight : undefined,
    thickness: typeof p.thickness === 'number' ? p.thickness : undefined,
    coverageArea: p.coverageArea || '',
    piecesPerBox: typeof p.piecesPerBox === 'number' ? p.piecesPerBox : undefined,
    price: p.price ?? 0,
    stock: p.stockQuantity ?? 0,
    threshold: p.lowStockThreshold ?? 20,
    image: images.length > 0 ? images[0] : productImage(0),
    variants,
    hasVariants: variants.length > 0,
    featured: p.isFeatured ?? false,
    published: p.isVisible ?? true,
    active: p.isActive ?? true,
    description: p.description || '',
    updated: p.updatedAt ? p.updatedAt.slice(0, 10) : new Date().toISOString().slice(0, 10),
  };
}

export function ProductsView({ data }: ProductsViewProps) {
  const queryClient = useQueryClient();
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All categories');
  const [statusFilter, setStatusFilter] = useState('All availability');
  const [stockFilter, setStockFilter] = useState('All stock');
  const [visibilityFilter, setVisibilityFilter] = useState('All visibility');
  const [editing, setEditing] = useState<Product | null | false>(false);
  const [selected, setSelected] = useState<Product | null>(null);
  const [modalError, setModalError] = useState('');
  const [uploadedImage, setUploadedImage] = useState<UploadedImageValue | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [variantRows, setVariantRows] = useState<VariantFormRow[]>([]);

  const {
    data: categories = [],
    isLoading: isCategoriesOptionsLoading,
    isError: isCategoriesOptionsError,
    error: categoriesOptionsError,
    refetch: refetchCategoriesOptions,
  } = useQuery({
    queryKey: ['categories', 'options'],
    queryFn: async () => {
      const res = await categoryService.getAll();
      return (res?.data || []).map((cat: any) => ({
        id: cat._id,
        name: cat.name,
      }));
    },
  });

  const { data: products = [], isLoading, isFetching, isError, error, refetch } = useQuery({
    queryKey: ['products'],
    queryFn: async () => {
      const res = await productService.getAll({ limit: 100 });
      const list = res?.data || [];
      return list.map((p: BackendProduct): Product => mapBackendProduct(p));
    },
  });

  const saveMutation = useMutation({
    mutationFn: async ({
      isEditing,
      id,
      payload,
    }: {
      isEditing: boolean;
      id?: string;
      payload: any;
    }) => {
      if (isEditing && id) {
        return productService.update(id, payload);
      }
      return productService.create(payload);
    },
    onSuccess: (res, variables) => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      setEditing(false);
      setModalError('');
      const backendMessage = res?.message || (variables.isEditing ? 'Product updated' : 'Product created');
      toast.success(backendMessage);
    },
    onError: (err: any) => {
      const msg = err instanceof ApiError ? (err.message || 'Operation failed') : (err?.message || 'Could not save product');
      setModalError(msg);
      toast.error(msg);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => productService.delete(id),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast.success(res?.message || 'Product removed successfully');
    },
    onError: (err: any) => {
      toast.error(err?.message || 'Could not delete product');
    },
  });

  const toggleVisibilityMutation = useMutation({
    mutationFn: ({ id, isVisible }: { id: string; isVisible: boolean }) =>
      productService.updateVisibility(id, isVisible),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast.success(res?.message || 'Product visibility updated');
    },
    onError: (err: any) => {
      toast.error(err?.message || 'Failed to update visibility');
    },
  });

  const displayProducts = products;
  const displayCategories = categories;
  const categoryName = (id: string) =>
    displayCategories.find((c) => c.id === id)?.name || 'Uncategorized';

  const filtered = displayProducts.filter((p) => {
    const cat = categoryName(p.categoryId);
    const effectiveStock = p.hasVariants
      ? (p.variants || []).reduce((sum, v) => sum + (v.stockQuantity || 0), 0)
      : p.stock;
    return (
      `${p.name} ${p.sku}`.toLowerCase().includes(query.toLowerCase()) &&
      (selectedCategory === 'All categories' || cat === selectedCategory) &&
      (statusFilter === 'All availability' || (statusFilter === 'Available' ? effectiveStock > 0 : effectiveStock === 0)) &&
      (stockFilter === 'All stock' ||
        (stockFilter === 'Low stock'
          ? effectiveStock > 0 && effectiveStock <= p.threshold
          : stockFilter === 'Out of stock'
          ? effectiveStock === 0
          : effectiveStock > p.threshold)) &&
      (visibilityFilter === 'All visibility' || (visibilityFilter === 'Published' ? p.published : !p.published))
    );
  });

  React.useEffect(() => {
    setUploadedImage(null);
    setUploadingImage(false);
    setModalError('');
    if (editing && editing.id) {
      setVariantRows((editing.variants || []).map((v) => makeVariantRow(v)));
    } else {
      setVariantRows([]);
    }
  }, [editing]);

  const updateVariantRow = (key: string, patch: Partial<VariantFormRow>) => {
    setVariantRows((rows) => rows.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  };

  const removeVariantRow = (key: string) => {
    const row = variantRows.find((r) => r.key === key);
    if (!row) return;
    if (variantRows.length === 1 && (Boolean(editing && editing.hasVariants) || variantRows.some((r) => r.isExisting))) {
      const ok = window.confirm('Remove the last variant? This will make the product a normal product (no variants). Continue?');
      if (!ok) return;
    }
    setVariantRows((rows) => rows.filter((r) => r.key !== key));
  };

  const addVariantRow = () => {
    setVariantRows((rows) => [...rows, makeVariantRow()]);
  };

  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (saveMutation.isPending) return;
    if (uploadingImage) {
      setModalError('Please wait for the image upload to finish before saving.');
      return;
    }
    setModalError('');

    const f = new FormData(e.currentTarget);
    const name = String(f.get('name')).trim();
    const sku = String(f.get('sku')).trim().toUpperCase();
    const category = String(f.get('categoryId'));
    const size = String(f.get('size'));
    const finish = String(f.get('finish'));
    const surface = String(f.get('surface'));
    const color = String(f.get('color'));
    const price = Number(f.get('price') || 0);
    const isEditing = Boolean(editing && editing.id);
    const stockQuantity = Math.max(0, Number(f.get('stock') || 0));
    const lowStockThreshold = Number(f.get('threshold') || 0);
    const defaultImage = productImage(0);
    const initialManualImage = (editing ? editing.image : '') || defaultImage;
    const manualImage = String(f.get('image') || '');
    const imagePayload = resolveProductImagePayload({
      isEditing,
      uploadedImage,
      manualImageUrl: manualImage,
      initialImageUrl: initialManualImage,
      fallbackUrl: defaultImage,
      existingImages: editing ? (editing.images ?? []) : [],
    });

    const isFeatured = f.get('featured') === 'on';
    const isVisible = f.get('published') === 'on';
    const isActive = f.get('active') === 'on';
    const description = String(f.get('description'));

    let variantsPayload: ProductVariantPayload[] | undefined;
    if (variantRows.length > 0) {
      const seenSkus = new Set<string>();
      const variants: ProductVariantPayload[] = [];

      for (let i = 0; i < variantRows.length; i += 1) {
        const row = variantRows[i];
        const variantSku = row.sku.trim().toUpperCase();
        const design = row.design.trim();
        const rowLabel = design || variantSku || `#${i + 1}`;

        if (!variantSku) {
          setModalError(`Variant ${rowLabel}: SKU is required.`);
          return;
        }
        if (!design) {
          setModalError(`Variant ${variantSku || rowLabel}: design name is required.`);
          return;
        }
        if (variantSku === sku) {
          setModalError(`Variant ${variantSku}: SKU cannot be the same as the parent product SKU.`);
          return;
        }
        if (seenSkus.has(variantSku)) {
          setModalError(`Duplicate variant SKU: ${variantSku}.`);
          return;
        }
        seenSkus.add(variantSku);

        const priceRaw = row.price.trim();
        const parsedPrice = priceRaw === '' ? undefined : Number(priceRaw);
        if (parsedPrice !== undefined && (!Number.isFinite(parsedPrice) || parsedPrice < 0)) {
          setModalError(`Variant ${variantSku}: price must be a valid number 0 or greater.`);
          return;
        }

        const parsedStock = Number(row.stockQuantity);
        if (!Number.isInteger(parsedStock) || parsedStock < 0) {
          setModalError(`Variant ${variantSku}: stock must be a whole number 0 or greater.`);
          return;
        }

        const variantPayload: ProductVariantPayload = {
          ...(row.id ? { _id: row.id } : {}),
          sku: variantSku,
          design,
          ...(parsedPrice !== undefined ? { price: parsedPrice } : {}),
          stockQuantity: row.isExisting ? row.originalStockQuantity : Math.max(0, parsedStock),
          isActive: row.isActive,
        };

        variants.push(variantPayload);
      }

      variantsPayload = variants;
    } else if (editing && typeof editing === 'object' && editing.hasVariants) {
      // User removed all rows from an existing variant product; send empty array intentionally.
      variantsPayload = [];
    }

    const payload: any = {
      name,
      SKU: sku,
      category,
      size,
      finish,
      surface,
      color,
      price,
      ...(isEditing ? {} : { stockQuantity: variantsPayload && variantsPayload.length > 0 ? 0 : stockQuantity }),
      lowStockThreshold,
      ...imagePayload,
      isFeatured,
      isVisible,
      isActive,
      description,
      ...(variantsPayload !== undefined ? { variants: variantsPayload } : {}),
    };

    saveMutation.mutate({
      isEditing,
      id: editing ? editing.id : undefined,
      payload,
    });
  };

  const removeProduct = (product: Product) => {
    if (!confirm(`Delete product ${product.name}? This action cannot be undone.`)) return;
    deleteMutation.mutate(product.id);
  };

  const availability = (p: Product) => (p.stock > 0 ? 'Available' : 'Out of stock');
  const statusStock = (p: Product) =>
    p.stock === 0 ? 'Out of stock' : p.stock <= p.threshold ? 'Low stock' : 'In stock';

  return (
    <>
      <PageHeading
        eyebrow="CATALOGUE CONTROL"
        title="Products"
        description="Manage your tile catalogue, product visibility and availability."
        action={
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <AdminRefreshButton queryKeys={[['products'], ['categories']]} />
            <button
              className="primary-button"
              onClick={() => {
                setModalError('');
                setEditing(null);
              }}
            >
              <Plus size={16} /> Add product
            </button>
          </div>
        }
      />

      {isError && !isLoading && (
        <div className="form-error" role="alert" style={{ marginBottom: 16, display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ flex: 1 }}>
            {error instanceof ApiError ? (error.message || 'Could not load products.') : 'Could not load products.'}
          </span>
          <button type="button" className="secondary-button compact" onClick={() => refetch()}>
            Retry
          </button>
        </div>
      )}

      {isCategoriesOptionsError && !isCategoriesOptionsLoading && (
        <div className="form-error" role="alert" style={{ marginBottom: 16, display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ flex: 1 }}>
            {categoriesOptionsError instanceof ApiError
              ? (categoriesOptionsError.message || 'Could not load category options.')
              : 'Could not load category options.'}
          </span>
          <button type="button" className="secondary-button compact" onClick={() => refetchCategoriesOptions()}>
            Retry
          </button>
        </div>
      )}

      <section className="panel content-panel">
        <div className="list-toolbar product-toolbar">
          <label className="inline-search wide-search">
            <Search size={15} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name or SKU"
            />
          </label>
          <select value={selectedCategory} onChange={(e) => setSelectedCategory(e.target.value)}>
            <option>All categories</option>
            {displayCategories.map((c) => (
              <option key={c.id}>{c.name}</option>
            ))}
          </select>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option>All availability</option>
            <option>Available</option>
            <option>Out of stock</option>
          </select>
          <select value={stockFilter} onChange={(e) => setStockFilter(e.target.value)}>
            <option>All stock</option>
            <option>In stock</option>
            <option>Low stock</option>
            <option>Out of stock</option>
          </select>
          <select value={visibilityFilter} onChange={(e) => setVisibilityFilter(e.target.value)}>
            <option>All visibility</option>
            <option>Published</option>
            <option>Unpublished</option>
          </select>
        </div>

        <div className="table-scroll">
          <table className="products-table">
            <thead>
              <tr>
                <th>PRODUCT</th>
                <th>CATEGORY</th>
                <th>SIZE A� FINISH</th>
                <th>PRICE</th>
                <th>STOCK</th>
                <th>AVAILABILITY</th>
                <th>WEBSITE</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {filtered.map((p) => (
                <tr key={p.id} onClick={() => setSelected(p)} className="click-row">
                  <td>
                    <div className="product-cell">
                      <ProductPhoto src={p.image} name={p.name} />
                      <span>
                        <strong>
                          {p.name}
                          {p.featured && <span className="featured-star">FEATURED</span>}
                        </strong>
                        <small>{p.sku}</small>
                        {p.hasVariants ? (
                          <small className="cell-sub">{p.variants?.length || 0} variant{(p.variants?.length || 0) === 1 ? '' : 's'}</small>
                        ) : null}
                      </span>
                    </div>
                  </td>
                  <td>{categoryName(p.categoryId)}</td>
                  <td>
                    {p.size}
                    <small className="cell-sub">
                      {p.finish} A� {p.surface}
                    </small>
                  </td>
                  <td>{formatMoney(p.price)}</td>
                  <td>
                    <strong>{p.hasVariants ? `${p.variants?.reduce((sum, v) => sum + (v.stockQuantity || 0), 0) ?? p.stock}` : p.stock}</strong>
                    <small className="cell-sub">{p.hasVariants ? 'variant total' : `threshold ${p.threshold}`}</small>
                  </td>
                  <td>
                    <StatusBadge value={availability(p.hasVariants ? { ...p, stock: p.variants?.reduce((sum, v) => sum + (v.stockQuantity || 0), 0) ?? 0 } : p)} />
                  </td>
                  <td>
                    <button
                      className="text-link"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleVisibilityMutation.mutate({ id: p.id, isVisible: !p.published });
                      }}
                      title="Click to toggle publish status"
                    >
                      <StatusBadge value={p.published ? 'Published' : 'Unpublished'} />
                    </button>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: '4px' }}>
                      <ProductShareButton product={p} />
                      <button
                        className="icon-button"
                        aria-label={`Edit ${p.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setModalError('');
                          setEditing(p);
                        }}
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        className="icon-button danger-icon"
                        aria-label={`Delete ${p.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          removeProduct(p);
                        }}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filtered.length === 0 && (
            <div className="empty-state">No products match these filters.</div>
          )}
        </div>

        <div className="table-footer">
          Showing <strong>{filtered.length}</strong> of {displayProducts.length} products{' '}
          {(isLoading || isFetching) && <span style={{ opacity: 0.6 }}>(Syncing...)</span>}
          <span>
            <SlidersHorizontal size={14} /> Filters apply instantly
          </span>
        </div>
      </section>

      {editing !== false && (
        <Modal
          title={editing ? 'Edit product' : 'Add product'}
          onClose={() => setEditing(false)}
          wide
        >
          <form className="admin-form" onSubmit={save}>
            {modalError && (
              <div className="form-error" role="alert">
                {modalError}
              </div>
            )}
            <div className="form-section-title">PRODUCT DETAILS</div>
            <div className="form-grid">
              <label>
                Product name
                <input name="name" defaultValue={editing?.name} required disabled={saveMutation.isPending} />
              </label>
              <label>
                SKU / Product ID
                <input name="sku" defaultValue={editing?.sku} required disabled={saveMutation.isPending} />
              </label>
              <label>
                Category
                <select
                  name="categoryId"
                  defaultValue={editing?.categoryId || displayCategories[0]?.id}
                  required
                  disabled={saveMutation.isPending}
                >
                  {displayCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Tile size
                <input
                  name="size"
                  defaultValue={editing?.size || '600x1200'}
                  placeholder="e.g. 600x1200"
                  disabled={saveMutation.isPending}
                />
              </label>
              <label>
                Finish
                <input name="finish" defaultValue={editing?.finish || 'Glossy'} disabled={saveMutation.isPending} />
              </label>
              <label>
                Surface / material
                <input name="surface" defaultValue={editing?.surface || 'Polished'} disabled={saveMutation.isPending} />
              </label>
              <label>
                Color
                <input name="color" defaultValue={editing?.color || 'White'} disabled={saveMutation.isPending} />
              </label>
              <label>
                Price (₹ / unit)
                <input name="price" type="number" min="0" defaultValue={editing?.price ?? 1000} disabled={saveMutation.isPending} />
              </label>
              <label className="full-field">
                Description
                <textarea name="description" rows={2} defaultValue={editing?.description} disabled={saveMutation.isPending} />
              </label>
            </div>

            <div className="form-section-title" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <span>PRODUCT VARIANTS (OPTIONAL)</span>
              <button type="button" className="secondary-button compact" onClick={addVariantRow} disabled={saveMutation.isPending}>
                <Plus size={14} /> Add variant
              </button>
            </div>
            {variantRows.length === 0 ? (
              <p style={{ marginTop: 0, marginBottom: 16, color: '#666', fontSize: 13 }}>
                No variants. Leave this empty for a normal product. Add variants for products like different designs under the same parent.
              </p>
            ) : (
              <div style={{ display: 'grid', gap: 12, marginBottom: 16 }}>
                {variantRows.map((row, index) => (
                  <div key={row.key} style={{ border: '1px solid #e5e7eb', borderRadius: 10, padding: 12, background: '#fafafa' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                      <strong style={{ fontSize: 13 }}>Variant {index + 1}{row.isExisting ? ' (existing)' : ' (new)'}</strong>
                      <button type="button" className="icon-button danger-icon" aria-label={`Remove variant ${index + 1}`} onClick={() => removeVariantRow(row.key)} disabled={saveMutation.isPending}>
                        <X size={14} />
                      </button>
                    </div>
                    <div className="form-grid">
                      <label>
                        Variant SKU
                        <input value={row.sku} onChange={(e) => updateVariantRow(row.key, { sku: e.target.value })} placeholder="e.g. 6272-D" disabled={saveMutation.isPending} />
                      </label>
                      <label>
                        Design name
                        <input value={row.design} onChange={(e) => updateVariantRow(row.key, { design: e.target.value })} placeholder="e.g. DARK" disabled={saveMutation.isPending} />
                      </label>
                      <label>
                        Price (optional)
                        <input type="number" min="0" value={row.price} onChange={(e) => updateVariantRow(row.key, { price: e.target.value })} placeholder="Uses parent price if empty" disabled={saveMutation.isPending} />
                      </label>
                      <label>
                        {row.isExisting ? 'Current stock (read-only)' : 'Initial stock'}
                        <input
                          type="number"
                          min="0"
                          value={row.stockQuantity}
                          onChange={(e) => updateVariantRow(row.key, { stockQuantity: e.target.value })}
                          disabled={saveMutation.isPending || row.isExisting}
                          readOnly={row.isExisting}
                          title={row.isExisting ? 'Use Inventory / Stock to change existing variant stock' : undefined}
                        />
                      </label>
                      <label className="checkbox-row" style={{ alignItems: 'flex-end' }}>
                        <span>
                          <input type="checkbox" checked={row.isActive} onChange={(e) => updateVariantRow(row.key, { isActive: e.target.checked })} disabled={saveMutation.isPending} />{' '}
                          Active
                        </span>
                      </label>
                    </div>
                    {row.isExisting && <small style={{ color: '#666' }}>Existing variant stock cannot be changed here. Use Inventory / Stock.</small>}
                  </div>
                ))}
              </div>
            )}

            <div className="form-section-title">INVENTORY & VISIBILITY</div>
            <div className="form-grid">
              <label>
                Stock quantity
                <input
                  name="stock"
                  type="number"
                  min="0"
                  defaultValue={editing?.stock ?? 100}
                  readOnly={Boolean(editing) || variantRows.length > 0}
                  title={editing ? 'Update stock from the Inventory / Stock page' : (variantRows.length > 0 ? 'Variant products use per-variant stock (parent stock is managed automatically)' : undefined)}
                  disabled={saveMutation.isPending}
                />
              </label>
              <label>
                Low-stock threshold
                <input
                  name="threshold"
                  type="number"
                  min="0"
                  defaultValue={editing?.threshold ?? 20}
                  disabled={saveMutation.isPending}
                />
              </label>
              <label>
                Product image URL
                <input
                  name="image"
                  defaultValue={editing?.image || productImage(0)}
                  disabled={saveMutation.isPending || uploadingImage}
                />
              </label>
              <ImageUploadField
                key={editing ? `edit-${editing.id}` : 'create'}
                type="product"
                disabled={saveMutation.isPending}
                onUploadedImageChange={setUploadedImage}
                onUploadingChange={setUploadingImage}
                helperText={
                  uploadedImage
                    ? 'Uploaded image will be used and takes priority over the Product image URL above. Other existing images are kept.'
                    : 'Optional. Drag & drop or browse. JPEG, PNG or WebP. Max 3 MB. An uploaded image takes priority over the URL above; other existing images are kept.'
                }
              />
              <div className="checkbox-row">
                <label>
                  <input
                    name="featured"
                    type="checkbox"
                    defaultChecked={editing?.featured}
                    disabled={saveMutation.isPending}
                  />{' '}
                  Featured
                </label>
                <label>
                  <input
                    name="published"
                    type="checkbox"
                    defaultChecked={editing?.published ?? true}
                    disabled={saveMutation.isPending}
                  />{' '}
                  Published
                </label>
                <label>
                  <input
                    name="active"
                    type="checkbox"
                    defaultChecked={editing?.active ?? true}
                    disabled={saveMutation.isPending}
                  />{' '}
                  Active
                </label>
              </div>
            </div>
            <div className="modal-actions">
              <button
                className="secondary-button"
                type="button"
                onClick={() => setEditing(false)}
                disabled={saveMutation.isPending}
              >
                Cancel
              </button>
              <button className="primary-button" type="submit" disabled={saveMutation.isPending || uploadingImage}>
                {saveMutation.isPending ? 'Saving...' : uploadingImage ? 'Uploading image...' : 'Save product'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {selected && (
        <Modal title={selected.name} onClose={() => setSelected(null)}>
          <div className="product-detail">
            <ProductPhoto
              src={selected.image}
              name={selected.name}
              className="detail-photo"
            />
            <div className="detail-tags">
              <StatusBadge value={selected.published ? 'Published' : 'Unpublished'} />
              <StatusBadge value={statusStock(selected.hasVariants ? { ...selected, stock: selected.variants?.reduce((sum, v) => sum + (v.stockQuantity || 0), 0) ?? 0 } : selected)} />
              {selected.hasVariants && <StatusBadge value={`${selected.variants?.length || 0} variants`} />}
            </div>
            <div className="detail-sku">{selected.sku}</div>
            <p>{selected.description}</p>
            <div className="detail-grid">
              <span>
                Category<strong>{categoryName(selected.categoryId)}</strong>
              </span>
              <span>
                Size<strong>{selected.size}</strong>
              </span>
              <span>
                Finish<strong>{selected.finish}</strong>
              </span>
              <span>
                Surface<strong>{selected.surface}</strong>
              </span>
              <span>
                Color<strong>{selected.color}</strong>
              </span>
              <span>
                Price<strong>{formatMoney(selected.price)}</strong>
              </span>
              <span>
                Stock<strong>{selected.hasVariants ? `${selected.variants?.reduce((sum, v) => sum + (v.stockQuantity || 0), 0) ?? 0} units (total)` : `${selected.stock} units`}</strong>
              </span>
              <span>
                Low-stock threshold<strong>{selected.threshold} units</strong>
              </span>
            </div>

            {selected.hasVariants && (
              <div style={{ marginTop: 16 }}>
                <div className="form-section-title">VARIANTS</div>
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>DESIGN</th>
                        <th>SKU</th>
                        <th>PRICE</th>
                        <th>STOCK</th>
                        <th>STATUS</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(selected.variants || []).map((v) => (
                        <tr key={v.id}>
                          <td>{v.design}</td>
                          <td>{v.sku}</td>
                          <td>{v.price === undefined || v.price === null ? 'Uses base price' : formatMoney(v.price)}</td>
                          <td>{v.stockQuantity}</td>
                          <td><StatusBadge value={v.isActive ? 'Active' : 'Inactive'} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="modal-actions">
              <button
                className="secondary-button"
                onClick={() => {
                  setSelected(null);
                  setModalError('');
                  setEditing(selected);
                }}
              >
                <Pencil size={15} /> Edit product
              </button>
              <button className="primary-button" onClick={() => setSelected(null)}>
                Done
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
