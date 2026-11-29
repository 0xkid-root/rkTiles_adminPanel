export const formatMoney = (n: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(n);

export const EMPTY_DATE = '—';

/**
 * Format a date. Accepts `YYYY-MM-DD` or a full ISO timestamp.
 * Returns a fallback for missing/invalid values.
 */
export const formatDate = (s?: string | null, fallback: string = EMPTY_DATE): string => {
  if (!s) return fallback;
  const date = new Date(s.length <= 10 ? `${s}T00:00:00` : s);
  if (Number.isNaN(date.getTime())) return fallback;
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

/** Format a date + time. Returns a fallback for missing/invalid values. */
export const formatDateTime = (s?: string | null, fallback: string = EMPTY_DATE): string => {
  if (!s) return fallback;
  const date = new Date(s);
  if (Number.isNaN(date.getTime())) return fallback;
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};
