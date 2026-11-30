"use client";

import Link from "next/link";
import { ArrowRight, ArrowUpRight, Bug, Swords } from "lucide-react";
import { useNetwork } from "@/context/network-context";
import { MEASURED_COMPUTE_UNITS, PROGRAM_ID_STRING } from "@/lib/config";
import { formatNumber, shortAddress } from "@/lib/format";
import { CopyButton, Skeleton, StatusDot } from "../ui/primitives";
import { SpotlightCard } from "../ui/spotlight-card";

const SIMULATOR_HREF = "/vault#attack-simulator";

const BENTO = [
  { label: "Drain risk", value: "0%", foot: "signer passed read-only", accent: true },
  { label: "Pre-flight", value: `${formatNumber(MEASURED_COMPUTE_UNITS.deposit)} CU`, foot: "simulateTransaction on devnet" },
];

function AttackBento() {
  return (
    <Link href={SIMULATOR_HREF} className="col-span-2 block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60">
      <SpotlightCard className="h-full">
        <div className="flex min-h-[168px] flex-col justify-between gap-4 p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-2 font-mono text-2xs uppercase tracking-wider text-accent">
              <Swords className="h-3.5 w-3.5" /> Live Devnet Attack Simulator
            </p>
            <span className="inline-flex items-center gap-1 font-mono text-2xs text-subtle transition-colors group-hover:text-fg">
              Run it <ArrowUpRight className="h-3 w-3" />
            </span>
          </div>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <p className="font-mono text-[2rem] font-medium leading-none tracking-tight text-accent">4 / 4 rejected</p>
            <ul className="flex flex-wrap gap-1.5 font-mono text-2xs">
              <li className="rounded border border-accent-line bg-accent-soft px-1.5 py-0.5 text-accent">ConstraintSeeds 2006</li>
              <li className="rounded border border-accent-line bg-accent-soft px-1.5 py-0.5 text-accent">ConstraintHasOne 2001</li>
            </ul>
          </div>
          <p className="font-mono text-2xs text-subtle">Real exploit transactions · executed by a devnet validator · rejected by the Rust program</p>
        </div>
      </SpotlightCard>
    </Link>
  );
}

function ProofStrip() {
  const { telemetry, metadata } = useNetwork();
  return (
    <dl className="mt-10 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line font-mono text-xs sm:grid-cols-4">
      <div className="bg-surface px-3 py-2.5">
        <dt className="text-2xs uppercase tracking-wider text-subtle">Program</dt>
        <dd className="mt-1 flex items-center gap-0.5 text-fg">
          {shortAddress(PROGRAM_ID_STRING, 4, 4)}
          <CopyButton value={PROGRAM_ID_STRING} label="Program ID" />
        </dd>
      </div>
      <div className="bg-surface px-3 py-2.5">
        <dt className="text-2xs uppercase tracking-wider text-subtle">Devnet RPC</dt>
        <dd className="mt-1 flex h-6 items-center gap-2 text-fg tabular-nums">
          <StatusDot tone={telemetry.status === "online" ? "accent" : telemetry.status === "offline" ? "danger" : "neutral"} />
          {telemetry.latencyMs !== null ? `${telemetry.latencyMs}ms` : <Skeleton className="h-3.5 w-12" />}
        </dd>
      </div>
      <div className="bg-surface px-3 py-2.5">
        <dt className="text-2xs uppercase tracking-wider text-subtle">Last deploy</dt>
        <dd className="mt-1 flex h-6 items-center text-fg tabular-nums">
          {metadata === undefined ? <Skeleton className="h-3.5 w-24" /> : metadata?.lastDeploySlot ? `#${formatNumber(metadata.lastDeploySlot)}` : "—"}
        </dd>
      </div>
      <div className="bg-surface px-3 py-2.5">
        <dt className="text-2xs uppercase tracking-wider text-subtle">Upgrade authority</dt>
        <dd className="mt-1 flex h-6 items-center text-fg">
          {metadata === undefined ? <Skeleton className="h-3.5 w-24" /> : metadata?.upgradeAuthority ? <span className="text-warn">disclosed</span> : <span className="text-accent">immutable</span>}
        </dd>
      </div>
    </dl>
  );
}

export function Hero() {
  return (
    <section className="relative">
      <div className="pointer-events-none absolute inset-x-0 -top-24 h-[420px] bg-[radial-gradient(ellipse_60%_50%_at_30%_0%,rgba(16,185,129,0.08),transparent_70%)]" />
      <div className="relative mx-auto grid max-w-[1440px] gap-12 px-4 pb-16 pt-14 sm:px-6 sm:pt-20 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-center lg:gap-16 lg:pb-24">
        <div>
          <p className="inline-flex items-center gap-2 rounded-md border border-line bg-surface px-2.5 py-1 font-mono text-2xs uppercase tracking-wider text-muted">
            <StatusDot tone="accent" />
            Live on Solana Devnet · Anchor 0.29
          </p>
          <h1 className="mt-6 max-w-2xl text-balance text-4xl font-semibold leading-[1.05] tracking-tight text-fg sm:text-5xl lg:text-[3.5rem]">
            Stop signing transactions you can&apos;t read.
          </h1>
          <p className="mt-6 max-w-xl text-pretty text-base leading-relaxed text-muted">
            Wallets still ask you to approve opaque instruction bytes. AegisVault decodes every instruction, re-derives the vault
            address from its seeds, and fires real attacks at the live program, before your wallet ever opens.
          </p>
          <Link
            href={SIMULATOR_HREF}
            className="group mt-6 flex max-w-xl items-start gap-3 rounded-lg border border-accent-line bg-accent-soft p-3.5 transition-colors duration-150 hover:border-accent"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-accent/15 text-accent">
              <Swords className="h-4 w-4" />
            </span>
            <span className="min-w-0 text-sm leading-relaxed text-muted">
              <span className="font-medium text-fg">Live Devnet Attack Simulator.</span> Fire real exploit attempts at the deployed Solana
              contract and watch its Rust PDA constraints reject them on-chain. Not a mockup: the verdict comes back from a devnet
              validator.
            </span>
            <ArrowUpRight className="mt-1 h-4 w-4 shrink-0 text-accent transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </Link>
          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
            <Link
              href="/vault"
              className="inline-flex h-12 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-accent px-5 text-sm font-medium text-[#03130D] transition-colors duration-150 hover:bg-[#34D399]"
            >
              Launch Vault App
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href={SIMULATOR_HREF}
              className="inline-flex h-12 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-accent-line bg-surface-2 px-5 text-sm font-medium text-fg transition-colors duration-150 hover:border-accent"
            >
              <Bug className="h-4 w-4 text-accent" />
              Test Attack Simulator
            </Link>
          </div>
          <Link href="/about" className="mt-4 inline-flex items-center gap-1 text-sm text-subtle transition-colors duration-150 hover:text-fg">
            How it works <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <ProofStrip />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <AttackBento />
          {BENTO.map((item) => (
            <SpotlightCard key={item.label}>
              <div className="flex h-full min-h-[132px] flex-col justify-between p-5">
                <p className="font-mono text-2xs uppercase tracking-wider text-subtle">{item.label}</p>
                <p className={`font-mono text-[1.75rem] font-medium leading-none tracking-tight ${item.accent ? "text-accent" : "text-fg"}`}>{item.value}</p>
                <p className="font-mono text-2xs text-subtle">{item.foot}</p>
              </div>
            </SpotlightCard>
          ))}
          <SpotlightCard className="col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-3 p-5">
              <div>
                <p className="font-mono text-2xs uppercase tracking-wider text-subtle">PDA seeds</p>
                <p className="mt-2 font-mono text-lg text-fg">[&quot;vault&quot;, signer]</p>
              </div>
              <p className="font-mono text-2xs text-subtle">re-derived on every call · no private key</p>
            </div>
          </SpotlightCard>
        </div>
      </div>
    </section>
  );
}
