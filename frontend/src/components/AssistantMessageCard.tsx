import { Copy, Database, Sparkles, Info } from 'lucide-react';
import type { AnalystQueryResult } from '@analyst/shared';
import { ChartCard } from './ChartCard';
import { DataTable } from './DataTable';
import { KpiGrid } from './KpiGrid';
import { SqlInspector } from './SqlInspector';

interface AssistantMessageCardProps {
  result: AnalystQueryResult;
  isSubmitting: boolean;
  onCopyText: (label: string, content: string) => void;
  onCopyChart: (elementId: string, label: string) => void;
  onSelectFollowUp: (question: string) => void;
}

export function AssistantMessageCard({
  result,
  isSubmitting,
  onCopyText,
  onCopyChart,
  onSelectFollowUp
}: AssistantMessageCardProps) {
  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      {/* Header + Textual Answer */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700 ring-1 ring-teal-200">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-900">
                Data Analyst Insight
              </span>
              {result.datasetsUsed.map((dataset) => (
                <span
                  key={dataset}
                  className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600"
                >
                  <Database className="h-2.5 w-2.5 text-teal-600" />
                  {dataset}
                </span>
              ))}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onCopyText('Textual answer', result.answerText)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 hover:text-slate-900"
        >
          <Copy className="h-3.5 w-3.5" />
          Copy Answer
        </button>
      </div>

      {/* Main Textual Answer */}
      <p className="mt-3.5 text-sm leading-relaxed text-slate-800">
        {result.answerText}
      </p>

      {result.engineNote && (
        <div className="mt-3 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          <Info className="h-3.5 w-3.5 shrink-0" />
          <span>{result.engineNote}</span>
        </div>
      )}

      {/* Structured Analytical Visuals */}
      <div className="mt-5 space-y-4">
        <KpiGrid kpis={result.kpis} />

        {result.chart && (
          <ChartCard
            messageId={result.id}
            chart={result.chart}
            onCopyChart={onCopyChart}
          />
        )}

        {result.table && (
          <DataTable
            table={result.table}
            truncated={result.truncated}
            onCopyText={onCopyText}
          />
        )}

        <SqlInspector
          sql={result.generatedSql}
          datasetsUsed={result.datasetsUsed}
          executionTimeMs={result.executionTimeMs}
          engine={result.engine}
          onCopySql={onCopyText}
        />
      </div>

      {/* Follow-up Suggestions */}
      {result.followUpSuggestions.length > 0 && (
        <div className="mt-4 border-t border-slate-100 pt-3.5">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Suggested Follow-ups
          </p>
          <div className="flex flex-wrap gap-2">
            {result.followUpSuggestions.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                disabled={isSubmitting}
                onClick={() => onSelectFollowUp(suggestion)}
                className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 transition hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {suggestion}
              </button>
            ))}
          </div>
        </div>
      )}
    </article>
  );
}
