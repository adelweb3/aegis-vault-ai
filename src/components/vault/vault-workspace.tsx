"use client";

import { FlaskConical, ListOrdered, Radio } from "lucide-react";
import { useVault } from "@/context/vault-context";
import { TxFeed } from "../activity/tx-feed";
import { AttackSimulator } from "../copilot/attack-simulator";
import { CopilotPanel } from "../copilot/copilot-panel";
import { Badge, Card, CardHeader } from "../ui/primitives";
import { ActionConsole } from "./action-console";
import { IdentityCard } from "./identity-card";
import { MetricsRow } from "./metrics-row";
import { WelcomePanel } from "./welcome-panel";

function WorkspaceHeading() {
  const vault = useVault();
  const live = vault.mode === "live";
  return (
    <div className="flex flex-col gap-3 border-b border-line pb-5 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-fg">Vault Console</h1>
        <p className="mt-1 text-sm text-subtle">Act on your PDA on the left. Every action is audited on the right before you sign.</p>
      </div>
      <p
        className={
          live
            ? "flex items-center gap-2 font-mono text-2xs text-muted"
            : "flex items-center gap-2 rounded-md border border-warn-line bg-warn-soft px-2.5 py-1.5 font-mono text-2xs text-warn"
        }
      >
        {live ? <Radio className="h-3.5 w-3.5 text-accent" /> : <FlaskConical className="h-3.5 w-3.5" />}
        {live
          ? "LIVE · signed by your wallet · written to Solana Devnet · points carry no monetary value"
          : "SANDBOX · signing simulated in-browser · PDA derivation and program rules are real"}
      </p>
    </div>
  );
}

function FeedCard() {
  const vault = useVault();
  return (
    <Card id="activity">
      <CardHeader
        icon={<ListOrdered className="h-3.5 w-3.5" />}
        title="Live Transaction Feed"
        subtitle={vault.mode === "live" ? "Session transactions + vault history decoded from the ledger" : "Sandbox transactions · simulated signatures"}
        right={vault.txs.length > 0 ? <Badge>{vault.txs.length} tx</Badge> : null}
      />
      <TxFeed />
    </Card>
  );
}

export function VaultWorkspace() {
  const vault = useVault();

  return (
    <main className="mx-auto max-w-[1440px] px-4 pb-6 pt-6 sm:px-6 sm:pt-8">
      <WorkspaceHeading />
      <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-5">
        <div className="flex min-w-0 flex-col gap-4">
          {vault.connected ? (
            <>
              <IdentityCard />
              <MetricsRow />
              <ActionConsole />
              <FeedCard />
            </>
          ) : (
            <WelcomePanel />
          )}
        </div>
        <aside className="flex min-w-0 flex-col gap-4" aria-label="Attack simulator and pre-sign security auditor">
          <AttackSimulator />
          <CopilotPanel />
        </aside>
      </div>
    </main>
  );
}
