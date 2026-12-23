'use client';

import React, { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'next/navigation';
import { AlertTriangle, History, Package, Search, SlidersHorizontal, Warehouse } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeading } from '@/components/admin/layout/page-heading';
import { StatCard } from '@/components/admin/shared/stat-card';
import { StatusBadge } from '@/components/admin/shared/status-badge';
import { Modal } from '@/components/admin/admin-extras';
import { AdminRefreshButton } from '@/components/admin/shared/AdminRefreshButton';
import { ApiError } from '@/lib/http';
import {
  inventoryService,
  type InventoryItem,
  type InventoryVariant,
  type StockAdjustmentType,
  type StockHistoryRecord,
} from '@/services/inventory';

const PAGE_SIZE = 20;

type AdjustmentMode = Exclude<StockAdjustmentType, 'initial'>;

function categoryName(item: InventoryItem) {
  if (item.category && typeof item.category === 'object') return item.category.name;
  return 'Uncategorized';
}

function stockLabel(item: InventoryItem) {
  if (item.isOutOfStock || item.stockQuantity <= 0) return 'Out of stock';
  if (item.isLowStock || item.stockQuantity <= item.lowStockThreshold) return 'Low stock';
  return 'In stock';
}

function variantStockLabel(v: InventoryVariant) {
  if (v.isOutOfStock || (v.stockQuantity ?? 0) <= 0) return 'Out of stock';
  if (v.isLowStock) return 'Low stock';
  return 'In stock';
}

function formatWhen(value?: string) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatWhenTime(value?: string) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function actorName(record: StockHistoryRecord) {
  if (record.adjustedBy && typeof record.adjustedBy === 'object') return record.adjustedBy.name;
  return 'Admin';
}

function typeLabel(type: StockAdjustmentType) {
  if (type === 'increase') return 'Increase';
  if (type === 'decrease') return 'Decrease';
  if (type === 'set') return 'Set stock';
  return 'Initial';
}

export function InventoryView() {
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const productIdParam = (searchParams.get('productId') || '').trim();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'all' | 'low_stock' | 'out_of_stock'>('all');
  const [page, setPage] = useState(1);
  const [adjusting, setAdjusting] = useState<InventoryItem | null>(null);
  const [historyFor, setHistoryFor] = useState<InventoryItem | null>(null);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyVariantId, setHistoryVariantId] = useState<string>('');
  const [autoOpenedHistory, setAutoOpenedHistory] = useState(false);
  const highlightedProductId = productIdParam;
  const [mode, setMode] = useState<AdjustmentMode>('increase');
  const [formError, setFormError] = useState('');
  const [selectedVariantId, setSelectedVariantId] = useState('');
  const [expandedProductId, setExpandedProductId] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const summaryQuery = useQuery({
    queryKey: ['inventory', 'summary'],
    queryFn: () => inventoryService.getSummary(),
  });

  const listQuery = useQuery({
    queryKey: ['inventory', 'list', { page, search, status }],
    queryFn: () =>
      inventoryService.getInventory({
        page,
        limit: PAGE_SIZE,
        search: search || undefined,
        status: status === 'all' ? undefined : status,
      }),
  });

  const historyQuery = useQuery({
    queryKey: ['inventory', 'history', historyFor?._id, historyPage, historyVariantId],
    enabled: Boolean(historyFor),
    queryFn: () =>
      inventoryService.getHistory(historyFor!._id, {
        page: historyPage,
        limit: 10,
        ...(historyVariantId ? { variantId: historyVariantId } : {}),
      }),
  });

  const adjustMutation = useMutation({
    mutationFn: async ({
      productId,
      adjustmentType,
      quantity,
      variantId,
    }: {
      productId: string;
      adjustmentType: AdjustmentMode;
      quantity: number;
      variantId?: string;
    }) => {
      const reason = 'Stock adjustment';
      if (adjustmentType === 'set') {
        return inventoryService.setStock(productId, { quantity, reason, ...(variantId ? { variantId } : {}) });
      }
      return inventoryService.adjustStock(productId, { adjustmentType, quantity, reason, ...(variantId ? { variantId } : {}) });
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      setAdjusting(null);
      setFormError('');
      setSelectedVariantId('');
      toast.success(res?.message || 'Stock updated');
    },
    onError: (err: unknown) => {
      const message = err instanceof ApiError ? err.message : 'Could not update stock';
      setFormError(message);
      toast.error(message);
    },
  });

  const summary = summaryQuery.data?.data;
  const rows = listQuery.data?.data || [];
  const pagination = listQuery.data?.pagination;
  const totalPages = pagination?.totalPages || 1;

  useEffect(() => {
    if (autoOpenedHistory || !highlightedProductId) return;
    const match = rows.find((item) => item._id === highlightedProductId);
    if (match) {
      setHistoryPage(1);
      setHistoryVariantId('');
      setHistoryFor(match);
      setAutoOpenedHistory(true);
    }
  }, [rows, highlightedProductId, autoOpenedHistory]);

  const healthy = summary
    ? Math.max(0, summary.totalProducts - summary.lowStockProducts - summary.outOfStockProducts)
    : 0;

  const selectedVariant: InventoryVariant | null =
    adjusting?.hasVariants ? (adjusting.variants || []).find((v) => v._id === selectedVariantId) || null : null;
  const currentStock = adjusting?.hasVariants ? (selectedVariant?.stockQuantity ?? 0) : (adjusting?.stockQuantity ?? 0);

  const openAdjust = (item: InventoryItem, variantId?: string) => {
    setMode('increase');
    setFormError('');
    setSelectedVariantId(variantId || '');
    setAdjusting(item);
  };

  const openHistory = (item: InventoryItem, variantId?: string) => {
    setHistoryPage(1);
    setHistoryVariantId(variantId || '');
    setHistoryFor(item);
  };

  const submitAdjust = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!adjusting || adjustMutation.isPending) return;
    setFormError('');

    if (adjusting.hasVariants && !selectedVariantId) {
      setFormError('Please select a variant to adjust.');
      return;
    }

    const form = new FormData(event.currentTarget);
    const quantity = Number(form.get('quantity'));

    if (!Number.isInteger(quantity) || (mode === 'set' ? quantity < 0 : quantity < 1)) {
      setFormError(mode === 'set' ? 'Quantity must be a whole number of 0 or more.' : 'Quantity must be a whole number of 1 or more.');
      return;
    }
    if (mode === 'decrease' && quantity > currentStock) {
      setFormError(`Cannot decrease stock by ${quantity}. Current stock is only ${currentStock}.`);
      return;
    }

    adjustMutation.mutate({
      productId: adjusting._id,
      adjustmentType: mode,
      quantity,
      ...(adjusting.hasVariants ? { variantId: selectedVariantId } : {}),
    });
  };

  return (
    <>
      <PageHeading
        eyebrow="RK TILES ADMIN"
        title="Inventory / Stock"
        description="Manage central stock levels, low-stock alerts, and the adjustment audit trail."
        action={<AdminRefreshButton queryKeys={[['inventory']]} />}
      />

      <div className="stats-grid inventory-stats">
        <StatCard
          label="Total stock quantity"
          value={summary ? summary.totalStockUnits.toLocaleString('en-IN') : '—'}
          detail="Central inventory units"
          icon={Warehouse}
        />
        <StatCard
          label="In-stock products"
          value={summary ? healthy : '—'}
          detail="Above the low-stock threshold"
          icon={Package}
          tone="green"
        />
        <StatCard
          label="Low-stock products"
          value={summary ? summary.lowStockProducts : '—'}
          detail="At or below threshold"
          icon={AlertTriangle}
          tone="amber"
        />
        <StatCard
          label="Out of stock"
          value={summary ? summary.outOfStockProducts : '—'}
          detail="Needs replenishment"
          icon={SlidersHorizontal}
          tone="sand"
        />
      </div>

      {summaryQuery.isError && (
        <div className="form-error" role="alert" style={{ marginBottom: 16, display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ flex: 1 }}>
            {summaryQuery.error instanceof ApiError ? summaryQuery.error.message : 'Could not load inventory summary.'}
          </span>
          <button type="button" className="secondary-button compact" onClick={() => summaryQuery.refetch()}>
            Retry
          </button>
        </div>
      )}

      {listQuery.isError && (
        <div className="form-error" role="alert" style={{ marginBottom: 16, display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ flex: 1 }}>
            {listQuery.error instanceof ApiError ? listQuery.error.message : 'Could not load inventory.'}
          </span>
          <button type="button" className="secondary-button compact" onClick={() => listQuery.refetch()}>
            Retry
          </button>
        </div>
      )}

      <section className="panel content-panel">
        <div className="list-toolbar">
          <div>
            <strong>Product stock levels</strong>
            {highlightedProductId && (
              <div style={{ fontSize: 12, color: '#8a6a2a', marginTop: 4 }}>Showing inventory. The selected product is highlighted below (if on this page/filter).</div>
            )}
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <select
              value={status}
              aria-label="Filter by stock status"
              onChange={(event) => {
                setStatus(event.target.value as 'all' | 'low_stock' | 'out_of_stock');
                setPage(1);
              }}
            >
              <option value="all">All stock</option>
              <option value="low_stock">Low stock</option>
              <option value="out_of_stock">Out of stock</option>
            </select>
            <label className="inline-search">
              <Search size={15} />
              <input
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Search product or SKU"
              />
            </label>
          </div>
        </div>

        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>PRODUCT</th>
                <th>CATEGORY</th>
                <th>CURRENT STOCK</th>
                <th>THRESHOLD</th>
                <th>STATUS</th>
                <th>UPDATED</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {listQuery.isLoading ? (
                <tr>
                  <td colSpan={7}>Loading inventory...</td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={7}>No products match this stock filter.</td>
                </tr>
              ) : (
                rows.map((item) => (
                  <React.Fragment key={item._id}>
                    <tr style={item._id === highlightedProductId ? { background: '#fff8e8' } : undefined}>
                      <td>
                        <div className="product-cell">
                          <span>
                            <strong>{item.name}</strong>
                            <small>{item.SKU}</small>
                            {item.hasVariants ? <small className="cell-sub">{item.variants?.length || 0} variants</small> : null}
                          </span>
                        </div>
                      </td>
                      <td>{categoryName(item)}</td>
                      <td>
                        <b>{item.stockQuantity}</b> units
                        {item.hasVariants ? <small className="cell-sub">Total across variants</small> : null}
                      </td>
                      <td>{item.lowStockThreshold} units</td>
                      <td>
                        <StatusBadge value={stockLabel(item)} />
                      </td>
                      <td>{formatWhen(item.updatedAt)}</td>
                      <td>
                        <div className="row-actions">
                          {item.hasVariants ? (
                            <button className="secondary-button compact" onClick={() => setExpandedProductId((curr) => (curr === item._id ? null : item._id))}>
                              {expandedProductId === item._id ? 'Hide variants' : 'Variants'}
                            </button>
                          ) : null}
                          <button className="secondary-button compact" onClick={() => openHistory(item)}>
                            <History size={14} /> History
                          </button>
                          <button className="secondary-button compact" onClick={() => openAdjust(item)}>
                            Adjust
                          </button>
                        </div>
                      </td>
                    </tr>
                    {item.hasVariants && expandedProductId === item._id && (
                      <tr>
                        <td colSpan={7} style={{ background: '#fafafa' }}>
                          <div style={{ padding: '8px 4px' }}>
                            <strong style={{ fontSize: 13 }}>Variants</strong>
                            <div className="table-scroll" style={{ marginTop: 8 }}>
                              <table>
                                <thead>
                                  <tr>
                                    <th>DESIGN</th>
                                    <th>SKU</th>
                                    <th>STOCK</th>
                                    <th>STATUS</th>
                                    <th />
                                  </tr>
                                </thead>
                                <tbody>
                                  {(item.variants || []).map((v) => (
                                    <tr key={v._id}>
                                      <td>{v.design}</td>
                                      <td>{v.sku}</td>
                                      <td><b>{v.stockQuantity}</b></td>
                                      <td><StatusBadge value={variantStockLabel(v)} /></td>
                                      <td>
                                        <div className="row-actions">
                                          <button className="secondary-button compact" onClick={() => openHistory(item, v._id)}>History</button>
                                          <button className="secondary-button compact" onClick={() => openAdjust(item, v._id)}>Adjust</button>
                                        </div>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="list-toolbar">
          <span>
            {pagination
              ? `${pagination.total} products · page ${pagination.page} of ${totalPages}`
              : ' '}
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="secondary-button compact"
              disabled={page <= 1 || listQuery.isLoading}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
            >
              Previous
            </button>
            <button
              type="button"
              className="secondary-button compact"
              disabled={page >= totalPages || listQuery.isLoading}
              onClick={() => setPage((current) => current + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </section>

      <p className="inventory-note">Dealer cart activity does not reduce central inventory.</p>

      {adjusting && (
        <Modal title="Adjust stock" onClose={() => !adjustMutation.isPending && setAdjusting(null)}>
          <form className="admin-form" onSubmit={submitAdjust}>
            <div className="adjust-product">
              <span>
                <b>{adjusting.name}</b>
                <small>
                  {adjusting.SKU} · {adjusting.hasVariants ? 'Select a variant to adjust' : `Current: ${adjusting.stockQuantity}`}
                </small>
              </span>
            </div>

            {adjusting.hasVariants && (
              <label>
                Variant
                <select value={selectedVariantId} onChange={(e) => setSelectedVariantId(e.target.value)} disabled={adjustMutation.isPending}>
                  <option value="">Select variant</option>
                  {(adjusting.variants || []).map((v) => (
                    <option key={v._id} value={v._id}>
                      {v.design} ({v.sku}) — Stock: {v.stockQuantity}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {adjusting.hasVariants && selectedVariant && (
              <div style={{ fontSize: 13, color: '#444', background: '#f8f8f8', padding: '8px 10px', borderRadius: 8 }}>
                <strong>{selectedVariant.design}</strong> ({selectedVariant.sku}) · Current stock: <strong>{selectedVariant.stockQuantity}</strong>
              </div>
            )}

            <label>
              Adjustment type
              <select
                name="type"
                value={mode}
                onChange={(event) => setMode(event.target.value as AdjustmentMode)}
              >
                <option value="increase">Increase stock</option>
                <option value="decrease">Decrease stock</option>
                <option value="set">Set exact stock</option>
              </select>
            </label>
            <label>
              Quantity
              <input
                type="number"
                name="quantity"
                min={mode === 'set' ? 0 : 1}
                step={1}
                required
                disabled={adjustMutation.isPending}
              />
            </label>
            {formError && (
              <div className="form-error" role="alert">
                {formError}
              </div>
            )}
            <div className="modal-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={() => setAdjusting(null)}
                disabled={adjustMutation.isPending}
              >
                Cancel
              </button>
              <button className="primary-button" disabled={adjustMutation.isPending}>
                {adjustMutation.isPending ? 'Saving...' : 'Apply adjustment'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {historyFor && (
        <Modal title="Stock history" onClose={() => setHistoryFor(null)} wide>
          <div className="admin-form">
            <div className="adjust-product">
              <span>
                <b>{historyFor.name}</b>
                <small>
                  {historyFor.SKU} · {historyFor.hasVariants ? 'Variant product' : `Current: ${historyFor.stockQuantity}`}
                </small>
              </span>
            </div>

            {historyFor.hasVariants && (
              <label>
                Variant filter
                <select
                  value={historyVariantId}
                  onChange={(e) => {
                    setHistoryVariantId(e.target.value);
                    setHistoryPage(1);
                  }}
                >
                  <option value="">All variants</option>
                  {(historyFor.variants || []).map((v) => (
                    <option key={v._id} value={v._id}>{v.design} ({v.sku})</option>
                  ))}
                </select>
              </label>
            )}

            {historyQuery.isError && (
              <div className="form-error" role="alert" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ flex: 1 }}>
                  {historyQuery.error instanceof ApiError
                    ? historyQuery.error.message
                    : 'Could not load stock history.'}
                </span>
                <button type="button" className="secondary-button compact" onClick={() => historyQuery.refetch()}>
                  Retry
                </button>
              </div>
            )}
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>DATE</th>
                    {historyFor.hasVariants ? <th>VARIANT</th> : null}
                    <th>TYPE</th>
                    <th>CHANGE</th>
                    <th>NEW QTY</th>
                    <th>REASON</th>
                    <th>BY</th>
                  </tr>
                </thead>
                <tbody>
                  {historyQuery.isLoading ? (
                    <tr>
                      <td colSpan={historyFor.hasVariants ? 7 : 6}>Loading history...</td>
                    </tr>
                  ) : (historyQuery.data?.data || []).length === 0 ? (
                    <tr>
                      <td colSpan={historyFor.hasVariants ? 7 : 6}>No stock adjustments recorded for this product.</td>
                    </tr>
                  ) : (
                    historyQuery.data!.data.map((record) => (
                      <tr key={record._id}>
                        <td>{formatWhenTime(record.createdAt)}</td>
                        {historyFor.hasVariants ? <td>{record.variantDesign || record.variantSku || '—'}{record.variantSku ? <small className="cell-sub">{record.variantSku}</small> : null}</td> : null}
                        <td>{typeLabel(record.adjustmentType)}</td>
                        <td>
                          {record.previousQuantity} → {record.newQuantity}
                          <small className="cell-sub">{record.adjustmentQuantity}</small>
                        </td>
                        <td>
                          <b>{record.newQuantity}</b>
                        </td>
                        <td>{record.reason}</td>
                        <td>{actorName(record)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {(historyQuery.data?.pagination?.totalPages || 1) > 1 && (
              <div className="modal-actions">
                <button
                  type="button"
                  className="secondary-button"
                  disabled={historyPage <= 1}
                  onClick={() => setHistoryPage((current) => Math.max(1, current - 1))}
                >
                  Previous
                </button>
                <button
                  type="button"
                  className="secondary-button"
                  disabled={historyPage >= (historyQuery.data?.pagination?.totalPages || 1)}
                  onClick={() => setHistoryPage((current) => current + 1)}
                >
                  Next
                </button>
              </div>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
