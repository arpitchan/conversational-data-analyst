import { CheckCircle2, XCircle } from 'lucide-react';
import type { ToastNotice } from '../store/chatSlice';

interface ToastBannerProps {
  toast: ToastNotice | null;
  onDismiss: () => void;
}

export function ToastBanner({ toast, onDismiss }: ToastBannerProps) {
  if (!toast) {
    return null;
  }

  const isSuccess = toast.tone === 'success';

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed right-5 bottom-24 z-50"
    >
      <button
        type="button"
        onClick={onDismiss}
        className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-medium shadow-lg transition ${
          isSuccess
            ? 'border-teal-200 bg-slate-900 text-white'
            : 'border-rose-300 bg-rose-950 text-rose-100'
        }`}
      >
        {isSuccess ? (
          <CheckCircle2 className="h-4 w-4 text-teal-400" />
        ) : (
          <XCircle className="h-4 w-4 text-rose-400" />
        )}
        <span>{toast.message}</span>
      </button>
    </div>
  );
}
