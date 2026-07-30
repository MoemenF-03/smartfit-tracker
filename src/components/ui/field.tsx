"use client";

import { forwardRef, useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { AlertCircle, ChevronDown } from "lucide-react";

import { cn } from "@/lib/utils";

const control =
  "w-full rounded-xl bg-ink-850 border border-line px-3.5 text-[15px] text-fg " +
  "placeholder:text-fg-faint transition-colors duration-150 " +
  "hover:border-line-strong focus:border-volt/60 focus:outline-none " +
  "focus:ring-2 focus:ring-volt/20 disabled:opacity-50";

interface FieldShellProps {
  label?: string;
  hint?: string;
  error?: string;
  suffix?: string;
  htmlFor?: string;
  children: ReactNode;
  className?: string;
}

/** Label + control + hint/error, so every form row is spaced identically. */
export function FieldShell({
  label,
  hint,
  error,
  htmlFor,
  children,
  className,
}: FieldShellProps) {
  return (
    <div className={cn("space-y-2", className)}>
      {label && (
        <label
          htmlFor={htmlFor}
          className="block text-[13px] font-medium text-fg-muted tracking-tight"
        >
          {label}
        </label>
      )}
      {children}
      {error ? (
        <p className="flex items-start gap-1.5 text-[12.5px] text-critical" role="alert">
          <AlertCircle className="mt-px size-3.5 shrink-0" aria-hidden="true" />
          {error}
        </p>
      ) : hint ? (
        <p className="text-[12.5px] text-fg-faint">{hint}</p>
      ) : null}
    </div>
  );
}

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
  /** Unit shown inside the right edge of the control, e.g. "kg", "kcal". */
  suffix?: string;
  containerClassName?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, hint, error, suffix, className, containerClassName, id, ...props },
  ref,
) {
  const generatedId = useId();
  const inputId = id ?? generatedId;

  return (
    <FieldShell
      label={label}
      hint={hint}
      error={error}
      htmlFor={inputId}
      className={containerClassName}
    >
      <div className="relative">
        <input
          ref={ref}
          id={inputId}
          aria-invalid={error ? true : undefined}
          className={cn(
            control,
            "h-12",
            error && "border-critical/60 focus:border-critical focus:ring-critical/20",
            suffix && "pr-12",
            className,
          )}
          {...props}
        />
        {suffix && (
          <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 font-mono text-[12px] uppercase tracking-wider text-fg-faint">
            {suffix}
          </span>
        )}
      </div>
    </FieldShell>
  );
});

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  hint?: string;
  error?: string;
  containerClassName?: string;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, hint, error, className, containerClassName, id, children, ...props },
  ref,
) {
  const generatedId = useId();
  const selectId = id ?? generatedId;

  return (
    <FieldShell
      label={label}
      hint={hint}
      error={error}
      htmlFor={selectId}
      className={containerClassName}
    >
      <div className="relative">
        <select
          ref={ref}
          id={selectId}
          aria-invalid={error ? true : undefined}
          className={cn(
            control,
            "h-12 appearance-none pr-10",
            error && "border-critical/60 focus:border-critical focus:ring-critical/20",
            className,
          )}
          {...props}
        >
          {children}
        </select>
        <ChevronDown
          className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-fg-faint"
          aria-hidden="true"
        />
      </div>
    </FieldShell>
  );
});

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  hint?: string;
  error?: string;
  containerClassName?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { label, hint, error, className, containerClassName, id, ...props },
  ref,
) {
  const generatedId = useId();
  const areaId = id ?? generatedId;

  return (
    <FieldShell
      label={label}
      hint={hint}
      error={error}
      htmlFor={areaId}
      className={containerClassName}
    >
      <textarea
        ref={ref}
        id={areaId}
        aria-invalid={error ? true : undefined}
        className={cn(
          control,
          "min-h-24 resize-y py-3 leading-relaxed",
          error && "border-critical/60 focus:border-critical focus:ring-critical/20",
          className,
        )}
        {...props}
      />
    </FieldShell>
  );
});
