"use client";

import { useMemo, useState } from "react";
import { PublicKey } from "@solana/web3.js";
import { useConnection } from "@solana/wallet-adapter-react";
import { Calculator, CheckCircle2, CircleDashed, Loader2, Sparkles, Wallet, XCircle } from "lucide-react";
import { useToast } from "@/context/toast-context";
import { useVault } from "@/context/vault-context";
import { explorerAddressUrl, PROGRAM_ID_STRING, VAULT_SEED } from "@/lib/config";
import { humanizeError } from "@/lib/errors";
import { formatPoints, shortAddress } from "@/lib/format";
import type { VaultData } from "@/lib/types";
import { createVaultProgram, deriveVaultPda, fetchVault } from "@/lib/vault-client";
import { Address, Button, Card, CardHeader } from "../ui/primitives";

const SAMPLE_ADDRESS = "7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU";

type Lookup =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "done"; vault: VaultData | null }
  | { status: "error"; message: string };

function parseKey(input: string): { key: PublicKey | null; error: string | null } {
  const value = input.trim();
  if (!value) return { key: null, error: null };
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value)) return { key: null, error: "Not a base58 Solana address (32–44 chars, no 0 / O / I / l)." };
  try {
    return { key: new PublicKey(value), error: null };
  } catch {
    return { key: null, error: "Not a valid 32-byte public key." };
  }
}

export function PdaCalculator() {
  const { connection } = useConnection();
  const vault = useVault();
  const toast = useToast();
  const program = useMemo(() => createVaultProgram(connection), [connection]);
  const [input, setInput] = useState("");
  const [lookup, setLookup] = useState<Lookup>({ status: "idle" });

  const { key, error } = useMemo(() => parseKey(input), [input]);
  const derived = useMemo(() => (key ? deriveVaultPda(key) : null), [key]);

  const update = (value: string) => {
    setInput(value);
    setLookup({ status: "idle" });
  };

  const check = async () => {
    if (!derived) return;
    setLookup({ status: "loading" });
    try {
      const data = await fetchVault(program, derived.pda);
      setLookup({ status: "done", vault: data });
      toast({
        title: data ? "Vault found on devnet" : "PDA not initialized",
        description: shortAddress(derived.pda.toBase58(), 8, 8),
        tone: data ? "success" : "info",
      });
    } catch (err) {
      const human = humanizeError(err);
      setLookup({ status: "error", message: human.title });
      toast({ title: "Lookup failed", description: human.title, tone: "error" });
    }
  };

  return (
    <Card>
      <CardHeader
        icon={<Calculator className="h-3.5 w-3.5" />}
        title="Live PDA Calculator"
        subtitle="PublicKey.findProgramAddressSync, running in your browser"
      />
      <div className="space-y-4 p-4 sm:p-5">
        <div>
          <label htmlFor="pda-input" className="text-xs text-subtle">
            Wallet public key
          </label>
          <div className="mt-2 flex items-center rounded-lg border border-line bg-bg px-3 focus-within:border-line-strong">
            <input
              id="pda-input"
              value={input}
              onChange={(event) => update(event.target.value)}
              placeholder="Paste any Solana address…"
              spellCheck={false}
              autoComplete="off"
              className="h-11 min-w-0 flex-1 bg-transparent font-mono text-sm text-fg outline-none placeholder:font-sans placeholder:text-subtle"
            />
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => update(SAMPLE_ADDRESS)}
              className="inline-flex h-7 items-center gap-1.5 rounded-md border border-line bg-surface-2 px-2.5 text-xs text-muted transition-colors hover:border-line-strong hover:text-fg"
            >
              <Sparkles className="h-3.5 w-3.5" /> Use Sample Address
            </button>
            {vault.walletAddress ? (
              <button
                type="button"
                onClick={() => update(vault.walletAddress!)}
                className="inline-flex h-7 items-center gap-1.5 rounded-md border border-line bg-surface-2 px-2.5 text-xs text-muted transition-colors hover:border-line-strong hover:text-fg"
              >
                <Wallet className="h-3.5 w-3.5" /> Use my {vault.mode === "live" ? "wallet" : "sandbox key"}
              </button>
            ) : null}
          </div>
          {error ? <p className="mt-2 flex items-center gap-1.5 text-xs text-danger"><XCircle className="h-3.5 w-3.5" />{error}</p> : null}
        </div>

        <div className="rounded-lg border border-line bg-bg/60 p-3 font-mono text-xs">
          <p className="text-subtle">
            findProgramAddressSync(<span className="text-accent">[&quot;{VAULT_SEED}&quot;</span>, <span className="text-fg">{key ? shortAddress(key.toBase58(), 4, 4) : "user"}</span>
            <span className="text-accent">]</span>, {shortAddress(PROGRAM_ID_STRING, 4, 4)})
          </p>
          <div className="mt-3 divide-y divide-line border-t border-line">
            <div className="flex items-center justify-between gap-3 py-2.5">
              <span className="text-subtle">Vault PDA</span>
              {derived ? (
                <Address value={derived.pda.toBase58()} href={explorerAddressUrl(derived.pda.toBase58())} />
              ) : (
                <span className="text-subtle">—</span>
              )}
            </div>
            <div className="flex items-center justify-between gap-3 py-2.5">
              <span className="text-subtle">Canonical bump</span>
              <span className="text-fg">{derived ? derived.bump : "—"}</span>
            </div>
            <div className="flex items-center justify-between gap-3 py-2.5">
              <span className="text-subtle">On ed25519 curve</span>
              <span className={derived ? "text-accent" : "text-subtle"}>{derived ? `${PublicKey.isOnCurve(derived.pda.toBytes())} · no private key` : "—"}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Button variant="secondary" size="sm" disabled={!derived} loading={lookup.status === "loading"} onClick={() => void check()}>
            Check on devnet
          </Button>
          <p className="flex items-center gap-1.5 text-xs">
            {lookup.status === "loading" ? (
              <span className="flex items-center gap-1.5 text-muted"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Reading account…</span>
            ) : lookup.status === "error" ? (
              <span className="text-danger">{lookup.message}</span>
            ) : lookup.status === "done" ? (
              lookup.vault ? (
                <span className="flex items-center gap-1.5 text-accent">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Initialized · {formatPoints(lookup.vault.balance)} PTS · {formatPoints(lookup.vault.interactions)} interactions
                </span>
              ) : (
                <span className="flex items-center gap-1.5 text-muted"><CircleDashed className="h-3.5 w-3.5" /> Not initialized yet. The address is reserved for this key forever.</span>
              )
            ) : (
              <span className="text-subtle">Derivation is offline; the lookup reads devnet.</span>
            )}
          </p>
        </div>
      </div>
    </Card>
  );
}
