import { useState } from 'react';
import { ChevronDown, ChevronRight, Code2, Copy } from 'lucide-react';

interface SqlInspectorProps {
  sql: string;
  datasetsUsed: string[];
  executionTimeMs: number;
  engine: string;
  onCopySql: (label: string, sql: string) => void;
}

export function SqlInspector({
  sql,
  datasetsUsed,
  executionTimeMs,
  engine,
  onCopySql
}: SqlInspectorProps) {
  const [open, setOpen] = useState(false);

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50/60">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2">
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          {open ? (
            <ChevronDown className="h-3.5 w-3.5 text-teal-600" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
          )}
          <Code2 className="h-3.5 w-3.5 text-slate-500" />
          <span>Inspect Validated Read-Only SQL</span>
        </button>

        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
          <span>
            Tables:{' '}
            <strong className="font-medium text-slate-700">
              {datasetsUsed.join(', ')}
            </strong>
          </span>
          <span>&middot;</span>
          <span className="tabular-nums">{executionTimeMs} ms</span>
          <span>&middot;</span>
          <span className="capitalize">{engine}</span>
        </div>
      </div>

      {open && (
        <div className="border-t border-slate-200 bg-slate-950 p-3.5">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Executed SQL (Validated SELECT)
            </span>
            <button
              type="button"
              onClick={() => onCopySql('SQL query', sql)}
              className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-medium text-slate-200 transition hover:bg-slate-800"
            >
              <Copy className="h-3 w-3" />
              Copy SQL
            </button>
          </div>
          <pre className="overflow-x-auto font-mono text-xs leading-relaxed text-teal-300">
            <code>{sql}</code>
          </pre>
        </div>
      )}
    </div>
  );
}
