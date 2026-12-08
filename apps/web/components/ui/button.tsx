"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "tertiary" | "destructive";
  size?: "default" | "sm";
  loading?: boolean;
  fullWidth?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = "primary",
      size = "default",
      loading = false,
      fullWidth = false,
      disabled,
      className = "",
      children,
      type = "button",
      ...props
    },
    ref,
  ) => {
    const isDisabled = disabled || loading;

    const base =
      "inline-flex items-center justify-center gap-2 font-text font-medium tracking-[0.04em] text-[15px] leading-[20px] transition-colors duration-micro ease-standard rounded-control focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink focus-visible:outline-offset-2 disabled:cursor-not-allowed";

    const sizes =
      size === "sm"
        ? "min-h-[44px] px-4 py-2 text-[14px]"
        : "min-h-[48px] md:min-h-[44px] px-6 py-2.5";

    const variants: Record<NonNullable<ButtonProps["variant"]>, string> = {
      primary:
        "bg-sage-deep text-paper hover:bg-ink disabled:bg-mist disabled:text-pewter",
      secondary:
        "bg-fog text-ink border border-mist hover:border-sage-deep hover:bg-sage-tint disabled:border-stone disabled:text-pewter",
      tertiary:
        'bg-transparent text-sage-deep px-0 min-h-[44px] relative after:content-[""] after:absolute after:left-0 after:bottom-2 after:h-[1px] after:w-full after:bg-sage-deep after:origin-left after:scale-x-0 hover:after:scale-x-100 focus-visible:after:scale-x-100 after:transition-transform after:duration-micro after:ease-standard disabled:text-pewter',
      destructive:
        "bg-brick-tint text-brick border border-brick/40 hover:bg-brick hover:text-paper disabled:border-stone disabled:text-pewter",
    };

    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        aria-busy={loading || undefined}
        className={`${base} ${sizes} ${variants[variant]} ${fullWidth ? "w-full" : ""} ${className}`}
        {...props}
      >
        {loading ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span className="sr-only">{children}</span>
          </>
        ) : (
          children
        )}
      </button>
    );
  },
);
Button.displayName = "Button";
