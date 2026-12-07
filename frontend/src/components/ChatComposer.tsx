import type { FormEvent, KeyboardEvent } from 'react';
import { Loader2, SendHorizontal } from 'lucide-react';

interface ChatComposerProps {
  value: string;
  isSubmitting: boolean;
  onChange: (value: string) => void;
  onSubmit: (question: string) => void;
}

const MAX_LENGTH = 500;

export function ChatComposer({
  value,
  isSubmitting,
  onChange,
  onSubmit
}: ChatComposerProps) {
  const trimmed = value.trim();
  const canSubmit = trimmed.length >= 3 && trimmed.length <= MAX_LENGTH && !isSubmitting;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (canSubmit) {
      onSubmit(trimmed);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      if (canSubmit) {
        onSubmit(trimmed);
      }
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="border-t border-slate-200 bg-white/95 px-4 py-3.5 backdrop-blur-xs sm:px-6"
    >
      <div className="mx-auto max-w-4xl">
        <div className="flex items-end gap-2.5 rounded-2xl border border-slate-300 bg-white p-2 shadow-xs transition focus-within:border-teal-600 focus-within:ring-2 focus-within:ring-teal-600/15">
          <textarea
            rows={1}
            value={value}
            maxLength={MAX_LENGTH}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask a banking business question (e.g., Which branches have the highest rejection rate?)"
            aria-label="Ask a natural-language business question"
            disabled={isSubmitting}
            className="max-h-32 min-h-[40px] flex-1 resize-none bg-transparent px-2.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={!canSubmit}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-teal-700 px-4 text-xs font-semibold text-white shadow-xs transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Analyzing</span>
              </>
            ) : (
              <>
                <span>Ask</span>
                <SendHorizontal className="h-3.5 w-3.5" />
              </>
            )}
          </button>
        </div>

        <div className="mt-1.5 flex items-center justify-between px-1 text-[11px] text-slate-400">
          <span>Press Enter to ask &middot; Shift + Enter for new line</span>
          <span className="tabular-nums">
            {value.length}/{MAX_LENGTH}
          </span>
        </div>
      </div>
    </form>
  );
}
