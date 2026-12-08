"use client";

import * as React from "react";
import { AlertCircle } from "lucide-react";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  helperText?: string;
  error?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ label, helperText, error, id, className = "", ...props }, ref) => {
    const generatedId = React.useId();
    const inputId = id ?? generatedId;
    const descId = `${inputId}-desc`;
    const hasDesc = Boolean(error || helperText);

    return (
      <div className="flex flex-col gap-1.5">
        <label
          htmlFor={inputId}
          className="text-[14px] leading-[22px] font-medium tracking-[0.04em] text-graphite"
        >
          {label}
        </label>
        <input
          ref={ref}
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={hasDesc ? descId : undefined}
          className={`h-[48px] w-full rounded-control border bg-paper px-3.5 font-text text-[16px] text-ink placeholder:text-pewter transition-colors duration-micro ease-standard focus:border-ink focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink focus-visible:outline-offset-2 disabled:bg-fog disabled:text-pewter ${
            error ? "border-brick" : "border-mist"
          } ${className}`}
          {...props}
        />
        {error ? (
          <p
            id={descId}
            className="flex items-center gap-1.5 text-[13px] text-brick"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </p>
        ) : helperText ? (
          <p id={descId} className="text-[13px] text-pewter">
            {helperText}
          </p>
        ) : null}
      </div>
    );
  },
);
Input.displayName = "Input";
