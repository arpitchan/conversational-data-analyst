import { describe, expect, it } from 'vitest';
import type { TableSpec } from '@analyst/shared';
import { formatCellValue, tableToCsv, tableToJson } from './exportHelpers';

describe('exportHelpers', () => {
  const sampleTable: TableSpec = {
    title: 'Branch Rejections',
    columns: [
      { key: 'branch_name', label: 'Branch', format: 'text' },
      { key: 'rejection_rate_pct', label: 'Rejection Rate', format: 'percent' }
    ],
    rows: [
      { branch_name: 'London, Canary Wharf', rejection_rate_pct: 12.5 },
      { branch_name: 'Birmingham "Colmore"', rejection_rate_pct: 34.2 }
    ]
  };

  it('escapes commas and quotes cleanly when serializing CSV', () => {
    const csv = tableToCsv(sampleTable);
    expect(csv).toBe(
      'Branch,Rejection Rate\n"London, Canary Wharf",12.5\n"Birmingham ""Colmore""",34.2'
    );
  });

  it('serializes rows to formatted JSON', () => {
    const json = tableToJson(sampleTable);
    expect(JSON.parse(json)).toEqual(sampleTable.rows);
  });

  it('formats currency, percent, and null values cleanly', () => {
    expect(formatCellValue(125000, 'currency')).toBe('$125,000');
    expect(formatCellValue(23.46, 'percent')).toBe('23.5%');
    expect(formatCellValue(null, 'number')).toBe('—');
  });
});
