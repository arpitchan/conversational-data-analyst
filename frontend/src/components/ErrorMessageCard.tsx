import { AlertTriangle, ShieldAlert } from 'lucide-react';
import type { ChatErrorDetail } from '../store/chatSlice';

interface ErrorMessageCardProps {
  error: ChatErrorDetail;
  isSubmitting: boolean;
  onSelectSuggestion: (question: string) => void;
}

export function ErrorMessageCard({
  error,
  isSubmitting,
  onSelectSuggestion
}: ErrorMessageCardProps) {
  const isSecurityBlock = error.code === 'UNSAFE_SQL_BLOCKED';
  const badgeText = isSecurityBlock
    ? 'Security Guardrail'
    : error.code === 'INVALID_QUESTION'
      ? 'Out of Scope / Unrecognized Question'
      : error.code === 'VALIDATION_ERROR'
        ? 'Input Validation'
        : 'Technical Notice';

  return (
    <div
      role="alert"
      className={`rounded-2xl border p-5 ${
        isSecurityBlock
          ? 'border-rose-200 bg-rose-50/70'
          : 'border-amber-200 bg-amber-50/70'
      }`}
    >
      <div className="flex items-start gap-3">
        <div
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
            isSecurityBlock
              ? 'bg-rose-100 text-rose-700'
              : 'bg-amber-100 text-amber-700'
          }`}
        >
          {isSecurityBlock ? (
            <ShieldAlert className="h-4 w-4" />
          ) : (
            <AlertTriangle className="h-4 w-4" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                isSecurityBlock
                  ? 'bg-rose-100 text-rose-800'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              {badgeText}
            </span>
          </div>

          <p className="mt-2 text-sm leading-relaxed text-slate-800">
            {error.message}
          </p>

          {error.details && error.details.length > 0 && (
            <ul className="mt-2 list-disc space-y-0.5 pl-4 text-xs text-slate-600">
              {error.details.map((detail, idx) => (
                <li key={idx}>{detail}</li>
              ))}
            </ul>
          )}

          {error.suggestions && error.suggestions.length > 0 && (
            <div className="mt-4">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Try asking instead
              </p>
              <div className="flex flex-wrap gap-2">
                {error.suggestions.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => onSelectSuggestion(suggestion)}
                    className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 shadow-2xs transition hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800 disabled:opacity-50"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
