"use client";

import { ArrowDownToLine, ArrowUpFromLine, CircleDashed, ExternalLink, Loader2, Sparkles } from "lucide-react";
import type { ReactNode } from "react";
import { useVault } from "@/context/vault-context";
import { explorerTxUrl } from "@/lib/config";
import { formatNumber, formatPoints, formatTime, shortAddress } from "@/lib/format";
import type { TxRecord } from "@/lib/types";
import { Badge } from "../ui/primitives";

const ACTION_META: Record<TxRecord["action"], { label: string; icon: ReactNode }> = {
  initialize: { label: "Initialize vault", icon: <Sparkles className="h-3.5 w-3.5" /> },
  deposit: { label: "Deposit", icon: <ArrowDownToLine className="h-3.5 w-3.5" /> },
  withdraw: { label: "Withdraw", icon: <ArrowUpFromLine className="h-3.5 w-3.5" /> },
  unknown: { label: "Program call", icon: <CircleDashed className="h-3.5 w-3.5" /> },
};

function StatusBadge({ tx }: { tx: TxRecord }) {
  if (tx.status === "confirmed") return <Badge tone="accent">Confirmed</Badge>;
  if (tx.status === "pending") {
    return (
      <Badge tone="neutral">
        <Loader2 className="h-3 w-3 animate-spin" /> Pending
      </Badge>
    );
  }
  return <Badge tone="danger">Failed</Badge>;
}

export function TxFeed() {
  const vault = useVault();
  const live = vault.mode === "live";

  if (!vault.connected) {
    return (
      <div className="px-5 py-12 text-center">
        <p className="text-sm text-muted">No session yet</p>
        <p className="mt-1 text-xs text-subtle">Connect Phantom or launch the instant demo to start recording transactions.</p>
      </div>
    );
  }

  if (vault.txs.length === 0) {
    return (
      <div className="px-5 py-12 text-center">
        {vault.historyLoading ? (
          <p className="inline-flex items-center gap-2 text-sm text-muted">
            <Loader2 className="h-4 w-4 animate-spin" /> Reading vault history from devnet…
          </p>
        ) : (
          <>
            <p className="text-sm text-muted">No transactions yet</p>
            <p className="mt-1 text-xs text-subtle">Initialize your vault to write your first on-chain record.</p>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] text-left text-xs">
        <thead>
          <tr className="border-b border-line font-mono text-2xs uppercase tracking-wider text-subtle">
            <th className="px-5 py-2.5 font-normal">Action</th>
            <th className="px-3 py-2.5 text-right font-normal">Amount</th>
            <th className="px-3 py-2.5 font-normal">Signature</th>
            <th className="px-3 py-2.5 font-normal">Time</th>
            <th className="px-3 py-2.5 text-right font-normal">Latency</th>
            <th className="px-3 py-2.5 font-normal">Status</th>
            <th className="px-5 py-2.5 text-right font-normal">Source</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {vault.txs.map((tx) => {
            const meta = ACTION_META[tx.action];
            return (
              <tr key={tx.id} className="animate-fade-up transition-colors hover:bg-surface-2/60">
                <td className="px-5 py-3">
                  <span className="flex items-center gap-2 text-fg">
                    <span className="flex h-6 w-6 items-center justify-center rounded-md border border-line bg-surface-2 text-muted">{meta.icon}</span>
                    {meta.label}
                  </span>
                  {tx.error ? <span className="mt-0.5 block pl-8 text-2xs text-danger">{tx.error}</span> : null}
                </td>
                <td className="px-3 py-3 text-right font-mono text-fg tabular-nums">
                  {tx.amount !== null ? (
                    <>
                      <span className={tx.action === "withdraw" ? "text-warn" : "text-accent"}>{tx.action === "withdraw" ? "−" : "+"}</span>
                      {formatPoints(tx.amount)}
                    </>
                  ) : (
                    <span className="text-subtle">—</span>
                  )}
                </td>
                <td className="px-3 py-3 font-mono">
                  {tx.signature ? (
                    live ? (
                      <a
                        href={explorerTxUrl(tx.signature)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-muted hover:text-fg"
                      >
                        {shortAddress(tx.signature, 6, 6)}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : (
                      <span className="text-muted" title="Simulated signature">
                        {shortAddress(tx.signature, 6, 6)}
                      </span>
                    )
                  ) : (
                    <span className="text-subtle">not sent</span>
                  )}
                </td>
                <td className="px-3 py-3 font-mono text-muted">{formatTime(tx.timestamp)}</td>
                <td className="px-3 py-3 text-right font-mono text-muted">
                  {tx.latencyMs !== undefined ? `${formatNumber(tx.latencyMs)} ms` : <span className="text-subtle">—</span>}
                </td>
                <td className="px-3 py-3">
                  <StatusBadge tx={tx} />
                </td>
                <td className="px-5 py-3 text-right">
                  {tx.mode === "sandbox" ? <Badge tone="warn">Simulated</Badge> : tx.source === "chain" ? <Badge>Ledger</Badge> : <Badge tone="accent">Session</Badge>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
