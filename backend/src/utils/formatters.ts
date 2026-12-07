import type { ValueFormat } from '@analyst/shared';

export function formatCurrency(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) {
    return `$${(value / 1_000_000).toFixed(2)}M`;
  }
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: abs >= 1000 ? 0 : 2
  }).format(value);
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: Number.isInteger(value) ? 0 : 2
  }).format(value);
}

export function formatPercent(value: number): string {
  return `${value.toFixed(1)}%`;
}

export function formatValue(value: number | string | null, format: ValueFormat): string {
  if (value === null || value === undefined) {
    return '—';
  }
  if (typeof value === 'string') {
    const asNum = Number(value);
    if (!Number.isNaN(asNum) && (format === 'currency' || format === 'number' || format === 'percent')) {
      return formatValue(asNum, format);
    }
    return value;
  }
  switch (format) {
    case 'currency':
      return formatCurrency(value);
    case 'percent':
      return formatPercent(value);
    case 'number':
      return formatNumber(value);
    default:
      return String(value);
  }
}

export function toNumber(value: unknown): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

export function toTitleLabel(columnKey: string): string {
  return columnKey
    .replace(/_/g, ' ')
    .replace(/\bpct\b/gi, '(%)')
    .replace(/\bavg\b/gi, 'Avg')
    .replace(/\bkyc\b/gi, 'KYC')
    .replace(/\bsme\b/gi, 'SME')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}
