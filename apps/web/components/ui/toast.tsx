"use client";

import * as React from "react";
import * as ToastCtx from "./toast-store";

export { ToastProvider, useToast } from "./toast-store";
export type { ToastItem } from "./toast-store";

export function ToastViewport() {
  const { toasts, dismiss } = ToastCtx.useToast();
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed bottom-5 left-1/2 z-50 flex w-full max-w-[420px] -translate-x-1/2 flex-col gap-2 px-4"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          role={t.isError ? "alert" : "status"}
          className="pointer-events-auto flex items-center justify-between gap-4 rounded-toast bg-ink px-4 py-3 text-[14px] text-paper shadow-overlay"
        >
          <span>{t.message}</span>
          <div className="flex items-center gap-3">
            {t.actionLabel && t.onAction ? (
              <button
                type="button"
                onClick={() => {
                  t.onAction?.();
                  dismiss(t.id);
                }}
                className="font-medium underline underline-offset-4 hover:text-sage"
              >
                {t.actionLabel}
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => dismiss(t.id)}
              aria-label="Dismiss notification"
              className="text-stone hover:text-paper"
            >
              ×
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
