import React from 'react';

interface StatusBadgeProps {
  value: string;
}

export function StatusBadge({ value }: StatusBadgeProps) {
  const normalized = (value || '').toLowerCase();

  const positive = new Set([
    'approved',
    'in stock',
    'active',
    'published',
    'completed',
    'confirmed',
    'sent',
  ]);
  const warning = new Set([
    'pending',
    'low stock',
    'processing',
    'not_sent',
    'not sent',
  ]);
  const negative = new Set([
    'rejected',
    'out of stock',
    'inactive',
    'unpublished',
    'cancelled',
    'failed',
    'suspended',
  ]);

  const style = positive.has(normalized)
    ? 'positive'
    : warning.has(normalized)
    ? 'warning'
    : negative.has(normalized)
    ? 'negative'
    : 'neutral';

  return (
    <span className={`status ${style}`}>
      <i />
      {value}
    </span>
  );
}
