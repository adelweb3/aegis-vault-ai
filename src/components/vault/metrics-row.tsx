"use client";

import { Activity, Coins, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";
import { useVault } from "@/context/vault-context";
import { useAnimatedNumber } from "@/hooks/use-animated-number";
import { formatPoints } from "@/lib/format";
import { Card, Skeleton } from "../ui/primitives";

function AnimatedValue({ value }: { value: bigint }) {
  const safe = value <= BigInt(Number.MAX_SAFE_INTEGER);
  const animated = useAnimatedNumber(safe ? Number(value) : 0);
  return <>{safe ? formatPoints(Math.round(animated)) : formatPoints(value)}</>;
}

function MetricTile({ icon, label, children, footnote }: { icon: ReactNode; label: string; children: ReactNode; footnote: ReactNode }) {
  return (
    <Card className="flex flex-col justify-between gap-4 p-4 sm:p-5">
      <div className="flex items-center justify-between">
        <span className="text-xs text-subtle">{label}</span>
        <span className="text-subtle">{icon}</span>
      </div>
      <div>{children}</div>
      <p className="font-mono text-2xs text-subtle">{footnote}</p>
    </Card>
  );
}

export function MetricsRow() {
  const vault = useVault();
  const loading = !vault.vaultLoaded;
  const source = vault.mode === "live" ? "on-chain" : "sandbox";

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <MetricTile icon={<Coins className="h-4 w-4" />} label="Vault balance" footnote={`VaultAccount.balance · u64 · ${source}`}>
        {loading ? (
          <Skeleton className="h-9 w-24" />
        ) : (
          <p className="flex items-baseline gap-2 font-mono text-[2rem] font-medium leading-none tracking-tight text-fg tabular-nums">
            {vault.vault ? <AnimatedValue value={vault.vault.balance} /> : "0"}
            <span className="text-xs font-normal text-subtle">PTS</span>
          </p>
        )}
      </MetricTile>

      <MetricTile icon={<Activity className="h-4 w-4" />} label="On-chain interactions" footnote={`VaultAccount.interactions · ${source}`}>
        {loading ? (
          <Skeleton className="h-9 w-16" />
        ) : (
          <p className="font-mono text-[2rem] font-medium leading-none tracking-tight text-fg tabular-nums">
            {vault.vault ? <AnimatedValue value={vault.vault.interactions} /> : "0"}
          </p>
        )}
      </MetricTile>

      <MetricTile icon={<ShieldCheck className="h-4 w-4 text-accent" />} label="Custody" footnote='seeds = ["vault", signer] · has_one = owner'>
        <p className="text-lg font-semibold leading-tight tracking-tight text-fg">
          100% Non-Custodial
          <span className="mt-1 block text-xs font-normal text-accent">Owner-only · no admin key</span>
        </p>
      </MetricTile>
    </div>
  );
}
