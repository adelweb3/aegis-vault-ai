"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { ArrowRight, FlaskConical, Info, Wallet } from "lucide-react";
import { useVault } from "@/context/vault-context";
import { useMounted } from "@/hooks/use-mounted";
import { Badge, Button, Card } from "../ui/primitives";

const FACTS = [
  { label: "PDA seeds", value: '["vault", signer]' },
  { label: "Instructions", value: "initialize · deposit · withdraw" },
  { label: "Account", value: "VaultAccount · 56 bytes" },
];

export function WelcomePanel() {
  const vault = useVault();
  const wallet = useWallet();
  const { setVisible } = useWalletModal();
  const mounted = useMounted();

  return (
    <Card className="relative overflow-hidden">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/40 to-transparent" />
      <div className="px-5 pb-6 pt-7 sm:px-8 sm:pt-9">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="accent">Anchor program · Devnet</Badge>
          <Badge>Pre-sign audited</Badge>
        </div>

        <h2 className="mt-5 max-w-xl text-balance text-2xl font-semibold tracking-tight text-fg sm:text-[2rem] sm:leading-[1.15]">
          Open your vault. Read every instruction first.
        </h2>
        <p className="mt-3 max-w-xl text-pretty text-sm leading-relaxed text-muted">
          Connect Phantom on Devnet to derive your personal PDA and write to the deployed Anchor program, or launch the
          sandbox to try every flow with no wallet at all. The auditor on the right reacts to each action before you sign.
        </p>

        <div className="mt-7 flex flex-col gap-2.5 sm:flex-row">
          <Button
            variant="primary"
            size="lg"
            onClick={() => (vault.mode === "sandbox" ? vault.setMode("live") : setVisible(true))}
            loading={mounted && wallet.connecting}
          >
            <Wallet className="h-4 w-4" />
            Connect Phantom (Devnet)
          </Button>
          <Button variant="warn" size="lg" onClick={vault.launchSandbox}>
            <FlaskConical className="h-4 w-4" />
            Launch Instant Demo — No Wallet
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>

        <dl className="mt-8 grid grid-cols-1 gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-3">
          {FACTS.map((fact) => (
            <div key={fact.label} className="bg-surface px-4 py-3">
              <dt className="font-mono text-2xs uppercase tracking-wider text-subtle">{fact.label}</dt>
              <dd className="mt-1 truncate font-mono text-xs text-fg">{fact.value}</dd>
            </div>
          ))}
        </dl>

        <p className="mt-4 flex items-start gap-2 text-xs text-subtle">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            Using Phantom? Switch it to Devnet: Settings → Developer Settings → Testnet Mode. Points have no monetary value.
          </span>
        </p>
      </div>
    </Card>
  );
}
