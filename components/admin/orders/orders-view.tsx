'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, CircleSlash, ClipboardList, Search } from 'lucide-react';
import { PageHeading } from '@/components/admin/layout/page-heading';
import { StatusBadge } from '@/components/admin/shared/status-badge';
import { formatDate, formatMoney } from '@/components/admin/shared/formatters';
import { AdminRefreshButton } from '@/components/admin/shared/AdminRefreshButton';
import { ApiError } from '@/lib/http';
import {
  orderService,
  ORDER_STATUSES,
  type Order,
  type OrderSort,
  type OrderStatus,
} from '@/services/orders';
import {
  ORDERS_QUERY_KEY,
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  SEARCH_DEBOUNCE_MS,
  labelize,
  nullable,
  orderDealerName,
  orderStatusLabel,
} from './order-shared';

const COLUMN_COUNT = 8;

function toIsoBoundary(value: string, endOfDay: boolean): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  const date = new Date(`${trimmed}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}`);
  if (Number.isNaN(date.getTime())) return undefined;
  return date.toISOString();
}

export function OrdersView() {
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [dealerIdInput, setDealerIdInput] = useState('');
  const [dealerId, setDealerId] = useState('');
  const [status, setStatus] = useState<OrderStatus | ''>('');
  const [sort, setSort] = useState<OrderSort | ''>('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(DEFAULT_PAGE_SIZE);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setDealerId(dealerIdInput.trim());
      setPage(1);
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [searchInput, dealerIdInput]);

  const queryParams = {
    page,
    limit,
    search: search || undefined,
    dealerId: dealerId || undefined,
    status: status || undefined,
    fromDate: toIsoBoundary(fromDate, false),
    toDate: toIsoBoundary(toDate, true),
    sort: sort || undefined,
  };

  const listQuery = useQuery({
    queryKey: [...ORDERS_QUERY_KEY, 'list', queryParams],
    queryFn: () => orderService.getOrders(queryParams),
    placeholderData: (previous) => previous,
  });

  const rows = listQuery.data?.data ?? [];
  const pagination = listQuery.data?.pagination;
  const totalPages = Math.max(1, pagination?.totalPages ?? 1);
  const total = pagination?.total ?? 0;
  const isLoading = listQuery.isLoading;
  const hasFilters = Boolean(
    searchInput.trim() || dealerIdInput.trim() || search || dealerId || status || sort || fromDate || toDate
  );

  return (
    <>
      <PageHeading
        eyebrow="RK TILES ADMIN"
        title="Orders"
        description="View confirmed dealer orders and manage fulfillment status."
        action={
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <AdminRefreshButton queryKeys={[[...ORDERS_QUERY_KEY], ['inventory'], ['dashboard']]} />
            <span className="status neutral" style={{ height: 30 }}>
              <i />
              {listQuery.isFetching ? 'Refreshing…' : `${total} order${total === 1 ? '' : 's'}`}
            </span>
          </div>
        }
      />

      {listQuery.isError && (
        <div className="form-error" role="alert" style={{ marginBottom: 16, display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ flex: 1 }}>
            {listQuery.error instanceof ApiError ? listQuery.error.message : 'Could not load orders.'}
          </span>
          <button type="button" className="secondary-button compact" onClick={() => listQuery.refetch()}>
            Retry
          </button>
        </div>
      )}

      <section className="panel content-panel">
        <div className="list-toolbar product-toolbar">
          <label className="inline-search wide-search">
            <Search size={15} />
            <input
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search order number, dealer, email or dealer ID"
              aria-label="Search orders"
            />
          </label>

          <select
            value={status}
            aria-label="Filter by order status"
            onChange={(event) => {
              setStatus(event.target.value as OrderStatus | '');
              setPage(1);
            }}
          >
            <option value="">All statuses</option>
            {ORDER_STATUSES.map((value) => (
              <option key={value} value={value}>
                {orderStatusLabel(value)}
              </option>
            ))}
          </select>

          <label className="inline-search">
            <ClipboardList size={15} />
            <input
              value={dealerIdInput}
              onChange={(event) => setDealerIdInput(event.target.value)}
              placeholder="Dealer ID / code"
              aria-label="Filter by dealer ID"
            />
          </label>

          <label className="inline-search">
            <input
              type="date"
              value={fromDate}
              aria-label="From date"
              onChange={(event) => {
                setFromDate(event.target.value);
                setPage(1);
              }}
            />
          </label>
          <label className="inline-search">
            <input
              type="date"
              value={toDate}
              aria-label="To date"
              onChange={(event) => {
                setToDate(event.target.value);
                setPage(1);
              }}
            />
          </label>

          <select
            value={sort}
            aria-label="Sort orders"
            onChange={(event) => {
              setSort(event.target.value as OrderSort | '');
              setPage(1);
            }}
          >
            <option value="">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="amount_desc">Amount high to low</option>
            <option value="amount_asc">Amount low to high</option>
            <option value="status">Status</option>
          </select>

          {hasFilters && (
            <button
              type="button"
              className="secondary-button compact"
              onClick={() => {
                setSearchInput('');
                setSearch('');
                setDealerIdInput('');
                setDealerId('');
                setStatus('');
                setSort('');
                setFromDate('');
                setToDate('');
                setPage(1);
              }}
            >
              <CircleSlash size={13} /> Clear
            </button>
          )}
        </div>

        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>ORDER</th>
                <th>DEALER</th>
                <th>ORDER DATE</th>
                <th>PRODUCTS</th>
                <th>TOTAL QTY</th>
                <th>TOTAL AMOUNT</th>
                <th>STATUS</th>
                <th>ACTION</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={COLUMN_COUNT} className="empty-state">
                    Loading orders…
                  </td>
                </tr>
              ) : listQuery.isError ? (
                <tr>
                  <td colSpan={COLUMN_COUNT} className="empty-state">
                    Could not load orders. Use Retry above.
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={COLUMN_COUNT} className="empty-state">
                    {hasFilters ? 'No orders match this search or filter.' : 'No dealer orders found.'}
                  </td>
                </tr>
              ) : (
                rows.map((order: Order) => (
                  <tr key={order._id}>
                    <td>
                      <Link href={`/admin/orders/${order._id}`} className="table-business">
                        {nullable(order.orderNumber)} <ChevronRight size={14} />
                      </Link>
                    </td>
                    <td>
                      {orderDealerName(order)}
                      <small className="cell-sub">
                        {typeof order.dealer === 'object' && order.dealer ? nullable(order.dealer.dealerId) : '—'}
                      </small>
                    </td>
                    <td>{formatDate(order.orderDate ?? order.createdAt)}</td>
                    <td>{order.items?.length ?? 0}</td>
                    <td>
                      <b>{order.totalQuantity ?? 0}</b>
                    </td>
                    <td>{formatMoney(order.totalAmount ?? 0)}</td>
                    <td>
                      <StatusBadge value={orderStatusLabel(order.status)} />
                    </td>
                    <td>
                      <Link
                        href={`/admin/orders/${order._id}`}
                        className="secondary-button compact"
                        aria-label={`View ${order.orderNumber}`}
                      >
                        View details
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="table-footer">
          <strong>
            {pagination
              ? `${pagination.total} order${pagination.total === 1 ? '' : 's'} · page ${pagination.page} of ${totalPages}`
              : ' '}
          </strong>
          <span style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              Rows
              <select
                value={limit}
                aria-label="Rows per page"
                onChange={(event) => {
                  setLimit(Math.min(MAX_PAGE_SIZE, Math.max(1, Number(event.target.value) || DEFAULT_PAGE_SIZE)));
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

      <p className="inventory-note">
        Dealer cart selections are not orders. Only orders submitted by dealers appear here.
      </p>
    </>
  );
}

export default OrdersView;
