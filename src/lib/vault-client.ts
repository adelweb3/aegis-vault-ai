import { AnchorProvider, BN, Program } from "@coral-xyz/anchor";
import {
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionMessage,
  VersionedTransaction,
  type Connection,
  type TransactionInstruction,
} from "@solana/web3.js";
import { IDL, type AiVault } from "@/idl/ai_vault";
import { DISCRIMINATORS, PROGRAM_ID, VAULT_SEED } from "./config";
import { describeProgramCode, humanizeError } from "./errors";
import type { ExploitReport, ExploitScenario, SimulationResult, TxRecord, VaultAction, VaultData } from "./types";

/**
 * The bundled IDL uses the legacy Anchor format (isMut / isSigner, "publicKey" type, no
 * embedded address or discriminators), so the client is pinned to @coral-xyz/anchor 0.29,
 * whose Program constructor takes the program ID explicitly.
 */
export type VaultProgram = Program<AiVault>;

type AnyTx = Transaction | VersionedTransaction;

/** A provider wallet that can never sign: signing always goes through the wallet adapter. */
function readonlyWallet(publicKey: PublicKey) {
  return {
    publicKey,
    signTransaction: async <T extends AnyTx>(_tx: T): Promise<T> => {
      throw new Error("Read-only provider: sign through the wallet adapter.");
    },
    signAllTransactions: async <T extends AnyTx>(_txs: T[]): Promise<T[]> => {
      throw new Error("Read-only provider: sign through the wallet adapter.");
    },
  };
}

export function createVaultProgram(connection: Connection): VaultProgram {
  const provider = new AnchorProvider(connection, readonlyWallet(PublicKey.default), {
    commitment: "confirmed",
    preflightCommitment: "confirmed",
  });
  return new Program<AiVault>(IDL, PROGRAM_ID, provider);
}

export function deriveVaultPda(user: PublicKey): { pda: PublicKey; bump: number } {
  const [pda, bump] = PublicKey.findProgramAddressSync([Buffer.from(VAULT_SEED), user.toBuffer()], PROGRAM_ID);
  return { pda, bump };
}

export const INSTRUCTION_NAMES: Record<VaultAction, { idl: string; rust: string; anchor: string }> = {
  initialize: { idl: "initializeVault", rust: "initialize_vault", anchor: "InitializeVault" },
  deposit: { idl: "depositPoints", rust: "deposit_points", anchor: "DepositPoints" },
  withdraw: { idl: "withdrawPoints", rust: "withdraw_points", anchor: "WithdrawPoints" },
};

interface BuildArgs {
  action: VaultAction;
  user: PublicKey;
  amount?: bigint | null;
  /** Overrides used by the adversarial simulation. */
  vaultOverride?: PublicKey;
  ownerOverride?: PublicKey;
}

export async function buildVaultInstruction(program: VaultProgram, args: BuildArgs): Promise<TransactionInstruction> {
  const vault = args.vaultOverride ?? deriveVaultPda(args.user).pda;
  const owner = args.ownerOverride ?? args.user;
  const amount = new BN((args.amount ?? BigInt(0)).toString());

  switch (args.action) {
    case "initialize":
      return program.methods
        .initializeVault()
        .accounts({ vault, user: args.user, systemProgram: SystemProgram.programId })
        .instruction();
    case "deposit":
      return program.methods.depositPoints(amount).accounts({ vault, owner, user: args.user }).instruction();
    case "withdraw":
      return program.methods.withdrawPoints(amount).accounts({ vault, owner, user: args.user }).instruction();
  }
}

export async function buildVaultTransaction(
  connection: Connection,
  program: VaultProgram,
  args: BuildArgs,
): Promise<{ transaction: Transaction; blockhash: string; lastValidBlockHeight: number }> {
  const instruction = await buildVaultInstruction(program, args);
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash("confirmed");
  const transaction = new Transaction({ feePayer: args.user, blockhash, lastValidBlockHeight }).add(instruction);
  return { transaction, blockhash, lastValidBlockHeight };
}

function toBigInt(value: unknown): bigint {
  if (typeof value === "bigint") return value;
  if (typeof value === "number") return BigInt(value);
  if (BN.isBN(value)) return BigInt((value as BN).toString());
  return BigInt(String(value));
}

export function decodeVaultAccount(program: VaultProgram, address: PublicKey, data: Buffer): VaultData {
  const decoded = program.coder.accounts.decode("vaultAccount", data) as {
    owner: PublicKey;
    balance: BN;
    interactions: BN;
  };
  return {
    address: address.toBase58(),
    owner: decoded.owner.toBase58(),
    balance: toBigInt(decoded.balance),
    interactions: toBigInt(decoded.interactions),
  };
}

export async function fetchVault(program: VaultProgram, pda: PublicKey): Promise<VaultData | null> {
  const account = await program.account.vaultAccount.fetchNullable(pda, "confirmed");
  if (!account) return null;
  const decoded = account as { owner: PublicKey; balance: BN; interactions: BN };
  return {
    address: pda.toBase58(),
    owner: decoded.owner.toBase58(),
    balance: toBigInt(decoded.balance),
    interactions: toBigInt(decoded.interactions),
  };
}

/** Keeps framework-level log lines; drops free-form program messages so the UI copy stays consistent. */
export function sanitizeLogs(logs: string[]): string[] {
  return logs
    .filter(
      (line) =>
        !line.startsWith("Program log: ") ||
        line.startsWith("Program log: Instruction:") ||
        line.startsWith("Program log: AnchorError"),
    )
    .map((line) => {
      if (!line.startsWith("Program log: AnchorError")) return line;
      const code = line.match(/Error Number: (\d+)/)?.[1];
      const known = code ? describeProgramCode(Number(code)) : null;
      const head = line.split(". Error Message:")[0] ?? line;
      return known ? `${head}. Error Message: ${known.title}.` : head;
    });
}

interface RawSimulation {
  err: unknown;
  logs: string[];
  unitsConsumed: number | null;
  accounts: Array<{ data: [string, string] | string[] } | null> | null;
}

async function simulateInstructions(
  connection: Connection,
  payer: PublicKey,
  instructions: TransactionInstruction[],
  watch: PublicKey[] = [],
): Promise<RawSimulation> {
  const { blockhash } = await connection.getLatestBlockhash("confirmed");
  const message = new TransactionMessage({ payerKey: payer, recentBlockhash: blockhash, instructions }).compileToV0Message();
  const transaction = new VersionedTransaction(message);
  const response = await connection.simulateTransaction(transaction, {
    sigVerify: false,
    replaceRecentBlockhash: true,
    commitment: "confirmed",
    accounts: watch.length > 0 ? { encoding: "base64", addresses: watch.map((key) => key.toBase58()) } : undefined,
  });
  return {
    err: response.value.err,
    logs: response.value.logs ?? [],
    unitsConsumed: response.value.unitsConsumed ?? null,
    accounts: (response.value.accounts as RawSimulation["accounts"]) ?? null,
  };
}

/** Pre-flight: runs the exact instruction against the live devnet program without signing it. */
export async function simulateVaultAction(
  connection: Connection,
  program: VaultProgram,
  action: VaultAction,
  user: PublicKey,
  amount: bigint | null,
): Promise<SimulationResult> {
  const { pda } = deriveVaultPda(user);
  const instruction = await buildVaultInstruction(program, { action, user, amount });
  const raw = await simulateInstructions(connection, user, [instruction], [pda]);
  const logs = sanitizeLogs(raw.logs);

  if (raw.err) {
    const error = humanizeError({ message: JSON.stringify(raw.err), logs: raw.logs });
    return { ok: false, source: "devnet", unitsConsumed: raw.unitsConsumed, logs, error, post: null };
  }

  let post: SimulationResult["post"] = null;
  const encoded = raw.accounts?.[0]?.data?.[0];
  if (encoded) {
    const decoded = decodeVaultAccount(program, pda, Buffer.from(encoded, "base64"));
    post = { balance: decoded.balance, interactions: decoded.interactions };
  }
  return { ok: true, source: "devnet", unitsConsumed: raw.unitsConsumed, logs, error: null, post };
}

function parseInstructionError(err: unknown): { index: number; code: number | null } | null {
  if (!err || typeof err !== "object" || !("InstructionError" in err)) return null;
  const tuple = (err as { InstructionError: [number, unknown] }).InstructionError;
  const [index, detail] = tuple;
  if (detail && typeof detail === "object" && "Custom" in detail) {
    return { index, code: Number((detail as { Custom: number }).Custom) };
  }
  return { index, code: null };
}

function extractSeedPair(logs: string[]): { expected: string | null; supplied: string | null } {
  const leftIndex = logs.findIndex((line) => line === "Program log: Left:");
  const rightIndex = logs.findIndex((line) => line === "Program log: Right:");
  const read = (i: number) => (i >= 0 ? (logs[i + 1]?.replace("Program log: ", "") ?? null) : null);
  return { supplied: read(leftIndex), expected: read(rightIndex) };
}

/**
 * Adversarial pre-flight: a freshly generated attacker key tries to move points out of (or into)
 * the victim's vault. Everything is simulated with sigVerify disabled; nothing is signed or sent.
 */
export async function runExploitSimulation(
  connection: Connection,
  program: VaultProgram,
  victim: PublicKey,
  victimLabel: string,
): Promise<ExploitReport> {
  const attacker = Keypair.generate().publicKey;
  const { pda: victimVault } = deriveVaultPda(victim);
  const vaultExists = (await connection.getAccountInfo(victimVault, "confirmed")) !== null;
  const setup = vaultExists ? [] : [await buildVaultInstruction(program, { action: "initialize", user: victim })];

  const attempts: Array<{ id: string; title: string; description: string; build: () => Promise<TransactionInstruction> }> = [
    {
      id: "foreign-withdraw",
      title: "Foreign signer withdraws",
      description: "Attacker signs withdraw_points against the victim vault PDA while passing the victim wallet as owner.",
      build: () =>
        buildVaultInstruction(program, { action: "withdraw", user: attacker, amount: BigInt(1), vaultOverride: victimVault, ownerOverride: victim }),
    },
    {
      id: "spoofed-owner",
      title: "Spoofed owner account",
      description: "Attacker passes itself as both owner and signer to bypass has_one = owner.",
      build: () =>
        buildVaultInstruction(program, { action: "withdraw", user: attacker, amount: BigInt(1), vaultOverride: victimVault, ownerOverride: attacker }),
    },
    {
      id: "owner-substitution",
      title: "Owner account substitution",
      description: "A malicious frontend gets the victim to sign, but swaps the owner account for the attacker key.",
      build: () =>
        buildVaultInstruction(program, { action: "withdraw", user: victim, amount: BigInt(1), vaultOverride: victimVault, ownerOverride: attacker }),
    },
    {
      id: "state-griefing",
      title: "Unauthorized deposit (state griefing)",
      description: "Attacker tries to mutate the victim balance and interaction counter with a deposit.",
      build: () =>
        buildVaultInstruction(program, { action: "deposit", user: attacker, amount: BigInt(1), vaultOverride: victimVault, ownerOverride: victim }),
    },
  ];

  const scenarios: ExploitScenario[] = [];
  for (const attempt of attempts) {
    const attackIx = await attempt.build();
    const raw = await simulateInstructions(connection, victim, [...setup, attackIx]);
    const parsed = parseInstructionError(raw.err);
    if (raw.err && !parsed) {
      throw Object.assign(new Error("Simulation could not run"), { error: raw.err, logs: raw.logs });
    }
    const rejected = parsed !== null && parsed.index === setup.length;
    const known = parsed?.code != null ? describeProgramCode(parsed.code) : null;
    const pair = extractSeedPair(raw.logs);
    scenarios.push({
      id: attempt.id,
      title: attempt.title,
      description: attempt.description,
      rejected,
      errorCode: parsed?.code ?? null,
      errorName: known?.name ?? null,
      expectedPda: pair.expected,
      suppliedPda: pair.supplied,
    });
  }

  return {
    source: "devnet",
    victim: victim.toBase58(),
    victimLabel,
    attacker: attacker.toBase58(),
    scenarios,
    ranAt: Date.now(),
  };
}

const DISCRIMINATOR_TO_ACTION: Record<string, VaultAction> = {
  [DISCRIMINATORS.initialize]: "initialize",
  [DISCRIMINATORS.deposit]: "deposit",
  [DISCRIMINATORS.withdraw]: "withdraw",
};

/** Reads and decodes the vault's recent on-chain history straight from the ledger. */
export async function fetchVaultHistory(connection: Connection, pda: PublicKey, limit = 12): Promise<TxRecord[]> {
  const signatures = await connection.getSignaturesForAddress(pda, { limit }, "confirmed");
  if (signatures.length === 0) return [];

  let transactions: Awaited<ReturnType<Connection["getTransactions"]>> = [];
  try {
    transactions = await connection.getTransactions(
      signatures.map((s) => s.signature),
      { maxSupportedTransactionVersion: 0, commitment: "confirmed" },
    );
  } catch {
    transactions = [];
  }

  return signatures.map((info, i) => {
    let action: TxRecord["action"] = "unknown";
    let amount: bigint | null = null;
    const tx = transactions[i];
    if (tx) {
      const keys = tx.transaction.message.getAccountKeys();
      for (const ix of tx.transaction.message.compiledInstructions) {
        if (!keys.get(ix.programIdIndex)?.equals(PROGRAM_ID)) continue;
        const data = Buffer.from(ix.data);
        const match = DISCRIMINATOR_TO_ACTION[data.subarray(0, 8).toString("hex")];
        if (match) {
          action = match;
          amount = match === "initialize" || data.length < 16 ? null : data.readBigUInt64LE(8);
        }
      }
    }
    return {
      id: info.signature,
      action,
      amount,
      signature: info.signature,
      timestamp: (info.blockTime ?? Math.floor(Date.now() / 1000)) * 1000,
      status: info.err ? "failed" : "confirmed",
      mode: "live",
      source: "chain",
      slot: info.slot,
      error: info.err ? "Reverted on-chain" : undefined,
    } satisfies TxRecord;
  });
}

export interface ProgramMetadata {
  executable: boolean;
  loader: string;
  programDataAddress: string | null;
  upgradeAuthority: string | null;
  lastDeploySlot: number | null;
  binarySize: number | null;
}

/** Reads the BPF Upgradeable Loader accounts to expose who can upgrade the program. */
export async function fetchProgramMetadata(connection: Connection): Promise<ProgramMetadata> {
  const program = await connection.getAccountInfo(PROGRAM_ID, "confirmed");
  if (!program) {
    return { executable: false, loader: "—", programDataAddress: null, upgradeAuthority: null, lastDeploySlot: null, binarySize: null };
  }
  const loader = program.owner.toBase58();
  if (program.data.length < 36) {
    return { executable: program.executable, loader, programDataAddress: null, upgradeAuthority: null, lastDeploySlot: null, binarySize: null };
  }
  const programDataAddress = new PublicKey(program.data.subarray(4, 36));
  const programData = await connection.getAccountInfo(programDataAddress, "confirmed");
  if (!programData || programData.data.length < 45) {
    return { executable: program.executable, loader, programDataAddress: programDataAddress.toBase58(), upgradeAuthority: null, lastDeploySlot: null, binarySize: null };
  }
  const data = programData.data;
  const lastDeploySlot = Number(data.readBigUInt64LE(4));
  const hasAuthority = data[12] === 1;
  return {
    executable: program.executable,
    loader,
    programDataAddress: programDataAddress.toBase58(),
    upgradeAuthority: hasAuthority ? new PublicKey(data.subarray(13, 45)).toBase58() : null,
    lastDeploySlot,
    binarySize: data.length - 45,
  };
}
