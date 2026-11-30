import Link from "next/link";
import { ArrowRight, Bug, Fingerprint, ScanSearch } from "lucide-react";
import type { ReactNode } from "react";
import { AttackSimulator } from "../copilot/attack-simulator";
import { SpotlightCard } from "../ui/spotlight-card";

const PILLARS: Array<{ icon: ReactNode; title: string; body: string; fact: string }> = [
  {
    icon: <Fingerprint className="h-4 w-4" />,
    title: "Non-Custodial PDA Isolation",
    body:
      "Each vault is a program-derived address computed from your public key. It has no private key, not even for the deployer, and the program only writes to it when the matching wallet signs.",
    fact: 'seeds = ["vault", user.key()]',
  },
  {
    icon: <ScanSearch className="h-4 w-4" />,
    title: "Pre-Sign Instruction Auditing",
    body:
      "Before Phantom opens, the copilot names the exact Anchor instruction, lists every account with its writable and signer flags, predicts the state diff and checks the program's own rules.",
    fact: "IDL-derived · deterministic · offline-capable",
  },
  {
    icon: <Bug className="h-4 w-4" />,
    title: "Live On-Chain Attack Verification",
    body:
      "Claims are cheap. A freshly generated attacker key tries to withdraw from, spoof and write to a vault, and the deployed program's rejection comes straight back from devnet.",
    fact: "ConstraintSeeds 2006 · ConstraintHasOne 2001",
  },
];

export function Pillars() {
  return (
    <section className="mx-auto max-w-[1440px] px-4 py-16 sm:px-6 lg:py-24">
      <div className="max-w-2xl">
        <p className="font-mono text-2xs uppercase tracking-[0.16em] text-accent">Security model</p>
        <h2 className="mt-3 text-balance text-3xl font-semibold tracking-tight text-fg sm:text-4xl">Three guarantees, each one verifiable.</h2>
        <p className="mt-4 text-pretty text-muted">Start with the one most products only claim: try to break the contract yourself.</p>
      </div>
      <div id="live-attack" className="mt-10 scroll-mt-24">
        <AttackSimulator variant="featured" />
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-3">
        {PILLARS.map((pillar, index) => (
          <SpotlightCard key={pillar.title}>
            <div className="flex h-full flex-col p-6">
              <div className="flex items-center justify-between">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-surface-2 text-accent">{pillar.icon}</span>
                <span className="font-mono text-2xs text-subtle">0{index + 1}</span>
              </div>
              <h3 className="mt-6 text-lg font-semibold tracking-tight text-fg">{pillar.title}</h3>
              <p className="mt-2 flex-1 text-sm leading-relaxed text-muted">{pillar.body}</p>
              <p className="mt-6 border-t border-line pt-4 font-mono text-2xs text-subtle">{pillar.fact}</p>
            </div>
          </SpotlightCard>
        ))}
      </div>
    </section>
  );
}

export function ClosingCta() {
  return (
    <section className="mx-auto max-w-[1440px] px-4 pb-8 sm:px-6">
      <div className="relative overflow-hidden rounded-2xl border border-line bg-surface px-6 py-12 sm:px-12">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_50%_80%_at_100%_0%,rgba(16,185,129,0.08),transparent_70%)]" />
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-xl">
            <h2 className="text-balance text-2xl font-semibold tracking-tight text-fg sm:text-3xl">Read the instruction before it reads your wallet.</h2>
            <p className="mt-3 text-sm text-muted">No wallet needed for the sandbox. Phantom on Devnet for the real thing.</p>
          </div>
          <Link
            href="/vault"
            className="inline-flex h-12 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-accent px-6 text-sm font-medium text-[#03130D] transition-colors duration-150 hover:bg-[#34D399]"
          >
            Launch Vault App
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}
