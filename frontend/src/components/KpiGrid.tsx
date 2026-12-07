import type { KpiCardData } from '@analyst/shared';

interface KpiGridProps {
  kpis: KpiCardData[];
}

export function KpiGrid({ kpis }: KpiGridProps) {
  if (kpis.length === 0) {
    return null;
  }

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {kpis.map((kpi) => (
        <div
          key={kpi.id}
          className="rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3.5 transition hover:border-slate-300"
        >
          <p className="text-xs font-medium text-slate-500">{kpi.label}</p>
          <p className="mt-1.5 truncate text-xl font-semibold tracking-tight tabular-nums text-slate-900">
            {kpi.formattedValue}
          </p>
          {kpi.subtitle && (
            <p className="mt-1 truncate text-xs text-slate-500">{kpi.subtitle}</p>
          )}
        </div>
      ))}
    </div>
  );
}
