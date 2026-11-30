"use client";

import { useEffect, useState, type ReactNode } from "react";
import { ChevronDown, Cpu } from "lucide-react";
import { useNetwork } from "@/context/network-context";
import { explorerAddressUrl } from "@/lib/config";
import { cn, formatNumber } from "@/lib/format";
import { Address, Badge, Skeleton } from "../ui/primitives";
import { IdlViewer, ProgramFacts, SecurityGuarantees, VerifyCommands } from "./internals";

/* ------------------------------------------------------ Table of contents */

export function TableOfContents({ items }: { items: Array<{ id: string; label: string }> }) {
  const [active, setActive] = useState(items[0]?.id ?? "");

  // The active section is the last one whose top has crossed 30% of the viewport.
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const line = window.innerHeight * 0.3;
      let current = items[0]?.id ?? "";
      for (const item of items) {
        const node = document.getElementById(item.id);
        if (node && node.getBoundingClientRect().top <= line) current = item.id;
      }
      setActive(current);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [items]);

  return (
    <nav aria-label="On this page" className="sticky top-24">
      <p className="font-mono text-2xs uppercase tracking-[0.14em] text-subtle">On this page</p>
      <ul className="mt-3 space-y-0.5 border-l border-line">
        {items.map((item) => (
          <li key={item.id}>
            <a
              href={`#${item.id}`}
              className={cn(
                "-ml-px block border-l py-1.5 pl-3 text-sm transition-colors duration-150",
                active === item.id ? "border-accent text-fg" : "border-transparent text-subtle hover:text-muted",
              )}
            >
              {item.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/* ------------------------------------------------- Upgrade authority card */

export function UpgradeAuthorityStatus() {
  const { metadata } = useNetwork();
  if (metadata === undefined) {
    return (
      <div className="space-y-2 rounded-xl border border-line bg-surface p-5">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-4 w-64" />
      </div>
    );
  }
  const upgradeable = Boolean(metadata?.upgradeAuthority);
  return (
    <div className={cn("rounded-xl border bg-surface p-5", upgradeable ? "border-warn-line" : "border-accent-line")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium text-fg">Current status · read live from the BPF Upgradeable Loader</p>
        {upgradeable ? <Badge tone="warn">Upgradeable</Badge> : <Badge tone="accent">Immutable</Badge>}
      </div>
      <dl className="mt-4 divide-y divide-line font-mono text-xs">
        <div className="flex items-center justify-between gap-3 py-2">
          <dt className="text-subtle">Upgrade authority</dt>
          <dd>{metadata?.upgradeAuthority ? <Address value={metadata.upgradeAuthority} href={explorerAddressUrl(metadata.upgradeAuthority)} /> : <span className="text-accent">none</span>}</dd>
        </div>
        <div className="flex items-center justify-between gap-3 py-2">
          <dt className="text-subtle">ProgramData account</dt>
          <dd>
            <Address value={metadata?.programDataAddress ?? null} href={metadata?.programDataAddress ? explorerAddressUrl(metadata.programDataAddress) : undefined} />
          </dd>
        </div>
        <div className="flex items-center justify-between gap-3 py-2">
          <dt className="text-subtle">Last deployed at slot</dt>
          <dd className="text-fg">{metadata?.lastDeploySlot ? `#${formatNumber(metadata.lastDeploySlot)}` : "—"}</dd>
        </div>
      </dl>
      <p className="mt-3 text-xs leading-relaxed text-subtle">
        {upgradeable
          ? "Whoever holds this key can replace the program logic. That is normal while iterating on devnet, and it is exactly the trust assumption Phase 3 removes."
          : "No key can change this program. The logic you audit today is the logic that runs forever."}
      </p>
    </div>
  );
}

/* --------------------------------------------------------- Collapsible */

export function Collapsible({ title, subtitle, children, defaultOpen = false }: { title: string; subtitle: string; children: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-surface">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition-colors duration-150 hover:bg-surface-2"
      >
        <span className="flex items-center gap-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-md border border-line bg-surface-2 text-muted">
            <Cpu className="h-4 w-4" />
          </span>
          <span>
            <span className="block text-sm font-medium text-fg">{title}</span>
            <span className="block text-xs text-subtle">{subtitle}</span>
          </span>
        </span>
        <ChevronDown className={cn("h-4 w-4 shrink-0 text-subtle transition-transform duration-200", open && "rotate-180")} />
      </button>
      <div className={cn("grid transition-[grid-template-rows] duration-300 ease-out", open ? "grid-rows-[1fr]" : "grid-rows-[0fr]")}>
        <div className="min-h-0 overflow-hidden">
          <div className="border-t border-line p-5">{children}</div>
        </div>
      </div>
    </div>
  );
}

export function InternalsPanel() {
  return (
    <Collapsible title="Under the Hood" subtitle="Live program metadata, IDL and Rust account constraints">
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-3">
          <ProgramFacts />
          <VerifyCommands />
        </div>
        <IdlViewer />
      </div>
      <div className="mt-6">
        <SecurityGuarantees />
      </div>
    </Collapsible>
  );
}
