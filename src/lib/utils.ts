import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatNumber(n: number | string | null | undefined): string {
  const num = Number(n ?? 0);
  if (!Number.isFinite(num)) return '0';
  return new Intl.NumberFormat('en-US').format(num);
}

export function formatUsd(amount: number | string | null | undefined): string {
  const num = Number(amount ?? 0);
  if (!Number.isFinite(num)) return '$0.00';
  if (num > 0 && num < 0.01) {
    return `$${num.toFixed(4)}`;
  }
  return `$${num.toFixed(2)}`;
}

export function formatRelativeDate(iso: string | Date | null | undefined): string {
  if (!iso) return 'Never';
  const date = typeof iso === 'string' ? new Date(iso) : iso;
  if (Number.isNaN(date.getTime())) return 'Unknown';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function statusBadgeLabel(status: string): string {
  switch (status) {
    case 'tested':
      return 'Tested';
    case 'needs-review':
      return 'Needs Review';
    case 'generating':
      return 'Generating';
    case 'failed':
      return 'Retry Queued';
    case 'pending':
    default:
      return 'Queued';
  }
}
