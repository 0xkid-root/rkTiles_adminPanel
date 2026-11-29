'use client';

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Modal } from '@/components/admin/admin-extras';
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

function addressLine(
  address: { street?: string | null; city?: string | null; state?: string | null; pincode?: string | null; country?: string | null } | null | undefined
): string {
  if (!address) return EMPTY;
  const parts = [address.street, address.city, address.state, address.pincode, address.country].filter(
    (part): part is string => typeof part === 'string' && part.trim() !== ''
  );
  return parts.length ? parts.join(', ') : EMPTY;
}

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <span>
      {label}
      <strong>{value === null || value === undefined || value === '' ? EMPTY : value}</strong>
    </span>
  );
}

export function DealerCartDetailModal({ dealerId, onClose }: { dealerId: string; onClose: () => void }) {
  const detailQuery = useQuery({
    queryKey: [...CART_ACTIVITY_QUERY_KEY, 'detail', dealerId],
    queryFn: () => dealerCartActivityService.getDealerCartActivity(dealerId),
    enabled: Boolean(dealerId),
  });

  const data = detailQuery.data?.data;
  const d = data?.dealer;
  const items: CartItem[] = data?.items ?? [];
  const categorySummary: CategoryWiseSummary[] = data?.categoryWiseSummary ?? [];

  return (
    <Modal title="Dealer cart details" onClose={onClose} wide>
      <div className="admin-form" style={{ paddingTop: 14 }}>
        {detailQuery.isLoading ? (
          <div className="empty-state" style={{ padding: 30 }}>
            Loading dealer cart…
          </div>
        ) : detailQuery.isError ? (
          <>
            <div className="form-error" role="alert" style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <span style={{ flex: 1 }}>
                {detailQuery.error instanceof ApiError ? detailQuery.error.message : 'Could not load dealer cart details.'}
              </span>
              <button type="button" className="secondary-button compact" onClick={() => detailQuery.refetch()}>
                Retry
              </button>
            </div>
          </>
        ) : !data || !d ? (
          <div className="empty-inline">No dealer cart details available.</div>
        ) : (
          <>
            {/* Dealer information */}
            <section className="panel detail-panel" style={{ marginBottom: 14 }}>
              <h2>Dealer information</h2>
              <div className="profile-card-head">
                <span className="dealer-avatar-large">{(d.businessName || d.name || 'D').slice(0, 1).toUpperCase()}</span>
                <span>
                  <b>{nullable(d.businessName || d.name)}</b>
                  <small>
                    {nullable(d.ownerName)} · {nullable(d.dealerId)}
                  </small>
                </span>
              </div>
              <div className="detail-grid dealer-fields">
                <Field label="Dealer name" value={nullable(d.name ?? d.ownerName)} />
                <Field label="Business name" value={nullable(d.businessName)} />
                <Field label="Dealer ID" value={nullable(d.dealerId)} />
                <Field label="Email" value={nullable(d.email)} />
                <Field label="Mobile" value={nullable(d.mobile)} />
                <Field label="GST number" value={nullable(d.gstNumber)} />
                <Field label="Business type" value={nullable(d.businessType)} />
                <Field label="Address" value={addressLine(d.address)} />
                <span>
                  Approval
                  <span style={{ marginTop: 5, display: 'block' }}>
                    <DealerStatusBadge status={d.approvalStatus ?? null} />
                  </span>
                </span>
                <span>
                  Account
                  <span style={{ marginTop: 5, display: 'block' }}>
                    <DealerStatusBadge status={d.accountStatus ?? null} />
                  </span>
                </span>
                <span>
                  Verification
                  <span style={{ marginTop: 5, display: 'block' }}>
                    <DealerStatusBadge status={d.verificationStatus ?? null} />
                  </span>
                </span>
                <Field label="Account created" value={formatDate(d.createdAt)} />
                <Field label="Approval date" value={formatDate(d.approvedAt)} />
                <Field label="Last login" value={formatDateTime(d.lastLoginAt)} />
              </div>
            </section>

            {/* Cart summary */}
            <section className="panel detail-panel" style={{ marginBottom: 14 }}>
              <h2>Cart summary</h2>
              <div className="cart-summary-cards">
                <div>
                  <strong>{data.uniqueProductsCount ?? 0}</strong>
                  <small>Unique products</small>
                </div>
                <div>
                  <strong>{data.totalQuantity ?? 0}</strong>
                  <small>Total quantity</small>
                </div>
                <div>
                  <strong>{data.distinctCategoriesCount ?? 0}</strong>
                  <small>Categories</small>
                </div>
                <div>
                  <strong>{formatDateTime(data.cartLastUpdated)}</strong>
                  <small>Last cart updated</small>
                </div>
              </div>

              <h3 className="subsection-title">CATEGORY-WISE SUMMARY</h3>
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

            {/* Cart products */}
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
        )}

        <div className="modal-actions">
          <button type="button" className="secondary-button" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </Modal>
  );
}
