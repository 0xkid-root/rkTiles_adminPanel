'use client';

import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, ClipboardList, Package, ShieldCheck, Tag, Users } from 'lucide-react';
import { PageHeading } from '@/components/admin/layout/page-heading';
import { StatCard } from '@/components/admin/shared/stat-card';
import { formatDateTime } from '@/components/admin/shared/formatters';
import { ApiError } from '@/lib/http';
import { dealerCartActivityService, type DealerCartActivity } from '@/services/dealer-cart-activity';
import { DealerCartDetailModal } from './dealer-cart-detail-modal';
import { CART_ACTIVITY_QUERY_KEY } from './constants';

const DEFAULT_PAGE_SIZE = 10;
const COLUMN_COUNT = 8;

const EMPTY = '—';

function nullable(value: string | number | null | undefined, fallback: string = EMPTY): string {
  if (value === null || value === undefined) return fallback;
  if (typeof value === 'string' && value.trim() === '') return fallback;
  return String(value);
}

function errorText(err: unknown, fallback: string): string {
  if (err instanceof ApiError) return err.message || fallback;
  if (err instanceof Error) return err.message || fallback;
  return fallback;
}

function dealerName(d: DealerCartActivity['dealer']): string {
  return d.businessName || d.ownerName || d.email || 'Unnamed dealer';
}

export function CartActivityView() {
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(DEFAULT_PAGE_SIZE);
  const [detailDealerId, setDetailDealerId] = useState<string | null>(null);

  const listQuery = useQuery({
    queryKey: [...CART_ACTIVITY_QUERY_KEY, 'list', { page, limit }],
    queryFn: () => dealerCartActivityService.getDealerCartActivityList({ page, limit }),
    placeholderData: (previous) => previous,
  });

  const rows = listQuery.data?.data ?? [];
  const pagination = listQuery.data?.pagination;
  const totalPages = Math.max(1, pagination?.totalPages ?? 1);
  const total = pagination?.total ?? 0;
  const isLoading = listQuery.isLoading;

  // Page-scoped summary (listing endpoint has no global aggregates).
  const pageUniqueProducts = rows.reduce((sum, r) => sum + (r.uniqueProductsCount ?? 0), 0);
  const pageTotalQuantity = rows.reduce((sum, r) => sum + (r.totalQuantity ?? 0), 0);
  const pageCategories = new Set(rows.flatMap((r) => r.distinctCategories ?? [])).size;

  return (
    <>
      <PageHeading
        eyebrow="RK TILES ADMIN"
        title="Dealer cart activity"
        description="Monitor products dealers are exploring. These are not orders or sales."
      />

      <div className="stats-grid cart-stats">
        <StatCard
          label="Dealers with active carts"
          value={isLoading ? '—' : total}
          detail="Current cart selections"
          icon={Users}
        />
        <StatCard
          label="Unique products across carts"
          value={isLoading ? '—' : pageUniqueProducts}
          detail="Distinct catalogue items (this page)"
          icon={Package}
          tone="green"
        />
        <StatCard
          label="Total cart quantities"
          value={isLoading ? '—' : pageTotalQuantity}
          detail="No stock deduction (this page)"
          icon={ClipboardList}
          tone="amber"
        />
        <StatCard
          label="Categories represented"
          value={isLoading ? '—' : pageCategories}
          detail="Across active carts (this page)"
          icon={Tag}
          tone="sand"
        />
      </div>

      {listQuery.isError && (
        <div className="form-error" role="alert" style={{ marginBottom: 16, display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ flex: 1 }}>{errorText(listQuery.error, 'Could not load dealer cart activity.')}</span>
          <button type="button" className="secondary-button compact" onClick={() => listQuery.refetch()}>
            Retry
          </button>
        </div>
      )}

      <section className="panel content-panel">
        <div className="list-toolbar">
          <b>Active dealer carts</b>
          <span className="cart-disclaimer">
            <ShieldCheck size={14} /> Cart selections only
          </span>
        </div>

        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>DEALER</th>
                <th>DEALER ID</th>
                <th>BUSINESS</th>
                <th>UNIQUE PRODUCTS</th>
                <th>TOTAL QUANTITY</th>
                <th>CATEGORIES</th>
                <th>LAST UPDATED</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={COLUMN_COUNT} className="empty-state">
                    Loading dealer cart activity…
                  </td>
                </tr>
              ) : listQuery.isError ? (
                <tr>
                  <td colSpan={COLUMN_COUNT} className="empty-state">
                    Could not load dealer cart activity. Use Retry above.
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={COLUMN_COUNT} className="empty-state">
                    No dealer cart activity yet.
                  </td>
                </tr>
              ) : (
                rows.map((row) => {
                  const d = row.dealer;
                  const key = row.cartId || d._id;
                  return (
                    <tr key={key}>
                      <td>{nullable(d.ownerName ?? d.email)}</td>
                      <td>{nullable(d.dealerId)}</td>
                      <td>{nullable(dealerName(d))}</td>
                      <td>{row.uniqueProductsCount ?? 0}</td>
                      <td>
                        <b>{row.totalQuantity ?? 0}</b>
                      </td>
                      <td>{(row.distinctCategories ?? []).join(' · ') || EMPTY}</td>
                      <td>{formatDateTime(row.cartLastUpdated)}</td>
                      <td>
                        <button
                          type="button"
                          className="text-link"
                          style={{ background: 'none', border: 0, cursor: 'pointer' }}
                          onClick={() => setDetailDealerId(d._id)}
                          aria-label={`View cart details for ${dealerName(d)}`}
                        >
                          View details <ArrowUpRight size={13} />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="table-footer">
          <strong>
            {pagination
              ? `${pagination.total} dealer${pagination.total === 1 ? '' : 's'} · page ${pagination.page} of ${totalPages}`
              : ' '}
          </strong>
          <span style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              Rows
              <select
                value={limit}
                aria-label="Rows per page"
                onChange={(event) => {
                  setLimit(Math.max(1, Number(event.target.value) || DEFAULT_PAGE_SIZE));
                  setPage(1);
                }}
              >
                {[10, 20, 50, 100].map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="secondary-button compact"
              disabled={page <= 1 || isLoading || listQuery.isFetching}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
            >
              Previous
            </button>
            <button
              type="button"
              className="secondary-button compact"
              disabled={page >= totalPages || isLoading || listQuery.isFetching}
              onClick={() => setPage((current) => current + 1)}
            >
              Next
            </button>
          </span>
        </div>
      </section>

      <div className="info-callout">
        <ShieldCheck size={18} />
        <div>
          <b>Current selections, not purchases</b>
          <p>Dealer carts do not represent sales or revenue. Central inventory is not reduced by cart activity.</p>
        </div>
      </div>

      {detailDealerId && <DealerCartDetailModal dealerId={detailDealerId} onClose={() => setDetailDealerId(null)} />}
    </>
  );
}

export default CartActivityView;
