import { useMemo, useState } from 'react';
import { ArrowUpDown, Copy, FileSpreadsheet, Braces } from 'lucide-react';
import type { TableSpec } from '@analyst/shared';
import { formatCellValue, tableToCsv, tableToJson } from '../utils/exportHelpers';

interface DataTableProps {
  table: TableSpec;
  truncated: boolean;
  onCopyText: (label: string, content: string) => void;
}

export function DataTable({ table, truncated, onCopyText }: DataTableProps) {
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const sortedRows = useMemo(() => {
    if (!sortKey) {
      return table.rows;
    }
    return [...table.rows].sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      if (av === bv) return 0;
      if (av === null || av === undefined) return 1;
      if (bv === null || bv === undefined) return -1;
      const cmp =
        typeof av === 'number' && typeof bv === 'number'
          ? av - bv
          : String(av).localeCompare(String(bv));
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [table.rows, sortKey, sortDir]);

  const toggleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
  };

  if (table.rows.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">
        No data rows returned for this query.
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-4 py-3">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-slate-900">{table.title}</h3>
          <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-[11px] font-medium tabular-nums text-slate-700">
            {table.rows.length} {table.rows.length === 1 ? 'row' : 'rows'}
          </span>
          {truncated && (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">
              Row limit applied
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onCopyText('Table CSV', tableToCsv(table))}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-100 hover:text-slate-900"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-teal-600" />
            Copy CSV
          </button>
          <button
            type="button"
            onClick={() => onCopyText('Table JSON', tableToJson(table))}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-100 hover:text-slate-900"
          >
            <Braces className="h-3.5 w-3.5 text-indigo-600" />
            Copy JSON
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              {table.columns.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  className={`whitespace-nowrap px-4 py-2.5 font-semibold ${
                    col.align === 'right' ? 'text-right' : 'text-left'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleSort(col.key)}
                    className={`inline-flex items-center gap-1 hover:text-slate-900 ${
                      col.align === 'right' ? 'flex-row-reverse' : ''
                    }`}
                  >
                    <span>{col.label}</span>
                    <ArrowUpDown
                      className={`h-3 w-3 ${
                        sortKey === col.key ? 'text-teal-600' : 'text-slate-400'
                      }`}
                    />
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {sortedRows.map((row, idx) => (
              <tr key={idx} className="transition hover:bg-slate-50/90">
                {table.columns.map((col) => (
                  <td
                    key={col.key}
                    className={`whitespace-nowrap px-4 py-2.5 ${
                      col.align === 'right'
                        ? 'text-right font-medium tabular-nums text-slate-900'
                        : 'text-slate-700'
                    }`}
                  >
                    {formatCellValue(row[col.key] ?? null, col.format)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-end border-t border-slate-100 bg-slate-50/40 px-4 py-1.5 text-[11px] text-slate-400">
        <Copy className="mr-1 h-3 w-3" />
        Click any column header to sort
      </div>
    </div>
  );
}
