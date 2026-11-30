"use client";

import { forwardRef, type ButtonHTMLAttributes, type HTMLAttributes, type ReactNode } from "react";
import { Check, Copy, ExternalLink, Loader2 } from "lucide-react";
import { useToast } from "@/context/toast-context";
import { useCopy } from "@/hooks/use-copy";
import { cn, shortAddress } from "@/lib/format";

/* ------------------------------------------------------------------ Card */

export function Card({ className, children, ...props }: HTMLAttributes<HTMLElement>) {
  return (
    <section
      className={cn("rounded-xl border border-line bg-surface transition-colors duration-200 hover:border-line-strong", className)}
      {...props}
    >
      {children}
    </section>
  );
}

export function CardHeader({
  icon,
  title,
  subtitle,
  right,
  className,
}: {
  icon?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  right?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("flex items-start justify-between gap-3 border-b border-line px-4 py-3 sm:px-5", className)}>
      <div className="flex min-w-0 items-center gap-2.5">
        {icon ? <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-line bg-surface-2 text-muted">{icon}</span> : null}
        <div className="min-w-0">
          <h2 className="truncate text-sm font-medium text-fg">{title}</h2>
          {subtitle ? <p className="truncate text-xs text-subtle">{subtitle}</p> : null}
        </div>
      </div>
      {right ? <div className="flex shrink-0 items-center gap-2">{right}</div> : null}
    </header>
  );
}

/* ----------------------------------------------------------------- Badge */

export type Tone = "accent" | "warn" | "danger" | "neutral" | "info";

const toneClasses: Record<Tone, string> = {
  accent: "border-accent-line bg-accent-soft text-accent",
  warn: "border-warn-line bg-warn-soft text-warn",
  danger: "border-danger-line bg-danger-soft text-danger",
  neutral: "border-line bg-surface-2 text-muted",
  info: "border-line-strong bg-surface-2 text-fg",
};

export function Badge({ tone = "neutral", className, children }: { tone?: Tone; className?: string; children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2 py-0.5 font-mono text-2xs font-medium uppercase tracking-wider",
        toneClasses[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/* ------------------------------------------------------------- StatusDot */

const dotColor: Record<Tone, string> = {
  accent: "bg-accent",
  warn: "bg-warn",
  danger: "bg-danger",
  neutral: "bg-subtle",
  info: "bg-fg",
};

export function StatusDot({ tone = "accent", pulse = true }: { tone?: Tone; pulse?: boolean }) {
  return (
    <span className="relative inline-flex h-2 w-2 shrink-0">
      {pulse ? <span className={cn("absolute inset-0 rounded-full animate-pulse-ring", dotColor[tone])} /> : null}
      <span className={cn("relative inline-flex h-2 w-2 rounded-full", dotColor[tone])} />
    </span>
  );
}

/* ---------------------------------------------------------------- Button */

type ButtonVariant = "primary" | "secondary" | "ghost" | "warn" | "danger";
type ButtonSize = "sm" | "md" | "lg";

const variantClasses: Record<ButtonVariant, string> = {
  primary: "bg-accent text-[#03130D] hover:bg-[#34D399] disabled:bg-accent/40 disabled:text-[#03130D]/70",
  secondary: "border border-line bg-surface-2 text-fg hover:border-line-strong hover:bg-[#1B1B20] disabled:text-subtle",
  ghost: "text-muted hover:bg-surface-2 hover:text-fg disabled:text-subtle",
  warn: "border border-warn-line bg-warn-soft text-warn hover:border-warn hover:bg-warn/15",
  danger: "border border-danger-line bg-danger-soft text-danger hover:border-danger",
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-xs gap-1.5",
  md: "h-10 px-4 text-sm gap-2",
  lg: "h-12 px-5 text-sm gap-2.5",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "secondary", size = "md", loading = false, className, children, disabled, ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cn(
        "inline-flex select-none items-center justify-center whitespace-nowrap rounded-lg font-medium transition-colors duration-150",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 focus-visible:ring-offset-2 focus-visible:ring-offset-bg",
        "disabled:cursor-not-allowed",
        variantClasses[variant],
        sizeClasses[size],
        className,
      )}
      {...props}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
      {children}
    </button>
  );
});

/* ------------------------------------------------------------ CopyButton */

export function CopyButton({ value, label = "Copy", className }: { value: string; label?: string; className?: string }) {
  const { copied, copy } = useCopy();
  const toast = useToast();
  const onCopy = async () => {
    await copy(value);
    toast({ title: "Copied to clipboard", description: value.length > 48 ? `${label} · ${value.length} chars` : value, tone: "success" });
  };
  return (
    <button
      type="button"
      onClick={() => void onCopy()}
      aria-label={copied ? "Copied" : label}
      title={copied ? "Copied" : label}
      className={cn(
        "inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-subtle transition-colors hover:bg-surface-2 hover:text-fg",
        className,
      )}
    >
      {copied ? <Check className="h-3.5 w-3.5 text-accent" /> : <Copy className="h-3.5 w-3.5" />}
    </button>
  );
}

export function ExternalIconLink({ href, label, className }: { href: string; label: string; className?: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-subtle transition-colors hover:bg-surface-2 hover:text-fg",
        className,
      )}
    >
      <ExternalLink className="h-3.5 w-3.5" />
    </a>
  );
}

/* --------------------------------------------------------------- Address */

export function Address({
  value,
  head = 6,
  tail = 6,
  href,
  full = false,
  className,
}: {
  value: string | null;
  head?: number;
  tail?: number;
  href?: string;
  full?: boolean;
  className?: string;
}) {
  if (!value) return <span className="font-mono text-sm text-subtle">—</span>;
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-0.5", className)}>
      <span className="truncate font-mono text-sm text-fg" title={value}>
        {full ? value : shortAddress(value, head, tail)}
      </span>
      <CopyButton value={value} label="Copy address" />
      {href ? <ExternalIconLink href={href} label="Open in Solana Explorer" /> : null}
    </span>
  );
}

/* ------------------------------------------------------ SegmentedControl */

export function SegmentedControl<T extends string>({
  value,
  options,
  onChange,
  className,
  size = "md",
  ariaLabel,
}: {
  value: T;
  options: Array<{ value: T; label: ReactNode; tone?: Tone; disabled?: boolean }>;
  onChange: (value: T) => void;
  className?: string;
  size?: "sm" | "md";
  ariaLabel: string;
}) {
  return (
    <div role="tablist" aria-label={ariaLabel} className={cn("inline-flex rounded-lg border border-line bg-bg p-0.5", className)}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            role="tab"
            type="button"
            aria-selected={active}
            disabled={option.disabled}
            onClick={() => onChange(option.value)}
            className={cn(
              "inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-md font-medium transition-colors duration-150",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 disabled:cursor-not-allowed disabled:opacity-50",
              size === "sm" ? "h-7 px-2.5 text-xs" : "h-8 px-3.5 text-sm",
              active ? "bg-surface-2 text-fg shadow-[inset_0_0_0_1px_#323238]" : "text-subtle hover:text-muted",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------- KeyValue */

export function KeyValue({ label, children, className }: { label: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex min-w-0 items-center justify-between gap-4 py-2.5", className)}>
      <span className="shrink-0 text-xs text-subtle">{label}</span>
      <div className="flex min-w-0 items-center justify-end gap-1 text-right">{children}</div>
    </div>
  );
}

export function SectionLabel({ children, className }: { children: ReactNode; className?: string }) {
  return <h3 className={cn("font-mono text-2xs font-medium uppercase tracking-[0.14em] text-subtle", className)}>{children}</h3>;
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-block animate-shimmer rounded bg-[linear-gradient(90deg,#16161A_0%,#222226_50%,#16161A_100%)] bg-[length:200%_100%]",
        className,
      )}
    />
  );
}
