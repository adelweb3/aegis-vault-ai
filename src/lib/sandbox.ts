import { Keypair, PublicKey } from "@solana/web3.js";
import bs58 from "bs58";
import { BASE_FEE_LAMPORTS, MEASURED_COMPUTE_UNITS } from "./config";
import { describeProgramCode } from "./errors";
import type { ExploitReport, FaultInjection, HumanError, SimulationResult, VaultAction } from "./types";
import { deriveVaultPda, INSTRUCTION_NAMES } from "./vault-client";

/**
 * Sandbox mode: a deterministic, in-browser model of the deployed program.
 * PDA derivation is real (findProgramAddressSync on a freshly generated keypair) and the
 * validation rules mirror the Rust program exactly; only signing and network I/O are simulated.
 */

export interface SandboxState {
  wallet: string;
  lamports: number;
  vault: { balance: bigint; interactions: bigint } | null;
  slot: number;
}

export const SANDBOX_STARTING_LAMPORTS = 2_500_000_000; // 2.5 SOL

export function createSandboxState(startSlot: number | null): SandboxState {
  return {
    wallet: Keypair.generate().publicKey.toBase58(),
    lamports: SANDBOX_STARTING_LAMPORTS,
    vault: null,
    slot: startSlot ?? 380_000_000,
  };
}

export function randomSignature(): string {
  const bytes = new Uint8Array(64);
  crypto.getRandomValues(bytes);
  return bs58.encode(bytes);
}

function programError(code: number): HumanError {
  const known = describeProgramCode(code);
  return {
    title: known?.title ?? `Program error ${code}`,
    detail: known?.detail ?? "",
    kind: "program",
    code,
    codeName: known?.name,
  };
}

type Transition =
  | { ok: true; next: SandboxState; unitsConsumed: number }
  | { ok: false; error: HumanError; unitsConsumed: number };

/** Applies one instruction using the same rules as the on-chain program. */
export function applySandboxAction(
  state: SandboxState,
  action: VaultAction,
  amount: bigint | null,
  rentLamports: number,
): Transition {
  const fee = BASE_FEE_LAMPORTS;

  if (action === "initialize") {
    if (state.vault) {
      return {
        ok: false,
        unitsConsumed: 3_200,
        error: { title: "Vault already initialized", detail: "A vault PDA already exists for this wallet.", kind: "program" },
      };
    }
    if (state.lamports < rentLamports + fee) {
      return {
        ok: false,
        unitsConsumed: 0,
        error: { title: "Not enough devnet SOL", detail: "The sandbox wallet cannot cover rent and fees.", kind: "funds" },
      };
    }
    return {
      ok: true,
      unitsConsumed: MEASURED_COMPUTE_UNITS.initialize,
      next: {
        ...state,
        lamports: state.lamports - rentLamports - fee,
        vault: { balance: BigInt(0), interactions: BigInt(0) },
        slot: state.slot + 1,
      },
    };
  }

  if (!state.vault) return { ok: false, unitsConsumed: 1_500, error: programError(3012) };
  if (state.lamports < fee) {
    return {
      ok: false,
      unitsConsumed: 0,
      error: { title: "Not enough devnet SOL", detail: "The sandbox wallet cannot cover the network fee.", kind: "funds" },
    };
  }
  const value = amount ?? BigInt(0);
  if (value <= BigInt(0)) return { ok: false, unitsConsumed: 4_100, error: programError(6000) };

  if (action === "withdraw" && value > state.vault.balance) {
    return { ok: false, unitsConsumed: 4_300, error: programError(6001) };
  }

  const balance = action === "deposit" ? state.vault.balance + value : state.vault.balance - value;
  return {
    ok: true,
    unitsConsumed: MEASURED_COMPUTE_UNITS[action],
    next: {
      ...state,
      lamports: state.lamports - fee,
      vault: { balance, interactions: state.vault.interactions + BigInt(1) },
      slot: state.slot + 1,
    },
  };
}

export function modeledLogs(action: VaultAction, unitsConsumed: number, error: HumanError | null): string[] {
  const program = "27tf1szQ4Sq2Ab4MzQEDvZKdGJJDgvdKii8jSWZcWkhe";
  const lines = [`Program ${program} invoke [1]`, `Program log: Instruction: ${INSTRUCTION_NAMES[action].anchor}`];
  if (action === "initialize" && !error) {
    lines.push("Program 11111111111111111111111111111111 invoke [2]", "Program 11111111111111111111111111111111 success");
  }
  if (error?.code) {
    lines.push(`Program log: AnchorError. Error Code: ${error.codeName ?? "Unknown"}. Error Number: ${error.code}. Error Message: ${error.title}.`);
    lines.push(`Program ${program} consumed ${unitsConsumed} of 200000 compute units`);
    lines.push(`Program ${program} failed: custom program error: 0x${error.code.toString(16)}`);
  } else {
    lines.push(`Program ${program} consumed ${unitsConsumed} of 200000 compute units`, `Program ${program} success`);
  }
  return lines;
}

export function simulateSandbox(
  state: SandboxState,
  action: VaultAction,
  amount: bigint | null,
  rentLamports: number,
): SimulationResult {
  const result = applySandboxAction(state, action, amount, rentLamports);
  if (!result.ok) {
    return {
      ok: false,
      source: "modeled",
      unitsConsumed: result.unitsConsumed,
      logs: modeledLogs(action, result.unitsConsumed, result.error),
      error: result.error,
      post: null,
    };
  }
  return {
    ok: true,
    source: "modeled",
    unitsConsumed: result.unitsConsumed,
    logs: modeledLogs(action, result.unitsConsumed, null),
    error: null,
    post: result.next.vault,
  };
}

export const SANDBOX_TIMINGS = { signingMs: 900, confirmingMs: 1_100 } as const;

export function sandboxFault(fault: FaultInjection): HumanError | null {
  if (fault === "user-rejects") {
    return {
      title: "Signature cancelled",
      detail: "You declined the request in your wallet. Nothing was sent to the network and no fee was charged.",
      kind: "user",
    };
  }
  if (fault === "rpc-timeout") {
    return {
      title: "Confirmation timed out",
      detail: "Devnet is congested. The transaction may still land: check the activity feed or Solana Explorer before retrying.",
      kind: "network",
    };
  }
  return null;
}

/** Local model of the adversarial test, used when no funded devnet account is available. */
export function modeledExploitReport(victim: string): ExploitReport {
  const attacker = Keypair.generate().publicKey;
  const victimPda = deriveVaultPda(new PublicKey(victim)).pda.toBase58();
  const attackerPda = deriveVaultPda(attacker).pda.toBase58();
  const base = { rejected: true, errorCode: 2006, errorName: "ConstraintSeeds", expectedPda: attackerPda, suppliedPda: victimPda };
  return {
    source: "modeled",
    victim,
    victimLabel: "Sandbox wallet",
    attacker: attacker.toBase58(),
    ranAt: Date.now(),
    scenarios: [
      { id: "foreign-withdraw", title: "Foreign signer withdraws", description: "Attacker signs withdraw_points against the victim vault PDA while passing the victim wallet as owner.", ...base },
      { id: "spoofed-owner", title: "Spoofed owner account", description: "Attacker passes itself as both owner and signer to bypass has_one = owner.", ...base },
      { id: "owner-substitution", title: "Owner account substitution", description: "A malicious frontend gets the victim to sign, but swaps the owner account for the attacker key.", rejected: true, errorCode: 2001, errorName: "ConstraintHasOne", expectedPda: attacker.toBase58(), suppliedPda: victim },
      { id: "state-griefing", title: "Unauthorized deposit (state griefing)", description: "Attacker tries to mutate the victim balance and interaction counter with a deposit.", ...base },
    ],
  };
}
