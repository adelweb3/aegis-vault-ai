"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { FlaskConical, Radio, Search } from "lucide-react";
import { useNetwork } from "@/context/network-context";
import { useVault } from "@/context/vault-context";
import { explorerAddressUrl, PROGRAM_ID_STRING } from "@/lib/config";
import { cn, shortAddress } from "@/lib/format";
import type { Mode } from "@/lib/types";
import { useCommandPalette } from "../command-palette";
import { CopyButton, ExternalIconLink, Skeleton, StatusDot, type Tone } from "../ui/primitives";

const WalletButton = dynamic(() => import("./wallet-button"), {
  ssr: false,
  loading: () => <Skeleton className="h-8 w-[190px] shrink-0 rounded-lg" />,
});

const NAV = [
  { href: "/", label: "Home" },
  { href: "/vault", label: "Vault" },
  { href: "/about", label: "About" },
] as const;

export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 28" className={className} aria-hidden>
      <rect x="0.5" y="0.5" width="27" height="27" rx="7" fill="#111113" stroke="#323238" />
      <path d="M14 5.5 21 8.2v5.3c0 4.4-3 7.7-7 8.9-4-1.2-7-4.5-7-8.9V8.2L14 5.5Z" fill="none" stroke="#FAFAFA" strokeWidth="1.4" strokeLinejoin="round" />
      <circle cx="14" cy="12.4" r="1.9" fill="#10B981" />
      <rect x="13.25" y="13.6" width="1.5" height="3.8" rx="0.75" fill="#10B981" />
    </svg>
  );
}

function NavLinks({ className }: { className?: string }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Primary" className={cn("items-center gap-1", className)}>
      {NAV.map((item) => {
        const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative inline-flex h-8 items-center rounded-md px-3 text-sm transition-colors duration-150",
              active ? "text-fg" : "text-subtle hover:text-muted",
            )}
          >
            {item.label}
            <span
              aria-hidden
              className={cn(
                "absolute inset-x-3 -bottom-[13px] h-[2px] rounded-full bg-accent transition-opacity duration-150",
                active ? "opacity-100" : "opacity-0",
              )}
            />
          </Link>
        );
      })}
    </nav>
  );
}

/** Fixed width + tabular digits: a latency jump from 48ms to 1092ms never moves the header. */
function RpcBadge() {
  const { telemetry } = useNetwork();
  const tone: Tone =
    telemetry.status === "online" ? "accent" : telemetry.status === "degraded" ? "warn" : telemetry.status === "offline" ? "danger" : "neutral";
  const value =
    telemetry.status === "offline" ? "offline" : telemetry.latencyMs !== null ? `${telemetry.latencyMs}ms` : "···";
  return (
    <div
      className="hidden h-8 w-[132px] shrink-0 items-center justify-center gap-2 rounded-lg border border-line bg-surface lg:inline-flex"
      title={telemetry.version ? `Measured getSlot round-trip · solana-core ${telemetry.version}` : "Measured getSlot round-trip"}
    >
      <StatusDot tone={tone} pulse={telemetry.status === "online"} />
      <span className="whitespace-nowrap font-mono text-2xs text-muted tabular-nums">
        Devnet <span className="text-subtle">•</span> <span className="inline-block w-[46px] text-left text-fg">{value}</span>
      </span>
    </div>
  );
}

function ProgramPill() {
  return (
    <div className="hidden h-8 shrink-0 items-center gap-1 rounded-lg border border-line bg-surface pl-2.5 pr-1 2xl:inline-flex">
      <span className="font-mono text-2xs uppercase tracking-wider text-subtle">Program</span>
      <span className="ml-1 whitespace-nowrap font-mono text-xs text-fg" title={PROGRAM_ID_STRING}>
        {shortAddress(PROGRAM_ID_STRING, 4, 4)}
      </span>
      <CopyButton value={PROGRAM_ID_STRING} label="Program ID" />
      <ExternalIconLink href={explorerAddressUrl(PROGRAM_ID_STRING)} label="Open program in Solana Explorer" />
    </div>
  );
}

function CommandTrigger() {
  const { open } = useCommandPalette();
  // null until mounted: the platform is only known in the browser, so the badge fades in
  // after hydration instead of flashing the wrong shortcut. The button width never changes.
  const [isMac, setIsMac] = useState<boolean | null>(null);
  useEffect(() => {
    setIsMac(/mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent));
  }, []);
  const keys = isMac ? ["⌘", "K"] : ["Ctrl", "K"];
  return (
    <button
      type="button"
      onClick={open}
      aria-label="Open command palette"
      aria-keyshortcuts={isMac ? "Meta+K" : "Control+K"}
      className="group hidden h-8 w-[96px] shrink-0 items-center justify-between rounded-lg border border-line bg-surface pl-2.5 pr-1.5 text-subtle transition-colors duration-150 hover:border-line-strong hover:text-fg sm:inline-flex"
    >
      <Search className="h-3.5 w-3.5" />
      <span className={cn("flex items-center gap-0.5 transition-opacity duration-150", isMac === null ? "opacity-0" : "opacity-100")}>
        {keys.map((key) => (
          <kbd
            key={key}
            className="inline-flex h-5 min-w-[20px] items-center justify-center rounded border border-line-strong bg-surface-2 px-1 font-sans text-[10px] font-medium leading-none text-muted shadow-[inset_0_-1px_0_#323238] group-hover:text-fg"
          >
            {key}
          </kbd>
        ))}
      </span>
    </button>
  );
}

/** Mechanical two-position switch. Both segments have fixed widths, so toggling never reflows. */
export function ModeToggle({ className, compact = false }: { className?: string; compact?: boolean }) {
  const vault = useVault();
  const select = (mode: Mode) => {
    if (mode === vault.mode) return;
    if (mode === "sandbox") vault.launchSandbox();
    else vault.setMode("live");
  };
  return (
    <div role="radiogroup" aria-label="Execution mode" className={cn("inline-flex h-8 shrink-0 rounded-lg border border-line bg-bg p-0.5", compact ? "w-[156px]" : "w-[190px]", className)}>
      {(["live", "sandbox"] as const).map((mode) => {
        const active = vault.mode === mode;
        const live = mode === "live";
        return (
          <button
            key={mode}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={vault.busy}
            onClick={() => select(mode)}
            className={cn(
              "inline-flex w-1/2 items-center justify-center gap-1.5 rounded-md text-xs font-medium transition-colors duration-150",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 disabled:cursor-not-allowed",
              active
                ? live
                  ? "bg-accent-soft text-accent shadow-[inset_0_0_0_1px_rgba(16,185,129,0.28)]"
                  : "bg-warn-soft text-warn shadow-[inset_0_0_0_1px_rgba(245,158,11,0.28)]"
                : "text-subtle hover:text-muted",
            )}
          >
            {live ? <Radio className="h-3.5 w-3.5" /> : <FlaskConical className="h-3.5 w-3.5" />}
            {live ? (compact ? "Live" : "Live Devnet") : "Sandbox"}
          </button>
        );
      })}
    </div>
  );
}

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg/85 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-6">
          <Link href="/" className="flex min-w-0 items-center gap-2.5" aria-label="AegisVault AI home">
            <Logo className="h-7 w-7 shrink-0" />
            <span className="hidden truncate text-sm font-semibold tracking-tight text-fg sm:block">AegisVault AI</span>
          </Link>
          <NavLinks className="hidden md:flex" />
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <RpcBadge />
          <ProgramPill />
          <CommandTrigger />
          <ModeToggle className="hidden md:inline-flex" />
          <WalletButton />
        </div>
      </div>

      {/* Mobile second row */}
      <div className="flex items-center justify-between gap-2 border-t border-line px-2 py-1.5 md:hidden">
        <NavLinks className="flex [&_a]:px-2.5 [&_a>span]:hidden" />
        <ModeToggle compact />
      </div>
    </header>
  );
}
