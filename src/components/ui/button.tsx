"use client";

import Link from "next/link";
import { forwardRef, type ButtonHTMLAttributes, type ComponentProps, type ReactNode } from "react";
import { Loader2 } from "lucide-react";

import { cn } from "@/lib/utils";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "outline";
type Size = "sm" | "md" | "lg";

const base =
  "relative inline-flex items-center justify-center gap-2 font-medium whitespace-nowrap " +
  "rounded-xl transition-[background-color,border-color,color,transform,opacity] duration-150 " +
  "active:scale-[0.985] disabled:pointer-events-none disabled:opacity-45 select-none";

const variants: Record<Variant, string> = {
  primary:
    "bg-volt text-volt-ink hover:bg-[#d3fb63] shadow-[0_0_0_1px_rgba(198,242,78,0.25),0_8px_24px_-12px_rgba(198,242,78,0.6)]",
  secondary: "bg-ink-800 text-fg border border-line hover:bg-ink-700 hover:border-line-strong",
  outline: "bg-transparent text-fg border border-line-strong hover:bg-ink-800",
  ghost: "bg-transparent text-fg-muted hover:text-fg hover:bg-ink-800",
  danger: "bg-critical/12 text-critical border border-critical/35 hover:bg-critical/20",
};

const sizes: Record<Size, string> = {
  sm: "h-9 px-3.5 text-[13px]",
  md: "h-11 px-5 text-sm",
  lg: "h-13 px-6 text-[15px]",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  icon?: ReactNode;
  fullWidth?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    className,
    variant = "primary",
    size = "md",
    loading = false,
    icon,
    fullWidth,
    children,
    disabled,
    ...props
  },
  ref,
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(base, variants[variant], sizes[size], fullWidth && "w-full", className)}
      {...props}
    >
      {/* Label keeps its place while loading so the button never resizes. */}
      <span
        className={cn(
          "inline-flex items-center gap-2 transition-opacity",
          loading && "opacity-0",
        )}
      >
        {icon}
        {children}
      </span>
      {loading && (
        <Loader2 className="absolute size-4 animate-spin" aria-hidden="true" strokeWidth={2.5} />
      )}
    </button>
  );
});

export interface ButtonLinkProps extends ComponentProps<typeof Link> {
  variant?: Variant;
  size?: Size;
  icon?: ReactNode;
  fullWidth?: boolean;
}

export function ButtonLink({
  className,
  variant = "primary",
  size = "md",
  icon,
  fullWidth,
  children,
  ...props
}: ButtonLinkProps) {
  return (
    <Link
      className={cn(base, variants[variant], sizes[size], fullWidth && "w-full", className)}
      {...props}
    >
      {icon}
      {children}
    </Link>
  );
}
