"use client";

import { Fragment, type ReactNode } from "react";
import { ArrowDown, ArrowRight, CheckCircle2, Info } from "lucide-react";
import idlJson from "@/idl/ai_vault.json";
import { useNetwork } from "@/context/network-context";
import { useVault } from "@/context/vault-context";
import { explorerAddressUrl, PROGRAM_ID_STRING } from "@/lib/config";
import { formatNumber, shortAddress } from "@/lib/format";
import { Address, CopyButton, KeyValue, Skeleton } from "../ui/primitives";

/* ---------------------------------------------------------- Flow diagram */

const FLOW = [
  { title: "Next.js Frontend", detail: "App Router · TypeScript", tone: "text-fg" },
  { title: "AI Pre-Sign Layer", detail: "audit · simulate · explain", tone: "text-accent" },
  { title: "Phantom Signer", detail: "wallet-adapter · ed25519", tone: "text-fg" },
  { title: "Anchor Program", detail: `devnet · ${shortAddress(PROGRAM_ID_STRING, 4, 4)}`, tone: "text-fg" },
  { title: "User PDA", detail: '["vault", signer]', tone: "text-accent" },
];

export function FlowDiagram() {
  return (
    <div className="flex flex-col items-stretch gap-2 lg:flex-row lg:items-center">
      {FLOW.map((node, index) => (
        <Fragment key={node.title}>
          <div className="flex-1 rounded-lg border border-line bg-bg/60 px-3 py-3">
            <p className="font-mono text-2xs text-subtle">0{index + 1}</p>
            <p className={`mt-1 text-sm font-medium ${node.tone}`}>{node.title}</p>
            <p className="mt-0.5 truncate font-mono text-2xs text-subtle">{node.detail}</p>
          </div>
          {index < FLOW.length - 1 ? (
            <span className="flex shrink-0 justify-center text-subtle">
              <ArrowRight className="hidden h-4 w-4 lg:block" />
              <ArrowDown className="h-4 w-4 lg:hidden" />
            </span>
          ) : null}
        </Fragment>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------ IDL viewer */

function highlightJson(json: string): ReactNode[] {
  const pattern = /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?)/g;
  const nodes: ReactNode[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  let key = 0;
  while ((match = pattern.exec(json)) !== null) {
    if (match.index > last) nodes.push(json.slice(last, match.index));
    if (match[1]) {
      if (match[2]) {
        nodes.push(<span key={key++} className="text-muted">{match[1]}</span>);
        nodes.push(match[2]);
      } else {
        nodes.push(<span key={key++} className="text-accent">{match[1]}</span>);
      }
    } else if (match[3]) {
      nodes.push(<span key={key++} className="text-warn">{match[3]}</span>);
    } else if (match[4]) {
      nodes.push(<span key={key++} className="text-[#7DD3FC]">{match[4]}</span>);
    }
    last = pattern.lastIndex;
  }
  if (last < json.length) nodes.push(json.slice(last));
  return nodes;
}

const IDL_TEXT = JSON.stringify(idlJson, null, 2);
const IDL_NODES = highlightJson(IDL_TEXT);

export function IdlViewer() {
  return (
    <div className="relative overflow-hidden rounded-lg border border-line bg-bg">
      <div className="flex items-center justify-between border-b border-line px-3 py-2">
        <span className="font-mono text-2xs text-subtle">idl/ai_vault.json · Anchor legacy format (0.29)</span>
        <CopyButton value={IDL_TEXT} label="Copy IDL" />
      </div>
      <pre className="max-h-[420px] overflow-auto p-3 font-mono text-2xs leading-relaxed text-subtle [scrollbar-width:thin]">
        <code>{IDL_NODES}</code>
      </pre>
    </div>
  );
}

/* ----------------------------------------------------- Rust constraints */

const RUST_SNIPPET = `#[derive(Accounts)]
pub struct DepositPoints<'info> {
    #[account(
        mut,
        seeds = [b"vault", user.key().as_ref()],
        bump,
        has_one = owner,
    )]
    pub vault: Account<'info, VaultAccount>,
    /// CHECK: compared with vault.owner by has_one
    pub owner: UncheckedAccount<'info>,
    pub user: Signer<'info>,
}

#[account]
pub struct VaultAccount {
    pub owner: Pubkey,      // 32
    pub balance: u64,       // 8
    pub interactions: u64,  // 8
}`;

const GUARANTEES = [
  { title: "Signer-bound PDA", detail: 'seeds = ["vault", user.key()]: a foreign signer re-derives a different PDA → ConstraintSeeds (2006).' },
  { title: "Owner binding", detail: "has_one = owner: a substituted owner account → ConstraintHasOne (2001)." },
  { title: "Amount validation", detail: "amount == 0 → InvalidAmount (6000); withdraw > balance → InsufficientFunds (6001)." },
  { title: "No value transfer surface", detail: "deposit / withdraw take no System or Token program; the signer is read-only, so it cannot be debited." },
  { title: "No admin key", detail: "There is no admin instruction or privileged signer in the IDL; the PDA has no private key." },
];

export function SecurityGuarantees() {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <ul className="space-y-3">
        {GUARANTEES.map((item) => (
          <li key={item.title} className="flex gap-2.5">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
            <div>
              <p className="text-sm text-fg">{item.title}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-subtle">{item.detail}</p>
            </div>
          </li>
        ))}
        <li className="flex gap-2.5 rounded-lg border border-line bg-bg/60 p-2.5">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
          <p className="text-xs leading-relaxed text-subtle">
            Each constraint above was verified by simulating crafted transactions against the deployed program on devnet.
            Run the adversarial simulation in the copilot to reproduce it.
          </p>
        </li>
      </ul>
      <div className="overflow-hidden rounded-lg border border-line bg-bg">
        <div className="flex items-center justify-between border-b border-line px-3 py-2">
          <span className="font-mono text-2xs text-subtle">Account constraints · reconstructed from IDL + devnet behavior</span>
          <CopyButton value={RUST_SNIPPET} label="Copy snippet" />
        </div>
        <pre className="overflow-auto p-3 font-mono text-2xs leading-relaxed text-muted">{RUST_SNIPPET}</pre>
      </div>
    </div>
  );
}

/* --------------------------------------------------------- Program facts */

export function ProgramFacts() {
  const { metadata, telemetry } = useNetwork();
  const vault = useVault();
  const loading = metadata === undefined;

  const value = (node: ReactNode) => (loading ? <Skeleton className="h-4 w-28" /> : node);

  return (
    <div className="divide-y divide-line rounded-lg border border-line bg-bg/60 px-3">
      <KeyValue label="Program ID">
        <Address value={PROGRAM_ID_STRING} href={explorerAddressUrl(PROGRAM_ID_STRING)} />
      </KeyValue>
      <KeyValue label="Executable">
        {value(<span className="font-mono text-xs text-fg">{metadata?.executable ? "true" : "false"}</span>)}
      </KeyValue>
      <KeyValue label="Loader">{value(<span className="font-mono text-xs text-muted">{shortAddress(metadata?.loader, 8, 4)}</span>)}</KeyValue>
      <KeyValue label="ProgramData">
        {value(<Address value={metadata?.programDataAddress ?? null} href={metadata?.programDataAddress ? explorerAddressUrl(metadata.programDataAddress) : undefined} />)}
      </KeyValue>
      <KeyValue label="Upgrade authority">
        {value(
          metadata?.upgradeAuthority ? (
            <Address value={metadata.upgradeAuthority} href={explorerAddressUrl(metadata.upgradeAuthority)} />
          ) : (
            <span className="font-mono text-xs text-accent">none · immutable</span>
          ),
        )}
      </KeyValue>
      <KeyValue label="Last deploy slot">
        {value(<span className="font-mono text-xs text-fg">{metadata?.lastDeploySlot ? `#${formatNumber(metadata.lastDeploySlot)}` : "—"}</span>)}
      </KeyValue>
      <KeyValue label="Binary size">
        {value(<span className="font-mono text-xs text-fg">{metadata?.binarySize ? `${formatNumber(metadata.binarySize)} bytes` : "—"}</span>)}
      </KeyValue>
      <KeyValue label="Rent · VaultAccount">
        <span className="font-mono text-xs text-fg">{formatNumber(vault.rentLamports)} lamports</span>
      </KeyValue>
      <KeyValue label="RPC node">
        <span className="font-mono text-xs text-muted">{telemetry.version ? `solana-core ${telemetry.version}` : "—"}</span>
      </KeyValue>
    </div>
  );
}

const VERIFY_COMMANDS = `solana program show ${PROGRAM_ID_STRING} --url devnet
solana account <VAULT_PDA> --url devnet --output json`;

export function VerifyCommands() {
  return (
    <div className="overflow-hidden rounded-lg border border-line bg-bg">
      <div className="flex items-center justify-between border-b border-line px-3 py-2">
        <span className="font-mono text-2xs text-subtle">Verify it yourself · Solana CLI</span>
        <CopyButton value={VERIFY_COMMANDS} label="CLI commands" />
      </div>
      <pre className="overflow-auto p-3 font-mono text-2xs leading-relaxed text-muted">{VERIFY_COMMANDS}</pre>
    </div>
  );
}
