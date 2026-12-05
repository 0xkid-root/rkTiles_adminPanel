'use client';

import React, { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useQueryClient, type QueryKey } from '@tanstack/react-query';
import { toast } from 'sonner';

interface AdminRefreshButtonProps {
  /** Specific React Query keys/prefixes to invalidate. NOT a global refresh-all. */
  queryKeys: readonly (readonly unknown[])[];
  /** Visible label when idle. */
  label?: string;
  /** Visible label while refreshing. */
  refreshingLabel?: string;
  /** Button class. Defaults to existing secondary-button styling. */
  className?: string;
  /** Optional extra callback after invalidation. */
  onRefresh?: () => void | Promise<void>;
  /** Optional toast on refresh error. Page-level error state still applies. */
  showErrorToast?: boolean;
}

function errorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === 'string' && err) return err;
  if (err && typeof err === 'object' && 'message' in err && typeof (err as { message?: unknown }).message === 'string') {
    return (err as { message: string }).message || fallback;
  }
  return fallback;
}

/**
 * Reusable per-page manual refresh.
 * - Uses React Query invalidation/refetching (no window.location.reload).
 * - Showing a loading state driven by THIS component's own refresh state only;
 *   unrelated application-wide requests do NOT disable this button.
 * - Prevents repeated clicks while refreshing.
 * - Invalidates ONLY the provided keys (no global refresh-all, no unrelated pages).
 * - Reliable refetch-error detection: TanStack Query v5 `invalidateQueries()` resolves
 *   (does not reject) on background refetch failure, so after awaiting we inspect
 *   `queryClient.getQueryCache().findAll(...)` for active queries with `state.status==='error'`.
 *   `try/catch` is kept for unexpected rejections. Cached data is preserved; page-level
 *   `isError` + Retry still applies. `toast.error` on refresh failure.
 * - Does not reset any page-local UI state; does not remount forms; does not clear unsaved edits.
 * - Does not replace existing data with fake data.
 */
export function AdminRefreshButton({
  queryKeys,
  label = 'Refresh',
  refreshingLabel = 'Refreshing…',
  className = 'secondary-button',
  onRefresh,
  showErrorToast = true,
}: AdminRefreshButtonProps) {
  const queryClient = useQueryClient();
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Loading state is scoped to this component's own refresh, not application-wide `useIsFetching()`.
  const busy = isRefreshing;

  const handleClick = async () => {
    if (busy) return; // prevent repeated clicks / concurrent refreshes
    setIsRefreshing(true);
    try {
      // React Query marks stale + refetches ACTIVE observers for these keys only.
      // Awaited; concurrent same-key fetches are deduped by React Query. No duplicate unrelated calls.
      // NOTE (TanStack Query v5): `invalidateQueries()` returns Promise<void> and
      // RESOLVES even when a background refetch fails; errors are stored on query state.
      const perKey = await Promise.all(
        queryKeys.map(async (rawKey) => {
          const key = rawKey as QueryKey;
          await queryClient.invalidateQueries({ queryKey: key });

          const matches = queryClient.getQueryCache().findAll({ queryKey: key });
          const activeErrors = matches.filter((q) => q.isActive() && q.state.status === 'error');
          const firstError = activeErrors[0]?.state.error;
          return { errored: activeErrors.length > 0, error: firstError };
        })
      );

      const failed = perKey.filter((r) => r.errored);
      if (failed.length > 0 && showErrorToast) {
        const detail = errorMessage(failed[0]?.error, 'Refresh failed. Please retry.');
        toast.error(detail);
      }

      if (onRefresh) await onRefresh();
    } catch (err: any) {
      // Unexpected rejection OR onRefresh error; existing cached data NOT replaced with fake data.
      if (showErrorToast) {
        toast.error(errorMessage(err, 'Refresh failed. Please retry.'));
      }
    } finally {
      setIsRefreshing(false);
    }
  };

  return (
    <button
      type="button"
      className={className}
      onClick={handleClick}
      disabled={busy}
      aria-label={label}
      aria-busy={busy}
      title={busy ? refreshingLabel : label}
    >
      <RefreshCw size={15} className={busy ? 'spin' : undefined} />
      {busy ? refreshingLabel : label}
    </button>
  );
}

export default AdminRefreshButton;
