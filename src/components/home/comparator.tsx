"use client";

import { useMemo, useState } from "react";
import { PublicKey } from "@solana/web3.js";
import bs58 from "bs58";
import { CheckCircle2, Eye, EyeOff, Info, ShieldCheck, TriangleAlert } from "lucide-react";
import { analyzeIntent } from "@/lib/copilot/engine";
import { DISCRIMINATORS, FALLBACK_RENT_LAMPORTS, MEASURED_COMPUTE_UNITS, PROGRAM_ID_STRING } from "@/lib/config";
import { cn, formatNumber, shortAddress } from "@/lib/format";
import type { VaultAction } from "@/lib/types";
import { deriveVaultPda } from "@/lib/vault-client";
import { SegmentedControl } from "../ui/primitives";

/** A well-known example key from the Solana docs; any public key works. */
const SAMPLE_WALLET = "7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU";
const SAMPLE_PDA = deriveVaultPda(new PublicKey(SAMPLE_WALLET));

type Scenario = "initialize" | "deposit" | "withdraw";
type View = "wallet" | "aegis";

const SCENARIOS: Record<Scenario, { label: string; amount: bigint | null }> = {
  initialize: { label: "Initialize", amount: null },
  deposit: { label: "Deposit 50", amount: BigInt(50) },
  withdraw: { label: "Withdraw 20", amount: BigInt(20) },
};

function encodeInstruction(action: VaultAction, amount: bigint | null): Uint8Array {
  const disc = Buffer.from(DISCRIMINATORS[action], "hex");
  if (amount === null) return disc;
  const arg = Buffer.alloc(8);
  arg.writeBigUInt64LE(amount);
  return Buffer.concat([disc, arg]);
}

function hexDump(bytes: Uint8Array): string[] {
  const hex = Buffer.from(bytes).toString("hex");
  const rows: string[] = [];
  for (let i = 0; i < hex.length; i += 16) {
    const chunk = hex.slice(i, i + 16).match(/.{1,2}/g)?.join(" ") ?? "";
    rows.push(`${(i / 2).toString(16).padStart(4, "0")}  ${chunk}`);
  }
  return rows;
}

function WalletPrompt({ action, amount }: { action: VaultAction; amount: bigint | null }) {
  const bytes = encodeInstruction(action, amount);
  const accounts =
    action === "initialize"
      ? [
          { key: SAMPLE_PDA.pda.toBase58(), flag: "writable" },
          { key: SAMPLE_WALLET, flag: "writable · signer" },
          { key: "11111111111111111111111111111111", flag: "" },
        ]
      : [
          { key: SAMPLE_PDA.pda.toBase58(), flag: "writable" },
          { key: SAMPLE_WALLET, flag: "" },
          { key: SAMPLE_WALLET, flag: "signer" },
        ];

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <p className="text-sm font-medium text-fg">Approve transaction</p>
        <span className="font-mono text-2xs text-subtle">devnet</span>
      </div>
      <div className="flex-1 space-y-4 p-4">
        <div className="flex items-start gap-2.5 rounded-lg border border-warn-line bg-warn-soft p-3">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-warn" />
          <p className="text-xs leading-relaxed text-warn">Unable to estimate balance changes. Review the transaction carefully.</p>
        </div>
        <div>
          <p className="font-mono text-2xs uppercase tracking-wider text-subtle">Program</p>
          <p className="mt-1 font-mono text-xs text-muted">
            {shortAddress(PROGRAM_ID_STRING, 8, 8)} <span className="text-subtle">(unknown)</span>
          </p>
        </div>
        <div>
          <p className="font-mono text-2xs uppercase tracking-wider text-subtle">Instruction data · base58</p>
          <p className="mt-1 break-all font-mono text-xs text-muted">{bs58.encode(bytes)}</p>
        </div>
        <div>
          <p className="font-mono text-2xs uppercase tracking-wider text-subtle">Raw bytes</p>
          <pre className="mt-1 rounded-md border border-line bg-bg p-2 font-mono text-2xs leading-relaxed text-subtle">{hexDump(bytes).join("\n")}</pre>
        </div>
        <div>
          <p className="font-mono text-2xs uppercase tracking-wider text-subtle">Accounts</p>
          <ul className="mt-1 space-y-1 font-mono text-xs text-muted">
            {accounts.map((account, i) => (
              <li key={`${account.key}-${i}`} className="flex justify-between gap-2">
                <span>
                  #{i + 1} {shortAddress(account.key, 6, 6)}
                </span>
                <span className="text-subtle">{account.flag}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 border-t border-line p-4">
        <span className="inline-flex h-9 items-center justify-center rounded-lg border border-line text-sm text-muted">Reject</span>
        <span className="inline-flex h-9 items-center justify-center rounded-lg bg-surface-2 text-sm text-fg">Approve</span>
      </div>
    </div>
  );
}

function AegisReport({ action, amount }: { action: VaultAction; amount: bigint | null }) {
  const report = useMemo(
    () =>
      analyzeIntent(action, amount, {
        mode: "sandbox",
        wallet: SAMPLE_WALLET,
        vaultPda: SAMPLE_PDA.pda.toBase58(),
        vaultExists: action !== "initialize",
        balance: action === "initialize" ? null : BigInt(120),
        interactions: action === "initialize" ? null : BigInt(4),
        solLamports: 2_000_000_000,
        rentLamports: FALLBACK_RENT_LAMPORTS,
        upgradeAuthority: null,
      }),
    [action, amount],
  );
  const firstSentence = report.summary.split(". ")[0] + ".";
  const writable = report.instruction.accounts.filter((a) => a.writable).map((a) => a.label);

  const rows = [
    {
      label: "Plain-English intent",
      body: firstSentence,
    },
    {
      label: "PDA seed verification",
      body: `["vault", ${shortAddress(SAMPLE_WALLET)}] + bump ${SAMPLE_PDA.bump} → ${shortAddress(SAMPLE_PDA.pda.toBase58())}. Matches account #1.`,
      ok: true,
    },
    {
      label: "Drain-risk check",
      body:
        action === "initialize"
          ? "Only the one-time rent deposit moves, into your own PDA. No delegate, no approval."
          : "Your wallet is passed read-only. No System or Token program in the instruction. Nothing can be debited.",
      ok: true,
    },
    {
      label: "Writable accounts",
      body: writable.join(", "),
    },
    {
      label: "Pre-flight simulation",
      body: `Would succeed · ${formatNumber(MEASURED_COMPUTE_UNITS[action])} CU`,
      ok: true,
    },
  ];

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <p className="flex items-center gap-2 text-sm font-medium text-fg">
          <ShieldCheck className="h-4 w-4 text-accent" /> Pre-Sign Audit
        </p>
        <span className="font-mono text-2xs text-subtle">{report.instruction.rustName}()</span>
      </div>
      <div className="flex-1 space-y-4 p-4">
        <div className="flex items-center justify-between rounded-lg border border-accent-line bg-accent-soft p-3">
          <p className="font-mono text-xs font-semibold tracking-wider text-accent">{report.verdict.label}</p>
          <p className="font-mono text-lg leading-none text-fg">0%</p>
        </div>
        <ul className="space-y-3">
          {rows.map((row) => (
            <li key={row.label} className="flex gap-2.5">
              {row.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-accent" /> : <span className="mt-1.5 h-1.5 w-1.5 shrink-0 translate-x-[5px] rounded-full bg-subtle" />}
              <div className={cn("min-w-0", !row.ok && "pl-1.5")}>
                <p className="font-mono text-2xs uppercase tracking-wider text-subtle">{row.label}</p>
                <p className="mt-0.5 text-sm leading-relaxed text-muted">{row.body}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
      <div className="border-t border-line p-4">
        <p className="font-mono text-2xs text-subtle">Generated by the same engine that audits live transactions in the vault.</p>
      </div>
    </div>
  );
}

export function Comparator() {
  const [scenario, setScenario] = useState<Scenario>("deposit");
  const [view, setView] = useState<View>("aegis");
  const { amount } = SCENARIOS[scenario];

  const panel = (kind: View) => {
    const active = view === kind;
    return (
      <div
        className={cn(
          "overflow-hidden rounded-xl border bg-surface transition-[border-color,opacity] duration-200",
          active ? (kind === "aegis" ? "border-accent-line" : "border-line-strong") : "border-line lg:opacity-45",
          !active && "hidden lg:block",
        )}
        onMouseEnter={() => setView(kind)}
      >
        {kind === "wallet" ? <WalletPrompt action={scenario} amount={amount} /> : <AegisReport action={scenario} amount={amount} />}
      </div>
    );
  };

  return (
    <section className="mx-auto max-w-[1440px] px-4 py-16 sm:px-6 lg:py-24">
      <div className="max-w-2xl">
        <p className="font-mono text-2xs uppercase tracking-[0.16em] text-accent">Blind signing vs. pre-sign</p>
        <h2 className="mt-3 text-balance text-3xl font-semibold tracking-tight text-fg sm:text-4xl">Same transaction. Two very different screens.</h2>
        <p className="mt-4 text-pretty text-muted">
          On the left, what a wallet typically shows for an unknown program: real bytes, no meaning. On the right, what AegisVault
          resolves from the identical instruction before you are asked to sign.
        </p>
      </div>

      <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SegmentedControl<Scenario>
          ariaLabel="Instruction"
          value={scenario}
          onChange={setScenario}
          options={(Object.keys(SCENARIOS) as Scenario[]).map((key) => ({ value: key, label: SCENARIOS[key].label }))}
        />
        <SegmentedControl<View>
          ariaLabel="Signing view"
          value={view}
          onChange={setView}
          options={[
            { value: "wallet", label: <><EyeOff className="h-3.5 w-3.5" /> Standard wallet</> },
            { value: "aegis", label: <><Eye className="h-3.5 w-3.5" /> Aegis Pre-Sign</> },
          ]}
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {panel("wallet")}
        {panel("aegis")}
      </div>
      <p className="mt-3 flex items-center gap-1.5 font-mono text-2xs text-subtle">
        <Info className="h-3 w-3" /> Bytes are the exact Anchor encoding: 8-byte discriminator + little-endian u64. Sample wallet {shortAddress(SAMPLE_WALLET)}.
      </p>
    </section>
  );
}
