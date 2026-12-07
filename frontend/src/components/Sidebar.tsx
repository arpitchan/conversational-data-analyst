import { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Cpu,
  Database,
  Plus,
  Sparkles,
  Table2,
  X
} from 'lucide-react';
import type { SchemaOverview } from '@analyst/shared';

interface SidebarProps {
  schema: SchemaOverview | null;
  isLoading: boolean;
  error: string | null;
  isSubmitting: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onSelectQuestion: (question: string) => void;
  onNewChat: () => void;
}

const DEFAULT_QUESTIONS = [
  'Show monthly onboarding applications by customer segment.',
  'Which branches have the highest rejection rate?',
  'Compare retail and SME onboarding volumes.',
  'Show the top five customers by transaction value.'
];

export function Sidebar({
  schema,
  isLoading,
  error,
  isSubmitting,
  mobileOpen,
  onCloseMobile,
  onSelectQuestion,
  onNewChat
}: SidebarProps) {
  const [expandedTable, setExpandedTable] = useState<string | null>('onboarding_applications');
  const starterQuestions = schema?.sampleQuestions ?? DEFAULT_QUESTIONS;

  const content = (
    <div className="flex h-full flex-col bg-slate-900 text-slate-100">
      {/* Brand Header */}
      <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-600 text-white shadow-sm">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-sm font-semibold tracking-tight text-white">
              Banking Data Analyst
            </h1>
            <p className="text-xs text-slate-400">Natural-Language BI</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
          aria-label="Close sidebar"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* New Session Button */}
      <div className="px-4 pt-4">
        <button
          type="button"
          onClick={() => {
            onNewChat();
            onCloseMobile();
          }}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-2 text-xs font-medium text-slate-100 transition hover:border-teal-500/60 hover:bg-slate-800"
        >
          <Plus className="h-3.5 w-3.5" />
          New Analysis Session
        </button>
      </div>

      {/* Environment Status Badges */}
      <div className="grid grid-cols-2 gap-2 px-4 pt-4">
        <div className="rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
            <Database className="h-3.5 w-3.5 text-teal-400" />
            Database
          </div>
          <p className="mt-1 truncate text-xs font-semibold text-slate-100">
            {schema?.databaseClient === 'pg' ? 'PostgreSQL' : 'SQLite (Dev)'}
          </p>
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
            <Cpu className="h-3.5 w-3.5 text-indigo-400" />
            AI Engine
          </div>
          <p className="mt-1 truncate text-xs font-semibold capitalize text-slate-100">
            {schema?.aiMode ?? 'Deterministic'}
          </p>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="mt-4 flex-1 space-y-6 overflow-y-auto px-4 pb-6">
        {/* Datasets Explorer */}
        <section>
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Connected Datasets
            </h2>
            {schema && (
              <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-slate-300">
                {schema.tables.length} tables
              </span>
            )}
          </div>

          {isLoading && (
            <div className="space-y-2">
              {[1, 2, 3, 4].map((item) => (
                <div
                  key={item}
                  className="h-10 animate-pulse rounded-lg bg-slate-800/70"
                />
              ))}
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-950/40 p-3 text-xs text-rose-200">
              {error}
            </div>
          )}

          {schema && (
            <div className="space-y-1.5">
              {schema.tables.map((table) => {
                const isOpen = expandedTable === table.name;
                return (
                  <div
                    key={table.name}
                    className="overflow-hidden rounded-lg border border-slate-800 bg-slate-950/40"
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedTable(isOpen ? null : table.name)}
                      className="flex w-full items-center justify-between px-3 py-2 text-left transition hover:bg-slate-800/60"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        {isOpen ? (
                          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-teal-400" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                        )}
                        <Table2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span className="truncate text-xs font-medium text-slate-100">
                          {table.displayName}
                        </span>
                      </div>
                      <span className="ml-2 shrink-0 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-slate-300">
                        {table.rowCount.toLocaleString()}
                      </span>
                    </button>

                    {isOpen && (
                      <div className="border-t border-slate-800/80 bg-slate-950/70 px-3 py-2">
                        <p className="mb-2 text-[11px] leading-relaxed text-slate-400">
                          {table.description}
                        </p>
                        <ul className="space-y-1">
                          {table.columns.map((col) => (
                            <li
                              key={col.name}
                              className="flex items-center justify-between gap-2 text-[11px]"
                            >
                              <code className="truncate font-mono text-teal-300">
                                {col.name}
                              </code>
                              <span className="shrink-0 text-[10px] text-slate-500">
                                {col.type}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Starter Business Questions */}
        <section>
          <h2 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Example Business Questions
          </h2>
          <div className="space-y-1.5">
            {starterQuestions.map((question) => (
              <button
                key={question}
                type="button"
                disabled={isSubmitting}
                onClick={() => {
                  onSelectQuestion(question);
                  onCloseMobile();
                }}
                className="w-full rounded-lg border border-slate-800/90 bg-slate-900/60 px-3 py-2 text-left text-xs leading-snug text-slate-300 transition hover:border-teal-500/50 hover:bg-slate-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                {question}
              </button>
            ))}
          </div>
        </section>
      </div>

      {/* Footer Security Notice */}
      <div className="border-t border-slate-800 px-4 py-3 text-[11px] text-slate-400">
        Read-only SQL guard active &middot; SELECT allowlist enforced
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden w-80 shrink-0 border-r border-slate-200 lg:block">
        {content}
      </aside>

      {/* Mobile Slide-Over Sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <aside className="relative z-50 flex w-80 max-w-[85vw] flex-col shadow-xl">
            {content}
          </aside>
        </div>
      )}
    </>
  );
}
