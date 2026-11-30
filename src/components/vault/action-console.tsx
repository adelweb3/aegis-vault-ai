"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  Check,
  CheckCircle2,
  Droplets,
  ExternalLink,
  KeyRound,
  Loader2,
  Terminal,
  WifiOff,
  X,
  XCircle,
} from "lucide-react";
import { useCopilot } from "@/context/copilot-context";
import { useVault } from "@/context/vault-context";
import { BASE_FEE_LAMPORTS, explorerTxUrl, FAUCET_URL, MEASURED_COMPUTE_UNITS, VAULT_ACCOUNT_SIZE } from "@/lib/config";
import { cn, formatNumber, formatPoints, lamportsToSolString, parseAmount, shortAddress } from "@/lib/format";
import type { FaultInjection, HumanError, TxPhase, VaultAction } from "@/lib/types";
import { INSTRUCTION_NAMES } from "@/lib/vault-client";
import { Badge, Button, Card, CardHeader, SegmentedControl, Skeleton } from "../ui/primitives";

type Tab = "deposit" | "withdraw";

/* ------------------------------------------------------------ Stepper */

const STEPS: Array<{ id: "signing" | "confirming" | "confirmed"; label: string }> = [
  { id: "signing", label: "Signature" },
  { id: "confirming", label: "Confirmation" },
  { id: "confirmed", label: "Confirmed" },
];

function stepState(step: (typeof STEPS)[number]["id"], phase: TxPhase, failedAt: TxPhase | null) {
  const order = { idle: -1, preparing: -1, signing: 0, confirming: 1, confirmed: 2, failed: -1 } as const;
  const index = STEPS.findIndex((s) => s.id === step);
  if (phase === "failed") {
    const failedIndex = failedAt ? order[failedAt] : 0;
    if (index < failedIndex) return "done";
    if (index === failedIndex) return "failed";
    return "pending";
  }
  const current = order[phase];
  if (phase === "confirmed") return "done";
  if (index < current) return "done";
  if (index === current) return "active";
  return "pending";
}

function TxStepper({ phase, failedAt }: { phase: TxPhase; failedAt: TxPhase | null }) {
  if (phase === "idle") return null;
  return (
    <ol className="mt-4 grid grid-cols-3 gap-2" aria-label="Transaction progress">
      {STEPS.map((step) => {
        const state = stepState(step.id, phase, failedAt);
        return (
          <li key={step.id} className="flex flex-col gap-1.5">
            <span
              className={cn(
                "h-0.5 rounded-full transition-colors duration-300",
                state === "done" && "bg-accent",
                state === "active" && "animate-shimmer bg-[linear-gradient(90deg,#10B98133_0%,#10B981_50%,#10B98133_100%)] bg-[length:200%_100%]",
                state === "failed" && "bg-danger",
                state === "pending" && "bg-line",
              )}
            />
            <span
              className={cn(
                "flex items-center gap-1 font-mono text-2xs uppercase tracking-wider",
                state === "done" && "text-accent",
                state === "active" && "text-fg",
                state === "failed" && "text-danger",
                state === "pending" && "text-subtle",
              )}
            >
              {state === "done" ? <Check className="h-3 w-3" /> : null}
              {state === "active" ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
              {state === "failed" ? <X className="h-3 w-3" /> : null}
              {step.label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/* ------------------------------------------------------------ Callouts */

function ErrorCallout({ error, onDismiss, live }: { error: HumanError; onDismiss: () => void; live: boolean }) {
  const Icon = error.kind === "network" ? WifiOff : error.kind === "user" ? KeyRound : error.kind === "funds" ? Droplets : AlertTriangle;
  const tone = error.kind === "user" ? "border-line-strong bg-surface-2" : "border-danger-line bg-danger-soft";
  return (
    <div role="alert" className={cn("mt-4 flex animate-fade-up items-start gap-3 rounded-lg border p-3", tone)}>
      <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", error.kind === "user" ? "text-muted" : "text-danger")} />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-fg">
          {error.title}
          {error.code !== undefined ? (
            <span className="ml-2 font-mono text-2xs text-subtle">
              {error.codeName ?? "code"} · {error.code}
            </span>
          ) : null}
        </p>
        <p className="mt-0.5 text-xs leading-relaxed text-muted">{error.detail}</p>
        {error.kind === "funds" && live ? (
          <a
            href={FAUCET_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 inline-flex items-center gap-1 text-xs text-warn hover:underline"
          >
            Open the Solana devnet faucet <ExternalLink className="h-3 w-3" />
          </a>
        ) : null}
      </div>
      <button type="button" onClick={onDismiss} aria-label="Dismiss" className="rounded p-0.5 text-subtle hover:text-fg">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

function SuccessCallout() {
  const vault = useVault();
  const latest = vault.txs.find((tx) => tx.signature === vault.lastSignature);
  if (vault.phase !== "confirmed" || !vault.lastSignature) return null;
  const live = vault.mode === "live";
  return (
    <div className="mt-4 flex animate-fade-up items-center gap-3 rounded-lg border border-accent-line bg-accent-soft p-3">
      <CheckCircle2 className="h-4 w-4 shrink-0 text-accent" />
      <p className="min-w-0 flex-1 text-xs text-muted">
        <span className="font-medium text-fg">Confirmed</span>
        {latest?.latencyMs !== undefined ? <span className="font-mono"> · {formatNumber(latest.latencyMs)} ms</span> : null}
        {latest?.slot !== undefined ? <span className="font-mono"> · slot #{formatNumber(latest.slot)}</span> : null}
        <span className="font-mono"> · {shortAddress(vault.lastSignature, 6, 6)}</span>
      </p>
      {live ? (
        <a
          href={explorerTxUrl(vault.lastSignature)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex shrink-0 items-center gap-1 text-xs text-accent hover:underline"
        >
          Explorer <ExternalLink className="h-3 w-3" />
        </a>
      ) : (
        <Badge tone="warn">Simulated</Badge>
      )}
    </div>
  );
}

/* ------------------------------------------------------- Execute button */

function phaseLabel(phase: TxPhase, live: boolean, idleLabel: string): string {
  switch (phase) {
    case "preparing":
      return "Preparing transaction…";
    case "signing":
      return live ? "Awaiting Phantom signature…" : "Awaiting signature (simulated)…";
    case "confirming":
      return "Confirming on Solana…";
    case "confirmed":
      return "Confirmed";
    default:
      return idleLabel;
  }
}

function useFailedAt() {
  const vault = useVault();
  const [lastActive, setLastActive] = useState<TxPhase | null>(null);
  useEffect(() => {
    if (vault.phase === "signing" || vault.phase === "confirming") setLastActive(vault.phase);
    if (vault.phase === "idle") setLastActive(null);
  }, [vault.phase]);
  return lastActive;
}

/* ------------------------------------------------------- Initialize view */

function InitializeView() {
  const vault = useVault();
  const copilot = useCopilot();
  const failedAt = useFailedAt();
  const live = vault.mode === "live";
  const active = vault.phaseAction === "initialize";
  const total = vault.rentLamports + BASE_FEE_LAMPORTS;

  return (
    <div className="p-4 sm:p-5">
      <div className="rounded-lg border border-dashed border-line-strong bg-bg/60 p-4 sm:p-5">
        <p className="text-sm font-medium text-fg">Your vault PDA does not exist yet</p>
        <p className="mt-1 max-w-lg text-xs leading-relaxed text-muted">
          Initialization allocates a {VAULT_ACCOUNT_SIZE}-byte <span className="font-mono text-fg">VaultAccount</span> at your PDA and
          records your wallet as its only owner. You pay a one-time rent deposit that stays inside your own account.
        </p>
        <dl className="mt-4 grid grid-cols-3 gap-px overflow-hidden rounded-md border border-line bg-line font-mono text-xs">
          <div className="bg-surface px-3 py-2">
            <dt className="text-2xs uppercase tracking-wider text-subtle">Rent</dt>
            <dd className="mt-0.5 text-fg">{lamportsToSolString(vault.rentLamports)}</dd>
          </div>
          <div className="bg-surface px-3 py-2">
            <dt className="text-2xs uppercase tracking-wider text-subtle">Fee</dt>
            <dd className="mt-0.5 text-fg">{lamportsToSolString(BASE_FEE_LAMPORTS)}</dd>
          </div>
          <div className="bg-surface px-3 py-2">
            <dt className="text-2xs uppercase tracking-wider text-subtle">Total SOL</dt>
            <dd className="mt-0.5 text-fg">{lamportsToSolString(total)}</dd>
          </div>
        </dl>
      </div>

      <Button
        variant="primary"
        size="lg"
        className="mt-4 w-full"
        loading={active && vault.busy}
        disabled={vault.busy}
        onMouseEnter={() => copilot.setHoverIntent({ action: "initialize", amount: null, origin: "hover" })}
        onMouseLeave={() => copilot.setHoverIntent(null)}
        onFocus={() => copilot.setHoverIntent({ action: "initialize", amount: null, origin: "hover" })}
        onBlur={() => copilot.setHoverIntent(null)}
        onClick={() => void vault.execute("initialize", null)}
      >
        {active ? phaseLabel(vault.phase, live, "Initialize my vault PDA") : "Initialize my vault PDA"}
      </Button>
      <p className="mt-2 text-center font-mono text-2xs text-subtle">
        {INSTRUCTION_NAMES.initialize.rust}() · ~{formatNumber(MEASURED_COMPUTE_UNITS.initialize)} CU
      </p>

      {active ? <TxStepper phase={vault.phase} failedAt={failedAt} /> : null}
      {vault.lastError ? <ErrorCallout error={vault.lastError} onDismiss={vault.clearError} live={live} /> : null}
      <SuccessCallout />
    </div>
  );
}

/* ------------------------------------------------------- Transfer view */

const QUICK_AMOUNTS = [10, 50, 100] as const;

function TransferView() {
  const vault = useVault();
  const copilot = useCopilot();
  const failedAt = useFailedAt();
  const live = vault.mode === "live";
  const [tab, setTab] = useState<Tab>("deposit");
  const [input, setInput] = useState("50");

  const amount = useMemo(() => parseAmount(input), [input]);
  const balance = vault.vault?.balance ?? BigInt(0);

  const validation: string | null = useMemo(() => {
    if (input.trim() === "") return "Enter an amount.";
    if (amount === null) return "Use a whole number of points (u64).";
    if (amount <= BigInt(0)) return "Amount must be greater than zero (InvalidAmount · 6000).";
    if (tab === "withdraw" && amount > balance) {
      return `Exceeds vault balance of ${formatPoints(balance)} PTS (InsufficientFunds · 6001).`;
    }
    return null;
  }, [input, amount, tab, balance]);

  const { setSelectedIntent, setHoverIntent } = copilot;
  useEffect(() => {
    setSelectedIntent(tab, amount);
  }, [tab, amount, setSelectedIntent]);

  const after = amount !== null && validation === null ? (tab === "deposit" ? balance + amount : balance - amount) : null;
  const action: VaultAction = tab;
  const active = vault.phaseAction === action;
  const idleLabel = `${tab === "deposit" ? "Deposit" : "Withdraw"} ${amount !== null ? formatPoints(amount) : ""} points`;

  const addQuick = (value: number) => {
    const current = amount ?? BigInt(0);
    setInput((current + BigInt(value)).toString());
  };

  return (
    <div className="p-4 sm:p-5">
      <SegmentedControl<Tab>
        ariaLabel="Action"
        value={tab}
        onChange={(value) => {
          setTab(value);
          vault.clearError();
        }}
        className="w-full"
        options={[
          { value: "deposit", label: <><ArrowDownToLine className="h-3.5 w-3.5" /> Deposit</>, disabled: vault.busy },
          { value: "withdraw", label: <><ArrowUpFromLine className="h-3.5 w-3.5" /> Withdraw</>, disabled: vault.busy },
        ]}
      />

      <label htmlFor="amount" className="mt-5 flex items-center justify-between text-xs text-subtle">
        <span>Amount</span>
        <span className="font-mono">
          Vault: <span className="text-muted">{formatPoints(balance)} PTS</span>
        </span>
      </label>
      <div
        className={cn(
          "mt-2 flex items-center rounded-lg border bg-bg px-4 transition-colors focus-within:border-line-strong",
          validation && input !== "" ? "border-danger-line" : "border-line",
        )}
      >
        <input
          id="amount"
          inputMode="numeric"
          autoComplete="off"
          spellCheck={false}
          value={input}
          disabled={vault.busy}
          onChange={(event) => setInput(event.target.value.replace(/[^\d]/g, "").slice(0, 20))}
          className="h-14 min-w-0 flex-1 bg-transparent font-mono text-2xl text-fg tabular-nums outline-none placeholder:text-subtle disabled:opacity-60"
          placeholder="0"
          aria-invalid={validation !== null}
          aria-describedby="amount-hint"
        />
        <span className="font-mono text-xs text-subtle">PTS</span>
      </div>

      <div className="mt-2 flex flex-wrap gap-1.5">
        {QUICK_AMOUNTS.map((value) => (
          <button
            key={value}
            type="button"
            disabled={vault.busy}
            onClick={() => addQuick(value)}
            className="h-7 rounded-md border border-line bg-surface-2 px-2.5 font-mono text-xs text-muted transition-colors hover:border-line-strong hover:text-fg disabled:opacity-50"
          >
            +{value}
          </button>
        ))}
        {tab === "withdraw" ? (
          <button
            type="button"
            disabled={vault.busy || balance === BigInt(0)}
            onClick={() => setInput(balance.toString())}
            className="h-7 rounded-md border border-accent-line bg-accent-soft px-2.5 font-mono text-xs text-accent transition-colors hover:border-accent disabled:opacity-40"
          >
            MAX
          </button>
        ) : null}
        <button
          type="button"
          disabled={vault.busy}
          onClick={() => setInput("")}
          className="ml-auto h-7 rounded-md px-2 font-mono text-xs text-subtle transition-colors hover:text-fg"
        >
          Clear
        </button>
      </div>

      <p id="amount-hint" className={cn("mt-2 min-h-[1rem] text-xs", validation ? "text-danger" : "text-subtle")}>
        {validation ?? " "}
      </p>

      <dl className="mt-3 divide-y divide-line rounded-lg border border-line bg-bg/60 px-3 font-mono text-xs">
        <div className="flex justify-between py-2">
          <dt className="text-subtle">Vault after</dt>
          <dd className="text-fg">
            {formatPoints(balance)} → <span className={after !== null ? (tab === "deposit" ? "text-accent" : "text-warn") : "text-subtle"}>{after !== null ? formatPoints(after) : "—"}</span> PTS
          </dd>
        </div>
        <div className="flex justify-between py-2">
          <dt className="text-subtle">Network fee</dt>
          <dd className="text-fg">~{lamportsToSolString(BASE_FEE_LAMPORTS)} SOL</dd>
        </div>
        <div className="flex justify-between py-2">
          <dt className="text-subtle">Instruction</dt>
          <dd className="text-muted">
            {INSTRUCTION_NAMES[action].rust}(amount: u64) · ~{formatNumber(MEASURED_COMPUTE_UNITS[action])} CU
          </dd>
        </div>
      </dl>

      <Button
        variant="primary"
        size="lg"
        className="mt-4 w-full"
        disabled={vault.busy || validation !== null}
        loading={active && vault.busy}
        onMouseEnter={() => setHoverIntent({ action, amount, origin: "hover" })}
        onMouseLeave={() => setHoverIntent(null)}
        onClick={() => void vault.execute(action, amount)}
      >
        {active && vault.phase === "confirmed" ? <Check className="h-4 w-4" /> : null}
        {active ? phaseLabel(vault.phase, live, idleLabel) : idleLabel}
      </Button>

      {active ? <TxStepper phase={vault.phase} failedAt={failedAt} /> : null}
      {vault.lastError ? <ErrorCallout error={vault.lastError} onDismiss={vault.clearError} live={live} /> : null}
      <SuccessCallout />
    </div>
  );
}

/* -------------------------------------------------------- Fault injection */

function FaultInjector() {
  const vault = useVault();
  if (vault.mode !== "sandbox") return null;
  const options: Array<{ value: FaultInjection; label: string }> = [
    { value: "none", label: "Off" },
    { value: "user-rejects", label: "Wallet rejects" },
    { value: "rpc-timeout", label: "RPC timeout" },
  ];
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3 sm:px-5">
      <span className="flex items-center gap-1.5 text-xs text-subtle">
        <XCircle className="h-3.5 w-3.5" />
        Fault injection <span className="hidden text-subtle sm:inline">· test error handling</span>
      </span>
      <SegmentedControl<FaultInjection>
        ariaLabel="Fault injection"
        size="sm"
        value={vault.faultInjection}
        onChange={vault.setFaultInjection}
        options={options.map((o) => ({ ...o, disabled: vault.busy }))}
      />
    </div>
  );
}

/* ---------------------------------------------------------------- Console */

export function ActionConsole() {
  const vault = useVault();
  const exists = vault.vault !== null;

  return (
    <Card>
      <CardHeader
        icon={<Terminal className="h-3.5 w-3.5" />}
        title="On-Chain Action Console"
        subtitle={vault.mode === "live" ? "Signed by your wallet · sent to Solana Devnet" : "Sandbox · same rules as the Rust program"}
        right={vault.mode === "live" ? <Badge tone="accent">Live</Badge> : <Badge tone="warn">Sandbox</Badge>}
      />
      {!vault.vaultLoaded ? (
        <div className="space-y-3 p-5">
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : exists ? (
        <TransferView />
      ) : (
        <InitializeView />
      )}
      <FaultInjector />
    </Card>
  );
}
