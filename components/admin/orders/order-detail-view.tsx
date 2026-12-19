'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeading } from '@/components/admin/layout/page-heading';
import { StatusBadge } from '@/components/admin/shared/status-badge';
import { ProductPhoto } from '@/components/admin/shared/product-photo';
import { Modal } from '@/components/admin/admin-extras';
import { AdminRefreshButton } from '@/components/admin/shared/AdminRefreshButton';
import { formatDate, formatDateTime, formatMoney } from '@/components/admin/shared/formatters';
import { ApiError } from '@/lib/http';
import {
  orderService,
  ORDER_STATUS_TRANSITIONS,
  ADMIN_CANCELLABLE_STATUSES,
  type OrderStatus,
} from '@/services/orders';
import {
  ORDERS_QUERY_KEY,
  nullable,
  orderDealerName,
  orderDealerId,
  orderProductCategory,
  orderProductImage,
  orderStatusLabel,
} from './order-shared';

const EMPTY = '-';

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <span>
      {label}
      <strong>{value === null || value === undefined || value === '' ? EMPTY : value}</strong>
    </span>
  );
}

function actorName(actor: unknown): string {
  if (!actor) return EMPTY;
  if (typeof actor === 'string') return actor;
  if (typeof actor === 'object' && actor && 'name' in actor) {
    const name = (actor as { name?: string | null; email?: string | null }).name;
    const email = (actor as { name?: string | null; email?: string | null }).email;
    return name || email || EMPTY;
  }
  return EMPTY;
}

export function OrderDetailView({ id }: { id: string }) {
  const queryClient = useQueryClient();
  const [statusOpen, setStatusOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [nextStatus, setNextStatus] = useState<OrderStatus | ''>('');
  const [cancelReason, setCancelReason] = useState('');
  const [actionError, setActionError] = useState('');

  const detailQuery = useQuery({
    queryKey: [...ORDERS_QUERY_KEY, 'detail', id],
    queryFn: () => orderService.getOrder(id),
    enabled: Boolean(id),
  });

  const invalidateAfterMutation = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: [...ORDERS_QUERY_KEY] }),
      queryClient.invalidateQueries({ queryKey: ['inventory'] }),
      queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
      queryClient.invalidateQueries({ queryKey: ['products'] }),
    ]);
  };

  const statusMutation = useMutation({
    mutationFn: (status: OrderStatus) => orderService.updateStatus(id, { status }),
    onSuccess: async (res) => {
      await invalidateAfterMutation();
      setStatusOpen(false);
      setActionError('');
      toast.success(res?.message || 'Order status updated');
    },
    onError: (err: unknown) => {
      const message = err instanceof ApiError ? err.message : 'Could not update order status';
      setActionError(message);
      toast.error(message);
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (reason: string) => orderService.cancelOrder(id, reason ? { reason } : {}),
    onSuccess: async (res) => {
      await invalidateAfterMutation();
      setCancelOpen(false);
      setCancelReason('');
      setActionError('');
      toast.success(res?.message || 'Order cancelled successfully');
    },
    onError: (err: unknown) => {
      const message = err instanceof ApiError ? err.message : 'Could not cancel order';
      setActionError(message);
      toast.error(message);
    },
  });

  const order = detailQuery.data?.data;
  const dealer = order && typeof order.dealer === 'object' ? order.dealer : null;
  const currentStatus = order?.status ?? null;
  const allowedTransitions = currentStatus ? ORDER_STATUS_TRANSITIONS[currentStatus] : [];
  const canCancel = currentStatus ? ADMIN_CANCELLABLE_STATUSES.includes(currentStatus) : false;

  const openStatusModal = () => {
    setActionError('');
    setNextStatus(allowedTransitions[0] ?? '');
    setStatusOpen(true);
  };

  const openCancelModal = () => {
    setActionError('');
    setCancelReason('');
    setCancelOpen(true);
  };

  return (
    <>
      <Link href="/admin/orders" className="back-link">
        <ChevronLeft size={16} /> Back to orders
      </Link>

      <PageHeading
        eyebrow="RK TILES ADMIN"
        title={order?.orderNumber || 'Order details'}
        description="Review dealer order details and manage fulfillment status."
        action={
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <AdminRefreshButton queryKeys={[[...ORDERS_QUERY_KEY, 'detail', id], [...ORDERS_QUERY_KEY]]} />
            {order && (
              <>
                <button
                  type="button"
                  className="secondary-button"
                  onClick={openStatusModal}
                  disabled={allowedTransitions.length === 0 || statusMutation.isPending || cancelMutation.isPending}
                >
                  Update status
                </button>
                <button
                  type="button"
                  className="secondary-button"
                  onClick={openCancelModal}
                  disabled={!canCancel || statusMutation.isPending || cancelMutation.isPending}
                >
                  Cancel order
                </button>
              </>
            )}
          </div>
        }
      />

      {detailQuery.isError && (
        <div className="form-error" role="alert" style={{ marginBottom: 16, display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ flex: 1 }}>
            {detailQuery.error instanceof ApiError ? detailQuery.error.message : 'Could not load order details.'}
          </span>
          <button type="button" className="secondary-button compact" onClick={() => detailQuery.refetch()}>
            Retry
          </button>
        </div>
      )}

      {detailQuery.isLoading ? (
        <section className="panel content-panel" style={{ padding: 18 }}>
          Loading order details-
        </section>
      ) : !order ? (
        <section className="panel content-panel" style={{ padding: 18 }}>
          Order not found.
        </section>
      ) : (
        <>
          <div className="dealer-detail-grid">
            <section className="panel detail-panel">
              <div className="panel-heading">
                <div>
                  <h2>Order information</h2>
                  <p>Confirmed dealer order details.</p>
                </div>
                <StatusBadge value={orderStatusLabel(order.status)} />
              </div>
              <div className="detail-grid">
                <Field label="Order number" value={nullable(order.orderNumber)} />
                <Field label="Order date" value={formatDateTime(order.orderDate ?? order.createdAt)} />
                <Field label="Current status" value={orderStatusLabel(order.status)} />
                <Field label="Total products" value={String(order.items?.length ?? 0)} />
                <Field label="Total quantity" value={String(order.totalQuantity ?? 0)} />
                <Field label="Grand total" value={formatMoney(order.totalAmount ?? 0)} />
              </div>
            </section>

            <section className="panel detail-panel">
              <div className="panel-heading">
                <div>
                  <h2>Dealer information</h2>
                  <p>Dealer who submitted this order.</p>
                </div>
              </div>
              <div className="detail-grid">
                <Field label="Business name" value={nullable(dealer?.businessName)} />
                <Field label="Owner name" value={nullable(dealer?.ownerName ?? dealer?.name)} />
                <Field label="Dealer ID" value={nullable(dealer?.dealerId ?? orderDealerId(order))} />
                <Field label="Email" value={nullable(dealer?.email)} />
                <Field label="Mobile" value={nullable(dealer?.mobile)} />
              </div>
            </section>
          </div>

          <section className="panel content-panel" style={{ marginTop: 15 }}>
            <div className="list-toolbar">
              <strong>Ordered products</strong>
              <span style={{ color: '#6c6f68', fontSize: 12 }}>
                {order.items?.length ?? 0} item{(order.items?.length ?? 0) === 1 ? '' : 's'}
              </span>
            </div>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>PRODUCT</th>
                    <th>SKU</th>
                    <th>CATEGORY</th>
                    <th>QTY</th>
                    <th>UNIT PRICE</th>
                    <th>LINE TOTAL</th>
                  </tr>
                </thead>
                <tbody>
                  {(order.items || []).length === 0 ? (
                    <tr>
                      <td colSpan={6}>No order items.</td>
                    </tr>
                  ) : (
                    order.items.map((item, index) => (
                      <tr key={item._id || `${item.productName}-${index}`}>
                        <td>
                          <div className="product-cell">
                            <ProductPhoto src={orderProductImage(item.product)} name={item.productName} />
                            <span>
                              <strong>{nullable(item.productName)}</strong>
                              <small>
                                {typeof item.product === 'object' && item.product
                                  ? [item.product.size, item.product.finish].filter(Boolean).join(' - ') || '-'
                                  : '-'}
                              </small>
                            </span>
                          </div>
                        </td>
                        <td>{nullable(item.sku)}</td>
                        <td>{orderProductCategory(item.product)}</td>
                        <td>
                          <b>{item.quantity ?? 0}</b>
                        </td>
                        <td>{formatMoney(item.unitPrice ?? 0)}</td>
                        <td>{formatMoney(item.lineTotal ?? 0)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <div className="dealer-detail-grid" style={{ marginTop: 15 }}>
            <section className="panel detail-panel">
              <div className="panel-heading">
                <div>
                  <h2>Order totals</h2>
                  <p>Summary of ordered quantities and amount.</p>
                </div>
              </div>
              <div className="detail-grid">
                <Field label="Total quantity" value={String(order.totalQuantity ?? 0)} />
                <Field label="Grand total" value={formatMoney(order.totalAmount ?? 0)} />
              </div>
            </section>

            <section className="panel detail-panel">
              <div className="panel-heading">
                <div>
                  <h2>Cancellation details</h2>
                  <p>Shown when an order is cancelled.</p>
                </div>
              </div>
              {order.status === 'CANCELLED' || order.cancelledAt || order.cancellationReason ? (
                <div className="detail-grid">
                  <Field label="Cancelled by" value={actorName(order.cancelledBy)} />
                  <Field label="Cancelled by role" value={nullable(order.cancelledByRole)} />
                  <Field label="Cancelled at" value={formatDateTime(order.cancelledAt)} />
                  <Field label="Inventory restored at" value={formatDateTime(order.inventoryRestoredAt)} />
                  <Field label="Reason" value={nullable(order.cancellationReason)} />
                </div>
              ) : (
                <p style={{ margin: 0, color: '#6c6f68', fontSize: 13 }}>This order has not been cancelled.</p>
              )}
            </section>
          </div>

          <p className="inventory-note" style={{ marginTop: 15 }}>
            Stock is managed by the backend. Cancelling an eligible order restores stock and creates inventory history automatically.
          </p>
        </>
      )}

      {statusOpen && order && (
        <Modal title="Update order status" onClose={() => !statusMutation.isPending && setStatusOpen(false)}>
          <div className="admin-form">
            <div className="adjust-product">
              <span>
                <b>{order.orderNumber}</b>
                <small>
                  Current status: {orderStatusLabel(order.status)}
                </small>
              </span>
            </div>
            <label>
              New status
              <select
                value={nextStatus}
                onChange={(event) => setNextStatus(event.target.value as OrderStatus)}
                disabled={statusMutation.isPending}
              >
                {allowedTransitions.length === 0 ? (
                  <option value="">No valid transitions</option>
                ) : (
                  allowedTransitions.map((value) => (
                    <option key={value} value={value}>
                      {orderStatusLabel(value)}
                    </option>
                  ))
                )}
              </select>
            </label>
            {actionError && (
              <div className="form-error" role="alert">
                {actionError}
              </div>
            )}
            <div className="modal-actions">
              <button type="button" className="secondary-button" onClick={() => setStatusOpen(false)} disabled={statusMutation.isPending}>
                Cancel
              </button>
              <button
                type="button"
                className="primary-button"
                disabled={!nextStatus || statusMutation.isPending}
                onClick={() => {
                  if (!nextStatus || statusMutation.isPending) return;
                  setActionError('');
                  statusMutation.mutate(nextStatus);
                }}
              >
                {statusMutation.isPending ? 'Updating-' : 'Confirm update'}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {cancelOpen && order && (
        <Modal title="Cancel order" onClose={() => !cancelMutation.isPending && setCancelOpen(false)}>
          <div className="admin-form">
            <div className="adjust-product">
              <span>
                <b>{order.orderNumber}</b>
                <small>Cancellation will restore stock automatically if the backend allows it.</small>
              </span>
            </div>
            <label>
              Cancellation reason (optional)
              <textarea
                rows={3}
                value={cancelReason}
                disabled={cancelMutation.isPending}
                onChange={(event) => setCancelReason(event.target.value)}
                placeholder="Reason for cancellation"
              />
            </label>
            {actionError && (
              <div className="form-error" role="alert">
                {actionError}
              </div>
            )}
            <div className="modal-actions">
              <button type="button" className="secondary-button" onClick={() => setCancelOpen(false)} disabled={cancelMutation.isPending}>
                Keep order
              </button>
              <button
                type="button"
                className="primary-button"
                disabled={cancelMutation.isPending}
                onClick={() => {
                  if (cancelMutation.isPending) return;
                  setActionError('');
                  cancelMutation.mutate(cancelReason.trim());
                }}
              >
                {cancelMutation.isPending ? 'Cancelling-' : 'Confirm cancellation'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}

export default OrderDetailView;
