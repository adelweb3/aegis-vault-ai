"use client";

import { useEffect, useRef, useState } from "react";
import { Bug, CircleDashed, Loader2, ShieldCheck, ShieldX, Swords } from "lucide-react";
import { useCopilot } from "@/context/copilot-context";
import { cn, shortAddress, timeAgo } from "@/lib/format";
import type { ExploitScenario } from "@/lib/types";
import { Badge } from "../ui/primitives";

/** The four attacks fired at the deployed program, with the rejection each one must produce. */
const SCENARIOS: Array<{ id: string; title: string; vector: string; expected: string }> = [
  { id: "foreign-withdraw", title: "Foreign signer withdraws", vector: "attacker signs withdraw_points on the victim PDA", expected: "ConstraintSeeds 2006" },
  { id: "spoofed-owner", title: "Spoofed owner account", vector: "attacker passes itself as owner and signer", expected: "ConstraintSeeds 2006" },
  { id: "owner-substitution", title: "Owner account substitution", vector: "victim signs, malicious frontend swaps owner", expected: "ConstraintHasOne 2001" },
  { id: "state-griefing", title: "Unauthorized deposit", vector: "attacker writes to the victim balance", expected: "ConstraintSeeds 2006" },
];

function ScenarioRow({ title, vector, expected, result, running }: { title: string; vector: string; expected: string; result?: ExploitScenario; running: boolean }) {
  const pending = !result;
  const rejected = result?.rejected ?? false;
  return (
    <li
      className={cn(
        "flex items-start gap-3 rounded-lg border px-3 py-2.5 transition-colors duration-300",
        pending ? "border-line bg-bg/60" : rejected ? "border-accent-line bg-accent-soft" : "border-danger-line bg-danger-soft",
      )}
    >
      <span className="mt-0.5 shrink-0">
        {pending ? (
          running ? <Loader2 className="h-4 w-4 animate-spin text-muted" /> : <CircleDashed className="h-4 w-4 text-subtle" />
        ) : rejected ? (
          <ShieldCheck className="h-4 w-4 text-accent" />
        ) : (
          <ShieldX className="h-4 w-4 text-danger" />
        )}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
          <p className="text-sm text-fg">{title}</p>
          <p className={cn("font-mono text-2xs font-semibold", pending ? "text-subtle" : rejected ? "text-accent" : "text-danger")}>
            {pending
              ? running
                ? "SIMULATING…"
                : `EXPECT ${expected}`
              : rejected
                ? `REJECTED · ${result.errorName ?? "error"} ${result.errorCode ?? ""}`
                : "NOT REJECTED"}
          </p>
        </div>
        <p className="mt-0.5 font-mono text-2xs text-subtle">{vector}</p>
        {result?.expectedPda && result.suppliedPda ? (
          <p className="mt-1 truncate font-mono text-2xs text-subtle">
            {result.errorCode === 2001
              ? `vault.owner ${shortAddress(result.suppliedPda)} ≠ owner account ${shortAddress(result.expectedPda)}`
              : `supplied PDA ${shortAddress(result.suppliedPda)} ≠ derived ${shortAddress(result.expectedPda)}`}
          </p>
        ) : null}
      </div>
    </li>
  );
}

export function AttackSimulator({ variant = "card" }: { variant?: "card" | "featured" }) {
  const { exploit, runExploit } = useCopilot();
  const running = exploit.status === "running";
  const report = exploit.status === "done" ? exploit.data : null;
  const rejectedCount = report?.scenarios.filter((s) => s.rejected).length ?? 0;
  const [highlight, setHighlight] = useState(false);
  const ref = useRef<HTMLElement | null>(null);

  // Arriving via /vault#attack-simulator: bring the card into view and flash its border once.
  useEffect(() => {
    if (variant !== "card" || window.location.hash !== "#attack-simulator") return;
    const timer = setTimeout(() => {
      ref.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      setHighlight(true);
    }, 150);
    const reset = setTimeout(() => setHighlight(false), 2_400);
    return () => {
      clearTimeout(timer);
      clearTimeout(reset);
    };
  }, [variant]);

  const button = (
    <button
      type="button"
      onClick={() => void runExploit()}
      disabled={running}
      className={cn(
        "inline-flex h-12 w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-accent px-5 text-sm font-semibold text-[#03130D]",
        "transition-colors duration-150 hover:bg-[#34D399] disabled:cursor-wait disabled:bg-accent/50",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 focus-visible:ring-offset-2 focus-visible:ring-offset-bg",
      )}
    >
      {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Bug className="h-4 w-4" />}
      {running ? "Firing attacks at devnet…" : report ? "Simulate Exploit Again" : "Simulate Exploit"}
    </button>
  );

  const scenarioList = (
    <ul className="space-y-2">
      {SCENARIOS.map((scenario) => (
        <ScenarioRow key={scenario.id} {...scenario} result={report?.scenarios.find((s) => s.id === scenario.id)} running={running} />
      ))}
    </ul>
  );

  const footer = (
    <div className="min-h-[1rem] font-mono text-2xs text-subtle">
      {report ? (
        <p className="flex flex-wrap gap-x-3 gap-y-1">
          <span className={rejectedCount === report.scenarios.length ? "text-accent" : "text-danger"}>
            {rejectedCount}/{report.scenarios.length} rejected
          </span>
          <span>{report.source === "devnet" ? "verified against devnet" : "modeled locally"}</span>
          <span>victim {shortAddress(report.victim)} ({report.victimLabel})</span>
          <span>attacker {shortAddress(report.attacker)}</span>
          <span>{timeAgo(report.ranAt)}</span>
        </p>
      ) : exploit.status === "error" ? (
        <p className="text-danger">
          {exploit.error.title}: {exploit.error.detail}
        </p>
      ) : (
        <p>Fresh attacker keypair per run · simulateTransaction · sigVerify off · nothing is signed or sent</p>
      )}
    </div>
  );

  if (variant === "featured") {
    return (
      <div className="relative overflow-hidden rounded-2xl border border-accent-line bg-surface">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_45%_70%_at_0%_0%,rgba(16,185,129,0.09),transparent_70%)]" />
        <div className="relative grid gap-8 p-6 sm:p-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-12">
          <div className="flex flex-col">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="accent">On-chain stress test</Badge>
              <Badge>Not a mockup</Badge>
            </div>
            <h3 className="mt-5 text-balance text-2xl font-semibold tracking-tight text-fg sm:text-3xl">Attack the live contract. Right here.</h3>
            <p className="mt-3 text-pretty text-sm leading-relaxed text-muted">
              Press the button and four real exploit transactions are built against the deployed Anchor program, then executed by a
              Solana Devnet validator through <span className="font-mono text-fg">simulateTransaction</span>. The rejections you see are
              returned by the Rust PDA constraints on-chain, not written into this page.
            </p>
            <div className="mt-6 lg:mt-auto lg:pt-6">{button}</div>
          </div>
          <div className="flex flex-col gap-3">
            {scenarioList}
            {footer}
          </div>
        </div>
      </div>
    );
  }

  return (
    <section
      ref={ref}
      id="attack-simulator"
      className={cn(
        "scroll-mt-24 overflow-hidden rounded-xl border bg-surface transition-[border-color,box-shadow] duration-500",
        highlight ? "border-accent shadow-[0_0_0_4px_rgba(16,185,129,0.15)]" : "border-accent-line",
      )}
      aria-label="Live Devnet Attack Simulator"
    >
      <header className="flex items-start justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-accent-line bg-accent-soft text-accent">
            <Swords className="h-3.5 w-3.5" />
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-medium text-fg">Live Devnet Attack Simulator</h2>
            <p className="truncate text-xs text-subtle">Real exploit attempts against the deployed Rust program</p>
          </div>
        </div>
        <Badge tone="accent">On-chain stress test</Badge>
      </header>
      <div className="space-y-3 p-4 sm:p-5">
        {scenarioList}
        {button}
        {footer}
      </div>
    </section>
  );
}
