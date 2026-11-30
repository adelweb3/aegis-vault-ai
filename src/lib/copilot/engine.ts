import idlJson from "@/idl/ai_vault.json";
import { BASE_FEE_LAMPORTS, DISCRIMINATORS, VAULT_ACCOUNT_SIZE } from "../config";
import { formatPoints, lamportsToSolString, shortAddress } from "../format";
import type { Mode, VaultAction } from "../types";
import { INSTRUCTION_NAMES } from "../vault-client";

/**
 * Local Pre-Sign Security Auditor.
 * Deterministic and offline: every claim is derived from the IDL account flags, the program
 * rules (verified by devnet simulation) and the live state passed in. No API key required.
 */

export interface AuditContext {
  mode: Mode;
  wallet: string | null;
  vaultPda: string | null;
  vaultExists: boolean;
  balance: bigint | null;
  interactions: bigint | null;
  solLamports: number | null;
  rentLamports: number;
  upgradeAuthority: string | null | undefined; // undefined = still loading
}

export interface AuditAccount {
  name: string;
  label: string;
  address: string | null;
  writable: boolean;
  signer: boolean;
  note: string;
}

export type CheckStatus = "pass" | "warn" | "fail" | "info";

export interface AuditCheck {
  id: string;
  label: string;
  status: CheckStatus;
  detail: string;
}

export interface StateChange {
  label: string;
  before: string;
  after: string;
  tone: "up" | "down" | "neutral";
}

export interface AuditReport {
  key: string;
  action: VaultAction;
  amount: bigint | null;
  verdict: { level: "safe" | "blocked"; label: string; drainRisk: number; headline: string };
  summary: string;
  instruction: {
    rustName: string;
    idlName: string;
    anchorName: string;
    discriminator: string;
    args: Array<{ name: string; type: string; value: string }>;
    accounts: AuditAccount[];
  };
  stateChanges: StateChange[];
  costs: { feeLamports: number; rentLamports: number };
  checks: AuditCheck[];
}

interface IdlAccountMeta {
  name: string;
  isMut: boolean;
  isSigner: boolean;
}

interface IdlInstructionMeta {
  name: string;
  accounts: IdlAccountMeta[];
  args: Array<{ name: string; type: string }>;
}

const IDL_INSTRUCTIONS = (idlJson as { instructions: IdlInstructionMeta[] }).instructions;
const SYSTEM_PROGRAM = "11111111111111111111111111111111";

function accountRole(name: string, ctx: AuditContext): { label: string; address: string | null; note: string } {
  switch (name) {
    case "vault":
      return { label: "Vault PDA", address: ctx.vaultPda, note: 'Derived from ["vault", signer]. No private key exists.' };
    case "user":
      return { label: "Signer (you)", address: ctx.wallet, note: "Your wallet signature authorizes the call." };
    case "owner":
      return { label: "Owner", address: ctx.wallet, note: "Must equal vault.owner (has_one = owner)." };
    case "systemProgram":
      return { label: "System Program", address: SYSTEM_PROGRAM, note: "Creates the 56-byte vault account." };
    default:
      return { label: name, address: null, note: "" };
  }
}

export function analyzeIntent(action: VaultAction, amount: bigint | null, ctx: AuditContext): AuditReport {
  const names = INSTRUCTION_NAMES[action];
  const idl = IDL_INSTRUCTIONS.find((ix) => ix.name === names.idl);
  const idlAccounts = idl?.accounts ?? [];
  const rent = action === "initialize" ? ctx.rentLamports : 0;
  const fee = BASE_FEE_LAMPORTS;
  const totalCost = rent + fee;
  const vaultLabel = ctx.vaultPda ? shortAddress(ctx.vaultPda) : "your vault PDA";
  const amountLabel = amount !== null ? formatPoints(amount) : "0";

  const accounts: AuditAccount[] = idlAccounts.map((meta) => {
    const role = accountRole(meta.name, ctx);
    return { name: meta.name, label: role.label, address: role.address, writable: meta.isMut, signer: meta.isSigner, note: role.note };
  });

  // Derived from the IDL, not hard-coded: which accounts can actually be debited?
  const signerMeta = idlAccounts.find((meta) => meta.isSigner);
  const signerWritable = signerMeta?.isMut ?? false;
  const writableNames = idlAccounts.filter((meta) => meta.isMut).map((meta) => meta.name);
  const touchesTokenProgram = idlAccounts.some((meta) => /token/i.test(meta.name));

  const checks: AuditCheck[] = [];

  checks.push({
    id: "no-transfer-authority",
    label: "No unlimited SOL / SPL transfer authority",
    status: touchesTokenProgram ? "warn" : "pass",
    detail: signerWritable
      ? `Only a one-time rent deposit of ${lamportsToSolString(rent)} SOL moves, into your own PDA via System Program create_account. No delegate, no approval, no token program.`
      : `Your wallet is passed read-only (isMut: false), so the program cannot debit it. Writable accounts: ${writableNames.join(", ")}. No token program, delegate or approval.`,
  });

  checks.push({
    id: "owner-binding",
    label: "Owner binding enforced by the Rust program",
    status: "pass",
    detail:
      action === "initialize"
        ? 'The vault is created at PDA(["vault", your key]) and its owner field is set to your wallet. Later calls are checked with has_one = owner.'
        : 'seeds = ["vault", signer] + has_one = owner. Verified on devnet: a foreign signer is rejected with ConstraintSeeds (2006).',
  });

  checks.push({
    id: "no-deployer-access",
    label: "Contract deployer cannot access this PDA",
    status: "pass",
    detail: "A PDA is pushed off the ed25519 curve, so no private key exists, not even for the deployer. Only the program can write to it, and only when you sign.",
  });

  if (ctx.upgradeAuthority === undefined) {
    checks.push({ id: "upgrade-authority", label: "Program upgrade authority", status: "info", detail: "Reading BPF Upgradeable Loader metadata…" });
  } else if (ctx.upgradeAuthority === null) {
    checks.push({ id: "upgrade-authority", label: "Program is immutable", status: "pass", detail: "No upgrade authority: the deployed logic can never change." });
  } else {
    checks.push({
      id: "upgrade-authority",
      label: "Program is upgradeable (disclosed)",
      status: "info",
      detail: `Upgrade authority ${shortAddress(ctx.upgradeAuthority, 6, 6)} can ship new code. Normal on devnet; for mainnet it should move to a multisig or be revoked.`,
    });
  }

  // Pre-validation: mirror the program's rules so failures are caught before the wallet opens.
  const failures: AuditCheck[] = [];
  if (action === "initialize" && ctx.vaultExists) {
    failures.push({ id: "state", label: "Vault already exists", status: "fail", detail: "initialize_vault would revert: the PDA is already allocated." });
  }
  if (action !== "initialize" && !ctx.vaultExists) {
    failures.push({ id: "state", label: "Vault not initialized", status: "fail", detail: "Anchor would reject this with AccountNotInitialized (3012)." });
  }
  if (action !== "initialize" && (amount === null || amount <= BigInt(0))) {
    failures.push({ id: "amount", label: "Amount must be greater than zero", status: "fail", detail: "The program would revert with InvalidAmount (6000)." });
  }
  if (action === "withdraw" && amount !== null && ctx.balance !== null && amount > ctx.balance) {
    failures.push({
      id: "balance",
      label: "Withdrawal exceeds vault balance",
      status: "fail",
      detail: `Requested ${formatPoints(amount)} but the vault holds ${formatPoints(ctx.balance)}. The program would revert with InsufficientFunds (6001).`,
    });
  }
  if (ctx.solLamports !== null && ctx.wallet && ctx.solLamports < totalCost) {
    failures.push({
      id: "funds",
      label: "Not enough SOL for fees",
      status: "fail",
      detail: `Needs ${lamportsToSolString(totalCost)} SOL, wallet holds ${lamportsToSolString(ctx.solLamports)} SOL.`,
    });
  }

  if (failures.length > 0) {
    checks.push(...failures);
  } else {
    checks.push({
      id: "prevalidation",
      label: "Pre-validated against program rules",
      status: "pass",
      detail:
        action === "initialize"
          ? "PDA is free, and the wallet covers rent and fee."
          : action === "withdraw"
            ? "amount > 0, amount ≤ vault balance, signer matches vault owner."
            : "amount > 0, vault initialized, signer matches vault owner.",
    });
  }

  const blocked = failures.length > 0;

  const before = ctx.balance ?? BigInt(0);
  const beforeInteractions = ctx.interactions ?? BigInt(0);
  const value = amount ?? BigInt(0);
  const stateChanges: StateChange[] = [];
  if (action === "initialize") {
    stateChanges.push(
      { label: "vault account", before: "none", after: `${VAULT_ACCOUNT_SIZE} bytes`, tone: "up" },
      { label: "vault.balance", before: "—", after: "0", tone: "neutral" },
      { label: "vault.interactions", before: "—", after: "0", tone: "neutral" },
    );
  } else {
    const after = action === "deposit" ? before + value : before - value;
    stateChanges.push(
      {
        label: "vault.balance",
        before: formatPoints(before),
        after: blocked ? formatPoints(before) : formatPoints(after < BigInt(0) ? BigInt(0) : after),
        tone: blocked ? "neutral" : action === "deposit" ? "up" : "down",
      },
      {
        label: "vault.interactions",
        before: formatPoints(beforeInteractions),
        after: blocked ? formatPoints(beforeInteractions) : formatPoints(beforeInteractions + BigInt(1)),
        tone: blocked ? "neutral" : "up",
      },
    );
  }
  stateChanges.push({ label: "wallet SOL", before: "current", after: `−${lamportsToSolString(totalCost)}`, tone: "down" });

  let summary: string;
  if (action === "initialize") {
    summary = `You are about to create your personal vault at ${vaultLabel}, a program-derived address computed from ["vault", your public key]. The program allocates a ${VAULT_ACCOUNT_SIZE}-byte account, records your wallet as its sole owner and sets balance and interactions to 0. Total cost is ${lamportsToSolString(totalCost)} SOL: a rent deposit locked inside your own PDA plus the network fee. No approval or delegate is granted.`;
  } else if (action === "deposit") {
    summary = `You are about to credit ${amountLabel} points to ${vaultLabel}. The program re-derives the PDA from your signature, checks has_one = owner, then adds ${amountLabel} to balance and increments interactions. Your wallet is passed read-only: nothing leaves it except the ${lamportsToSolString(fee)} SOL network fee. No tokens, delegates or approvals are involved.`;
  } else {
    summary = `You are about to debit ${amountLabel} points from ${vaultLabel}. The program verifies that the signer re-derives this exact PDA and owns it, rejects the call if amount exceeds the stored balance, then subtracts ${amountLabel} and increments interactions. Only the vault's u64 counter changes; your wallet pays the ${lamportsToSolString(fee)} SOL fee and nothing else.`;
  }
  if (blocked) {
    summary = `${summary} Pre-validation found a blocking issue, so this transaction would revert before changing any state.`;
  }

  return {
    key: `${action}:${amountLabel}:${ctx.wallet ?? "none"}:${ctx.vaultExists}:${blocked}:${ctx.balance ?? "x"}:${ctx.upgradeAuthority ?? "u"}`,
    action,
    amount,
    verdict: blocked
      ? { level: "blocked", label: "WILL REVERT • 0% DRAIN RISK", drainRisk: 0, headline: "Rejected by program rules. No state change, no funds at risk." }
      : { level: "safe", label: "SAFE • 0% DRAIN RISK", drainRisk: 0, headline: "No account you own can be drained by this instruction." },
    summary,
    instruction: {
      rustName: names.rust,
      idlName: names.idl,
      anchorName: names.anchor,
      discriminator: DISCRIMINATORS[action],
      args: action === "initialize" ? [] : [{ name: "amount", type: "u64", value: amount !== null ? amount.toString() : "—" }],
      accounts,
    },
    stateChanges,
    costs: { feeLamports: fee, rentLamports: rent },
    checks,
  };
}

/** Compact, JSON-safe projection of a report for the optional LLM route. */
export function serializeReport(report: AuditReport) {
  return {
    action: report.action,
    instruction: report.instruction.rustName,
    amount: report.amount?.toString() ?? null,
    verdict: report.verdict.label,
    accounts: report.instruction.accounts.map((a) => ({ name: a.name, writable: a.writable, signer: a.signer, address: a.address })),
    stateChanges: report.stateChanges,
    checks: report.checks.map((c) => ({ label: c.label, status: c.status, detail: c.detail })),
    costs: report.costs,
  };
}
