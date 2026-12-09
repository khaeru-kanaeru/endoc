import { AlertTriangle, CheckCircle2, RotateCcw, XCircle } from 'lucide-react';
import { ToastItem } from '../types/ngflow';

interface ToastContainerProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-5 right-5 z-300 flex flex-col gap-2 max-w-md w-[calc(100vw-2.5rem)] sm:w-auto pointer-events-none">
      {toasts.map((toast) => {
        const toneClasses =
          toast.type === 'success'
            ? 'border-emerald-700 bg-slate-900 text-white'
            : toast.type === 'warning'
              ? 'border-amber-600 bg-slate-900 text-white'
              : 'border-red-600 bg-red-950 text-white';

        return (
          <div
            key={toast.id}
            role="status"
            className={`px-4 py-3 rounded-xl border text-[0.82rem] font-medium shadow-lg flex items-center justify-between gap-3 animate-toast-enter pointer-events-auto ${toneClasses}`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {toast.type === 'success' && (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
              )}
              {toast.type === 'warning' && (
                <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400" />
              )}
              {toast.type === 'error' && <XCircle className="w-4 h-4 shrink-0 text-red-400" />}
              <span className="leading-snug">{toast.message}</span>
            </div>

            {toast.actionLabel && toast.onAction && (
              <button
                type="button"
                onClick={() => {
                  toast.onAction?.();
                  onDismiss(toast.id);
                }}
                className="shrink-0 px-2.5 py-1 rounded-lg bg-white text-slate-900 text-xs font-bold inline-flex items-center gap-1 cursor-pointer hover:bg-slate-200 transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3" />
                {toast.actionLabel}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
