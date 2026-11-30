"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { CheckCircle2, CircleAlert, Info, X, XCircle } from "lucide-react";
import { cn, formatTime } from "@/lib/format";

export type ToastTone = "success" | "info" | "warn" | "error";

export interface ToastInput {
  title: string;
  description?: string;
  tone?: ToastTone;
  durationMs?: number;
}

interface ToastItem extends Required<Omit<ToastInput, "description">> {
  id: number;
  description?: string;
  createdAt: number;
}

type ToastFn = (input: ToastInput) => void;

const ToastContext = createContext<ToastFn | null>(null);

const TONE: Record<ToastTone, { icon: ReactNode; label: string; className: string }> = {
  success: { icon: <CheckCircle2 className="h-3.5 w-3.5" />, label: "OK", className: "text-accent" },
  info: { icon: <Info className="h-3.5 w-3.5" />, label: "INFO", className: "text-muted" },
  warn: { icon: <CircleAlert className="h-3.5 w-3.5" />, label: "WARN", className: "text-warn" },
  error: { icon: <XCircle className="h-3.5 w-3.5" />, label: "ERR", className: "text-danger" },
};

const MAX_TOASTS = 4;

function ToastRow({ toast, onDismiss }: { toast: ToastItem; onDismiss: (id: number) => void }) {
  useEffect(() => {
    const timer = setTimeout(() => onDismiss(toast.id), toast.durationMs);
    return () => clearTimeout(timer);
  }, [toast.id, toast.durationMs, onDismiss]);

  const tone = TONE[toast.tone];
  return (
    <li
      role="status"
      className="pointer-events-auto flex w-[min(360px,calc(100vw-2rem))] animate-fade-up items-start gap-2.5 rounded-lg border border-line bg-surface/95 px-3 py-2.5 font-mono text-xs shadow-2xl shadow-black/60 backdrop-blur"
    >
      <span className={cn("mt-px shrink-0", tone.className)}>{tone.icon}</span>
      <div className="min-w-0 flex-1">
        <p className="flex items-baseline gap-2">
          <span className="shrink-0 text-subtle">[{formatTime(toast.createdAt)}]</span>
          <span className={cn("shrink-0 text-2xs font-semibold", tone.className)}>{tone.label}</span>
          <span className="truncate text-fg">{toast.title}</span>
        </p>
        {toast.description ? <p className="mt-0.5 truncate text-2xs text-subtle">{"> "}{toast.description}</p> : null}
      </div>
      <button type="button" onClick={() => onDismiss(toast.id)} aria-label="Dismiss notification" className="shrink-0 text-subtle hover:text-fg">
        <X className="h-3.5 w-3.5" />
      </button>
    </li>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const toast = useCallback<ToastFn>((input) => {
    const item: ToastItem = {
      id: nextId.current++,
      title: input.title,
      description: input.description,
      tone: input.tone ?? "info",
      durationMs: input.durationMs ?? 3_500,
      createdAt: Date.now(),
    };
    setToasts((current) => [...current, item].slice(-MAX_TOASTS));
  }, []);

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <ol aria-live="polite" className="pointer-events-none fixed bottom-4 right-4 z-[60] flex flex-col items-end gap-2">
        {toasts.map((item) => (
          <ToastRow key={item.id} toast={item} onDismiss={dismiss} />
        ))}
      </ol>
    </ToastContext.Provider>
  );
}

const noop: ToastFn = () => undefined;

export function useToast(): ToastFn {
  return useContext(ToastContext) ?? noop;
}
