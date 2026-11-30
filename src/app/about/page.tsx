import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { InternalsPanel, TableOfContents, UpgradeAuthorityStatus } from "@/components/about/about-client";
import { FlowDiagram } from "@/components/about/internals";
import { PdaCalculator } from "@/components/about/pda-calculator";
import { Roadmap } from "@/components/about/roadmap";

export const metadata: Metadata = {
  title: "How It Works & Roadmap",
  description:
    "How AegisVault's user-derived PDAs, pre-sign auditing and live attack verification work on Solana, why upgrade authority matters, and what ships next.",
};

const SECTIONS = [
  { id: "problem", label: "The blind-signing problem" },
  { id: "flow", label: "How a transaction flows" },
  { id: "pda", label: "Your vault outlives this site" },
  { id: "calculator", label: "Live PDA calculator" },
  { id: "upgrade-authority", label: "Upgrade authority" },
  { id: "roadmap", label: "Roadmap" },
  { id: "internals", label: "Under the hood" },
];

const RECOVERY_SNIPPET = `import { PublicKey, SystemProgram } from "@solana/web3.js";
import { AnchorProvider, BN, Program } from "@coral-xyz/anchor"; // 0.29
import idl from "./ai_vault.json";

const PROGRAM_ID = new PublicKey("27tf1szQ4Sq2Ab4MzQEDvZKdGJJDgvdKii8jSWZcWkhe");
const [vault] = PublicKey.findProgramAddressSync(
  [Buffer.from("vault"), wallet.publicKey.toBuffer()],
  PROGRAM_ID,
);

const program = new Program(idl, PROGRAM_ID, provider);
await program.methods
  .withdrawPoints(new BN(50))
  .accounts({ vault, owner: wallet.publicKey, user: wallet.publicKey })
  .rpc(); // no AegisVault server involved`;

function Section({ id, eyebrow, title, children }: { id: string; eyebrow: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 border-t border-line py-14 first:border-t-0 first:pt-0">
      <p className="font-mono text-2xs uppercase tracking-[0.16em] text-accent">{eyebrow}</p>
      <h2 className="mt-3 text-balance text-2xl font-semibold tracking-tight text-fg sm:text-3xl">{title}</h2>
      <div className="mt-5 space-y-5 text-[15px] leading-relaxed text-muted">{children}</div>
    </section>
  );
}

function Aside({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-4">
      <p className="font-mono text-2xs uppercase tracking-wider text-subtle">{label}</p>
      <div className="mt-2 text-sm leading-relaxed text-muted">{children}</div>
    </div>
  );
}

function Code({ children }: { children: ReactNode }) {
  return <code className="rounded border border-line bg-surface px-1 py-px font-mono text-[13px] text-fg">{children}</code>;
}

export default function AboutPage() {
  return (
    <main className="mx-auto max-w-[1180px] px-4 pb-10 pt-12 sm:px-6 sm:pt-16">
      <header className="max-w-3xl">
        <p className="font-mono text-2xs uppercase tracking-[0.16em] text-subtle">About · Architecture · Roadmap</p>
        <h1 className="mt-4 text-balance text-4xl font-semibold tracking-tight text-fg sm:text-5xl">How AegisVault works, and why you can verify every claim.</h1>
        <p className="mt-5 text-pretty text-lg leading-relaxed text-muted">
          Written for two readers at once: founders who need the guarantees in plain English, and Solana engineers who want the seeds,
          the constraints and the failure codes.
        </p>
      </header>

      <div className="mt-14 grid gap-12 lg:grid-cols-[200px_minmax(0,1fr)]">
        <aside className="hidden lg:block">
          <TableOfContents items={SECTIONS} />
        </aside>

        <article className="min-w-0 max-w-[820px]">
          <Section id="problem" eyebrow="01 · The problem" title="Most signatures on Solana are blind.">
            <p>
              A Solana transaction is a list of instructions: a program ID, a set of accounts and a blob of bytes. Unless a wallet knows the
              program, it can only show you that blob. Users approve anyway, because the alternative is not using the app at all. That habit
              is what drainers exploit.
            </p>
            <p>
              AegisVault takes the opposite position. Nothing reaches your wallet until the interface has decoded the instruction against
              the program&apos;s IDL, confirmed which accounts can be written, re-derived the vault address and simulated the exact
              transaction against the live program.
            </p>
            <Aside label="For engineers">
              The auditor is deterministic and runs offline. Every claim comes from the IDL&apos;s <Code>isMut</Code> /{" "}
              <Code>isSigner</Code> flags, the program&apos;s rules and the current account state. An LLM is optional, and only narrates.
            </Aside>
          </Section>

          <Section id="flow" eyebrow="02 · Architecture" title="How a transaction flows.">
            <p>
              Five hops, one direction. The pre-sign layer sits between the interface and the wallet, which is the only place an audit can
              still change the outcome.
            </p>
            <FlowDiagram />
          </Section>

          <Section id="pda" eyebrow="03 · Custody" title="Your vault outlives this website.">
            <p>
              Your vault is not a row in our database. It is an account on Solana whose address is computed from two public inputs: the
              string <Code>&quot;vault&quot;</Code> and your wallet&apos;s public key, combined with the program ID. That derivation is
              deterministic. Anyone, anywhere, can recompute it and get the same address.
            </p>
            <p>
              If this frontend went offline tomorrow, nothing about your vault would change. The program and its state live on-chain, the IDL
              is public, and any client can rebuild the exact instruction. Today the vault holds a point balance; SPL assets arrive in Phase 2
              with the same isolation.
            </p>
            <div className="overflow-hidden rounded-xl border border-line bg-bg">
              <div className="border-b border-line px-4 py-2 font-mono text-2xs text-subtle">recover-without-aegisvault.ts</div>
              <pre className="overflow-auto p-4 font-mono text-xs leading-relaxed text-muted">{RECOVERY_SNIPPET}</pre>
            </div>
            <Aside label="Why only you can sign">
              A PDA is pushed off the ed25519 curve with a bump seed, so no private key exists for it. The program re-derives{" "}
              <Code>[&quot;vault&quot;, signer]</Code> on every deposit and withdrawal. A different signer lands on a different address and
              the call fails with <Code>ConstraintSeeds (2006)</Code>. A swapped owner account fails with <Code>ConstraintHasOne (2001)</Code>.
            </Aside>
          </Section>

          <Section id="calculator" eyebrow="04 · Try it" title="Compute any wallet's vault address.">
            <p>
              Paste a public key and the PDA is derived in your browser, with the same function the program uses on-chain. Then check devnet to
              see whether that vault has been initialized.
            </p>
            <PdaCalculator />
          </Section>

          <Section id="upgrade-authority" eyebrow="05 · Trust" title="Upgrade authority, stated plainly.">
            <p>
              Solana programs deployed with the upgradeable loader keep an <em className="not-italic text-fg">upgrade authority</em>: one key
              that can replace the program&apos;s code. Every guarantee on this site holds for the code that is deployed. An upgrade authority
              could ship different code.
            </p>
            <p>
              Most projects leave this unsaid. We read it from the chain and show it. The path to removing it is explicit: an audit, a
              verifiable build, then <Code>solana program set-upgrade-authority --final</Code>, after which the program can never change.
            </p>
            <UpgradeAuthorityStatus />
          </Section>

          <Section id="roadmap" eyebrow="06 · Roadmap" title="What ships next.">
            <p>Each phase removes a limitation or a trust assumption. Scroll to follow the timeline.</p>
            <div className="pt-4">
              <Roadmap />
            </div>
          </Section>

          <Section id="internals" eyebrow="07 · Internals" title="Under the hood.">
            <p>Raw facts for reviewers: program accounts read live from devnet, the contract interface, and the Rust constraints behind each guarantee.</p>
            <InternalsPanel />
          </Section>

          <div className="mt-4 flex flex-col items-start gap-3 rounded-xl border border-line bg-surface p-6 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted">Seen enough theory? The console runs on the deployed program.</p>
            <Link
              href="/vault"
              className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-lg bg-accent px-4 text-sm font-medium text-[#03130D] transition-colors duration-150 hover:bg-[#34D399]"
            >
              Launch Vault App <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </article>
      </div>
    </main>
  );
}
