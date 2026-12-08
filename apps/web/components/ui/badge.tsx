import * as React from "react";

export type BadgeTone = "sage" | "ochre" | "brick" | "slate" | "neutral";

export function Badge({
  tone = "neutral",
  children,
  className = "",
}: {
  tone?: BadgeTone;
  children: React.ReactNode;
  className?: string;
}) {
  const tones: Record<BadgeTone, string> = {
    sage: "bg-sage-tint text-sage-deep",
    ochre: "bg-ochre-tint text-ochre",
    brick: "bg-brick-tint text-brick",
    slate: "bg-slate-tint text-slate",
    neutral: "bg-fog text-pewter",
  };

  return (
    <span
      className={`inline-flex items-center rounded-pill px-2.5 py-0.5 text-[12px] leading-[18px] font-medium tracking-[0.02em] ${tones[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
