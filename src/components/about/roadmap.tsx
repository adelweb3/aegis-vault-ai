"use client";

import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/format";
import { Badge, type Tone } from "../ui/primitives";

const PHASES: Array<{ phase: string; title: string; status: string; tone: Tone; summary: string; items: string[] }> = [
  {
    phase: "Phase 1",
    title: "Core Anchor PDA & Pre-Sign Engine",
    status: "Shipped · Devnet",
    tone: "accent",
    summary: "The foundation: a signer-bound vault program and an auditor that explains every instruction before it is signed.",
    items: [
      'Anchor program with vaults at ["vault", user.key()] and has_one owner checks',
      "IDL-driven pre-sign auditor: instruction, accounts, state diff, rule checks",
      "Pre-flight simulateTransaction and a four-scenario live attack simulator",
      "Sandbox mode with fault injection for wallet-free demos",
    ],
  },
  {
    phase: "Phase 2",
    title: "SPL Token & Multi-Vault Support",
    status: "Next",
    tone: "warn",
    summary: "From an accounting counter to real assets, without giving up the isolation model.",
    items: [
      "SPL and Token-2022 deposits into PDA-owned associated token accounts",
      "Multiple named vaults per wallet via an index seed",
      "close_vault instruction so owners can reclaim the rent deposit",
      "Indexed history with decoded instructions and balance deltas",
    ],
  },
  {
    phase: "Phase 3",
    title: "Mainnet Audit & Immutable Program Lock",
    status: "Planned",
    tone: "neutral",
    summary: "Remove the last trust assumption: who can change the code.",
    items: [
      "Independent security audit with a published report",
      "Verifiable build so the on-chain binary matches the public source",
      "Mainnet-beta deployment",
      "Upgrade authority moved to a timelocked multisig, then revoked with --final",
    ],
  },
];

/** Vertical timeline whose spine fills with emerald as the reader scrolls through it. */
export function Roadmap() {
  const containerRef = useRef<HTMLOListElement | null>(null);
  const nodeRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const [progress, setProgress] = useState(0);
  const [reached, setReached] = useState<boolean[]>(PHASES.map(() => false));

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const container = containerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      const anchor = window.innerHeight * 0.62;
      const value = Math.min(1, Math.max(0, (anchor - rect.top) / rect.height));
      setProgress(value);
      setReached(
        nodeRefs.current.map((node) => {
          if (!node) return false;
          return node.getBoundingClientRect().top + node.offsetHeight / 2 <= anchor;
        }),
      );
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
  }, []);

  return (
    <ol ref={containerRef} className="relative space-y-10 pl-12">
      <span aria-hidden className="absolute bottom-2 left-[15px] top-2 w-px bg-line" />
      <span
        aria-hidden
        className="absolute left-[15px] top-2 w-px origin-top bg-accent shadow-[0_0_12px_rgba(16,185,129,0.6)]"
        style={{ height: `calc((100% - 1rem) * ${progress})` }}
      />
      {PHASES.map((phase, index) => {
        const active = reached[index] ?? false;
        return (
          <li key={phase.phase} className="relative">
            <span
              ref={(node) => {
                nodeRefs.current[index] = node;
              }}
              className={cn(
                "absolute -left-12 top-0.5 flex h-8 w-8 items-center justify-center rounded-full border font-mono text-2xs transition-colors duration-300",
                active ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface text-subtle",
              )}
            >
              {active && phase.tone === "accent" ? <Check className="h-3.5 w-3.5" /> : `0${index + 1}`}
            </span>
            <div
              className={cn(
                "rounded-xl border bg-surface p-5 transition-[border-color,opacity,transform] duration-500",
                active ? "border-line-strong opacity-100" : "translate-y-1 border-line opacity-60",
              )}
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-2xs uppercase tracking-wider text-subtle">{phase.phase}</span>
                <Badge tone={phase.tone}>{phase.status}</Badge>
              </div>
              <h3 className="mt-2 text-lg font-semibold tracking-tight text-fg">{phase.title}</h3>
              <p className="mt-1 text-sm text-muted">{phase.summary}</p>
              <ul className="mt-4 space-y-2">
                {phase.items.map((item) => (
                  <li key={item} className="flex gap-2.5 text-sm text-muted">
                    <span className={cn("mt-2 h-1 w-1 shrink-0 rounded-full", phase.tone === "accent" ? "bg-accent" : "bg-subtle")} />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
