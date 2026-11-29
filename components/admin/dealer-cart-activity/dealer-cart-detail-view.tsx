'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, ClipboardList, Clock, Package, Tag } from 'lucide-react';
import { PageHeading } from '@/components/admin/layout/page-heading';
import { StatCard } from '@/components/admin/shared/stat-card';
import { ProductPhoto } from '@/components/admin/shared/product-photo';
import { DealerStatusBadge } from '@/components/admin/dealers/dealer-shared';
import { formatDate, formatDateTime, formatMoney } from '@/components/admin/shared/formatters';
import { ApiError } from '@/lib/http';
import {
  dealerCartActivityService,
  type CartItem,
  type CartProduct,
  type CategoryWiseSummary,
} from '@/services/dealer-cart-activity';
import { CART_ACTIVITY_QUERY_KEY } from './constants';

const LISTING_HREF = '/admin/dealer-cart-activity';
const EMPTY = '—';
const FALLBACK_IMAGE = '/placeholder.svg';

function nullable(value: string | number | null | undefined, fallback: string = EMPTY): string {
  if (value === null || value === undefined) return fallback;
  if (typeof value === 'string' && value.trim() === '') return fallback;
  return String(value);
}

function productCategory(p: CartProduct): string {
  if (p.category && typeof p.category === 'object') return p.category.name || 'Uncategorized';
  return 'Uncategorized';
}

function productImage(p: CartProduct): string {
  return (Array.isArray(p.images) && p.images.find((src): src is string => typeof src === 'string' && src.length > 0)) || FALLBACK_IMAGE;
}

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <span>
      {label}
      <strong>{value === null || value === undefined || value === '' ? EMPTY : value}</strong>
    </span>
  );
}

function Breadcrumb() {
  return (
    <nav className="crumb" aria-label="Breadcrumb" style={{ marginBottom: 12, flexWrap: 'wrap' }}>
      <span>RK Tiles</span>
      <ChevronRight size={13} />
      <Link href={LISTING_HREF} style={{ color: 'inherit' }}>
        Dealer Cart Activity
      </Link>
      <ChevronRight size={13} />
      <strong>Dealer Details</strong>
    </nav>
  );
}

function BackLink() {
  return (
    <Link href={LISTING_HREF} className="back-link">
      <ChevronLeft size={16} /> Back to Dealer Cart Activity
    </Link>
  );
}

export function DealerCartDetailView({ dealerId }: { dealerId: string }) {
  const detailQuery = useQuery({
    queryKey: [...CART_ACTIVITY_QUERY_KEY, 'detail', dealerId],
    queryFn: () => dealerCartActivityService.getDealerCartActivity(dealerId),
    enabled: Boolean(dealerId),
  });

  const data = detailQuery.data?.data;
  const d = data?.dealer;
  const items: CartItem[] = data?.items ?? [];
  const categorySummary: CategoryWiseSummary[] = data?.categoryWiseSummary ?? [];

  if (detailQuery.isLoading) {
    return (
      <>
        <Breadcrumb />
        <BackLink />
        <section className="panel content-panel empty-state" style={{ padding: 40 }}>
          Loading dealer cart details…
        </section>
      </>
    );
  }

  if (detailQuery.isError) {
    return (
      <>
        <Breadcrumb />
        <BackLink />
        <PageHeading
          eyebrow="RK TILES ADMIN"
          title="Dealer Cart Details"
          description={detailQuery.error instanceof ApiError ? detailQuery.error.message : 'Could not load dealer cart details.'}
        />
        <div className="form-error" role="alert" style={{ marginBottom: 16, display: 'flex', gap: 10, alignItems: 'center' }}>
          <span style={{ flex: 1 }}>
            {detailQuery.error instanceof ApiError ? detailQuery.error.message : 'Could not load dealer cart details.'}
          </span>
          <button type="button" className="secondary-button compact" onClick={() => detailQuery.refetch()}>
            Retry
          </button>
        </div>
        <Link className="text-link" href={LISTING_HREF}>
          Back to Dealer Cart Activity
        </Link>
      </>
    );
  }

  if (!data || !d) {
    return (
      <>
        <Breadcrumb />
        <BackLink />
        <PageHeading eyebrow="RK TILES ADMIN" title="Dealer Cart Details" description="No dealer cart details available." />
        <section className="panel content-panel empty-state" style={{ padding: 40 }}>
          No dealer cart details available.
        </section>
        <Link className="text-link" href={LISTING_HREF} style={{ marginTop: 12 }}>
          Back to Dealer Cart Activity
        </Link>
      </>
    );
  }

  const address = d.address ?? null;
  const businessName = d.businessName || d.name || 'Unnamed dealer';

  return (
    <>
      <Breadcrumb />
      <BackLink />

      {/* Heading + Dealer ID + status badges */}
      <PageHeading
        eyebrow="RK TILES ADMIN"
        title={businessName}
        description={`Dealer ID: ${d.dealerId ? d.dealerId : EMPTY} · Cart selections only, not orders or sales.`}
        action={
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <DealerStatusBadge status={d.approvalStatus ?? null} />
            <DealerStatusBadge status={d.accountStatus ?? null} />
            <DealerStatusBadge status={d.verificationStatus ?? null} />
          </div>
        }
      />

      {/* 3. Dealer Information */}
      <section className="panel detail-panel" style={{ marginBottom: 15 }}>
        <h2>Dealer information</h2>
        <div className="profile-card-head">
          <span className="dealer-avatar-large">{businessName.slice(0, 1).toUpperCase()}</span>
          <span>
            <b>{businessName}</b>
            <small>
              {nullable(d.ownerName ?? d.name)} · {nullable(d.dealerId)}
            </small>
          </span>
        </div>
        <div className="detail-grid dealer-fields">
          <Field label="Dealer / owner name" value={nullable(d.ownerName ?? d.name)} />
          <Field label="Business name" value={nullable(d.businessName)} />
          <Field label="Dealer ID" value={nullable(d.dealerId)} />
          <Field label="Email" value={nullable(d.email)} />
          <Field label="Mobile" value={nullable(d.mobile)} />
          <Field label="GST number" value={nullable(d.gstNumber)} />
          <Field label="Business type" value={nullable(d.businessType)} />
          <Field label="Approval status" value={<DealerStatusBadge status={d.approvalStatus ?? null} />} />
          <Field label="Account status" value={<DealerStatusBadge status={d.accountStatus ?? null} />} />
          <Field label="Verification status" value={<DealerStatusBadge status={d.verificationStatus ?? null} />} />
          <Field label="Account creation date" value={formatDate(d.createdAt)} />
          <Field label="Approval date" value={formatDate(d.approvedAt)} />
          <Field label="Last login date" value={formatDateTime(d.lastLoginAt)} />
        </div>

        <h3 className="subsection-title">ADDRESS</h3>
        <div className="detail-grid dealer-fields">
          <Field label="Street address" value={nullable(address?.street)} />
          <Field label="City" value={nullable(address?.city)} />
          <Field label="State" value={nullable(address?.state)} />
          <Field label="Pincode" value={nullable(address?.pincode)} />
          <Field label="Country" value={nullable(address?.country)} />
        </div>
      </section>

      {/* 4. Cart Summary */}
      <div className="stats-grid dealer-cart-stats" style={{ marginBottom: 15 }}>
        <StatCard label="Unique products" value={data.uniqueProductsCount ?? 0} detail="Distinct products in cart" icon={Package} />
        <StatCard label="Total quantity" value={data.totalQuantity ?? 0} detail="Combined quantities" icon={ClipboardList} tone="green" />
        <StatCard label="Distinct categories" value={data.distinctCategoriesCount ?? 0} detail="Categories represented" icon={Tag} tone="amber" />
        <StatCard label="Last cart activity" value={formatDateTime(data.cartLastUpdated)} detail="Most recent update" icon={Clock} tone="sand" />
      </div>

      {/* 5. Category-wise Summary */}
      <section className="panel detail-panel" style={{ marginBottom: 15 }}>
        <h2>Category-wise summary</h2>
        {categorySummary.length === 0 ? (
          <div className="empty-inline">No category breakdown.</div>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>CATEGORY</th>
                  <th>UNIQUE PRODUCTS</th>
                  <th>TOTAL QUANTITY</th>
                </tr>
              </thead>
              <tbody>
                {categorySummary.map((c, i) => (
                  <tr key={`${c.category ?? 'cat'}-${i}`}>
                    <td>{nullable(c.category, 'Uncategorized')}</td>
                    <td>{c.count ?? 0}</td>
                    <td>
                      <b>{c.totalQuantity ?? 0}</b>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 6. Cart Products */}
      <section className="panel detail-panel">
        <h2>Cart products</h2>
        {items.length === 0 ? (
          <div className="empty-inline">This dealer has no cart items.</div>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>PRODUCT</th>
                  <th>SKU</th>
                  <th>CATEGORY</th>
                  <th>SIZE</th>
                  <th>FINISH</th>
                  <th>SURFACE</th>
                  <th>COLOR</th>
                  <th>PRICE</th>
                  <th>QUANTITY</th>
                  <th>ADDED</th>
                  <th>UPDATED</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item, i) => {
                  const p = item.product;
                  return (
                    <tr key={item._id || p._id || i}>
                      <td>
                        <div className="product-cell">
                          <ProductPhoto src={productImage(p)} name={p.name || 'Product'} />
                          <span>
                            <strong>{nullable(p.name)}</strong>
                          </span>
                        </div>
                      </td>
                      <td>{nullable(p.SKU)}</td>
                      <td>{productCategory(p)}</td>
                      <td>{nullable(p.size)}</td>
                      <td>{nullable(p.finish)}</td>
                      <td>{nullable(p.surface)}</td>
                      <td>{nullable(p.color)}</td>
                      <td>{p.price === null || p.price === undefined ? EMPTY : formatMoney(p.price)}</td>
                      <td>
                        <b>{item.quantity ?? 0}</b>
                      </td>
                      <td>{formatDate(item.addedAt)}</td>
                      <td>{formatDateTime(item.updatedAt)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

export default DealerCartDetailView;
