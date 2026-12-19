'use client';

import type { Order, OrderStatus } from '@/services/orders';

export const ORDERS_QUERY_KEY = ['orders'] as const;
export const DEFAULT_PAGE_SIZE = 10;
export const MAX_PAGE_SIZE = 100;
export const SEARCH_DEBOUNCE_MS = 350;
export const EMPTY = '—';

export function nullable(value: string | number | null | undefined, fallback: string = EMPTY): string {
  if (value === null || value === undefined) return fallback;
  if (typeof value === 'string' && value.trim() === '') return fallback;
  return String(value);
}

export function labelize(value: string | null | undefined, fallback: string = EMPTY): string {
  if (!value) return fallback;
  return value
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');
}

export function orderStatusLabel(status: OrderStatus | string | null | undefined): string {
  if (!status) return EMPTY;
  return labelize(status);
}

export function orderDealerName(order: Order): string {
  const dealer = order.dealer;
  if (!dealer || typeof dealer === 'string') return 'Unknown dealer';
  return dealer.businessName || dealer.ownerName || dealer.name || dealer.email || 'Unnamed dealer';
}

export function orderDealerId(order: Order): string | null {
  const dealer = order.dealer;
  if (!dealer || typeof dealer === 'string') return null;
  return dealer.dealerId ?? null;
}

export function orderProductImage(product: Order['items'][number]['product']): string {
  if (!product || typeof product === 'string') return '/placeholder.svg';
  const images = Array.isArray(product.images) ? product.images : [];
  const first = images.find((src): src is string => typeof src === 'string' && src.trim().length > 0);
  return first || '/placeholder.svg';
}

export function orderProductCategory(product: Order['items'][number]['product']): string {
  if (!product || typeof product === 'string') return '—';
  const category = product.category;
  if (!category) return '—';
  if (typeof category === 'string') return category;
  return category.name || '—';
}
