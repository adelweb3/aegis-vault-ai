"use client";

import { Droplets, Fingerprint, RefreshCw } from "lucide-react";
import { useVault } from "@/context/vault-context";
import { explorerAddressUrl, FAUCET_URL, LOW_BALANCE_LAMPORTS } from "@/lib/config";
import { formatSol, shortAddress } from "@/lib/format";
import { Address, Badge, Card, CardHeader, KeyValue, Skeleton, StatusDot } from "../ui/primitives";

export function IdentityCard() {
  const vault = useVault();
  const live = vault.mode === "live";
  const exists = vault.vault !== null;
  const ownerMatches = exists && vault.vault?.owner === vault.walletAddress;
  const lowBalance = live && vault.solLamports !== null && vault.solLamports < LOW_BALANCE_LAMPORTS;

  const status = !vault.vaultLoaded ? (
    <Skeleton className="h-5 w-28" />
  ) : exists ? (
    <Badge tone="accent">
      <StatusDot tone="accent" pulse={false} />
      Locked &amp; Active
    </Badge>
  ) : (
    <Badge>Not initialized</Badge>
  );

  return (
    <Card>
      <CardHeader
        icon={<Fingerprint className="h-3.5 w-3.5" />}
        title="Identity & PDA"
        subtitle={live ? "Derived client-side with PublicKey.findProgramAddressSync" : "Real PDA derived from a sandbox keypair"}
        right={
          <>
            {live ? (
              <button
                type="button"
                onClick={() => void vault.refresh()}
                aria-label="Refresh vault state"
                title="Refresh"
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-subtle transition-colors hover:bg-surface-2 hover:text-fg"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
            ) : null}
            {status}
          </>
        }
      />
      <div className="divide-y divide-line px-4 sm:px-5">
        <KeyValue label={live ? `Wallet · ${vault.walletLabel}` : "Wallet · Sandbox keypair"}>
          <Address value={vault.walletAddress} href={live && vault.walletAddress ? explorerAddressUrl(vault.walletAddress) : undefined} />
        </KeyValue>
        <KeyValue label="Vault PDA">
          <Address value={vault.vaultPda} href={live && exists && vault.vaultPda ? explorerAddressUrl(vault.vaultPda) : undefined} />
        </KeyValue>
        <KeyValue label="Seeds · bump">
          <span className="truncate font-mono text-xs text-muted">
            [&quot;vault&quot;, {shortAddress(vault.walletAddress)}] · <span className="text-fg">{vault.vaultBump ?? "—"}</span>
          </span>
        </KeyValue>
        <KeyValue label="Owner check">
          {!vault.vaultLoaded ? (
            <Skeleton className="h-4 w-36" />
          ) : exists ? (
            <span className={ownerMatches ? "font-mono text-xs text-accent" : "font-mono text-xs text-danger"}>
              vault.owner {ownerMatches ? "==" : "!="} signer
            </span>
          ) : (
            <span className="font-mono text-xs text-subtle">pending initialization</span>
          )}
        </KeyValue>
        <KeyValue label="SOL balance">
          {vault.solLamports === null ? (
            <Skeleton className="h-4 w-24" />
          ) : (
            <span className="flex items-center gap-2">
              {lowBalance ? (
                <a
                  href={FAUCET_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-md border border-warn-line bg-warn-soft px-1.5 py-0.5 text-2xs text-warn hover:border-warn"
                >
                  <Droplets className="h-3 w-3" />
                  Get devnet SOL
                </a>
              ) : null}
              <span className="font-mono text-sm text-fg">
                {formatSol(vault.solLamports)} <span className="text-subtle">SOL</span>
              </span>
            </span>
          )}
        </KeyValue>
      </div>
    </Card>
  );
}
