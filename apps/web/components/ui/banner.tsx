import * as React from "react";
import { AlertCircle, AlertTriangle, CheckCircle2, Info } from "lucide-react";

export type BannerTone = "success" | "warning" | "error" | "info";

export function Banner({
  tone = "info",
  children,
  action,
  className = "",
}: {
  tone?: BannerTone;
  children: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  const styles: Record<BannerTone, { wrap: string; Icon: typeof Info }> = {
    success: {
      wrap: "bg-sage-tint border-sage-deep/30 text-sage-deep",
      Icon: CheckCircle2,
    },
    warning: {
      wrap: "bg-ochre-tint border-ochre/30 text-ochre",
      Icon: AlertTriangle,
    },
    error: {
      wrap: "bg-brick-tint border-brick/30 text-brick",
      Icon: AlertCircle,
    },
    info: { wrap: "bg-slate-tint border-slate/30 text-slate", Icon: Info },
  };
  const { wrap, Icon } = styles[tone];

  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`flex flex-wrap items-center justify-between gap-3 rounded-control border px-4 py-3 text-[14px] leading-[20px] ${wrap} ${className}`}
    >
      <div className="flex items-start gap-2.5">
        <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div>{children}</div>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
