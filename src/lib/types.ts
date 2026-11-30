export type Mode = "live" | "sandbox";

export type VaultAction = "initialize" | "deposit" | "withdraw";

export type TxPhase = "idle" | "preparing" | "signing" | "confirming" | "confirmed" | "failed";

export type FaultInjection = "none" | "user-rejects" | "rpc-timeout";

export interface VaultData {
  address: string;
  owner: string;
  balance: bigint;
  interactions: bigint;
}

export type HumanErrorKind = "user" | "program" | "funds" | "network" | "wallet" | "unknown";

export interface HumanError {
  title: string;
  detail: string;
  kind: HumanErrorKind;
  code?: number;
  codeName?: string;
}

export interface TxRecord {
  id: string;
  action: VaultAction | "unknown";
  amount: bigint | null;
  signature: string | null;
  timestamp: number;
  status: "pending" | "confirmed" | "failed";
  mode: Mode;
  source: "session" | "chain";
  latencyMs?: number;
  slot?: number;
  error?: string;
}

export interface SimulationResult {
  ok: boolean;
  source: "devnet" | "modeled";
  unitsConsumed: number | null;
  logs: string[];
  error: HumanError | null;
  post: { balance: bigint; interactions: bigint } | null;
}

export interface ExploitScenario {
  id: string;
  title: string;
  description: string;
  rejected: boolean;
  errorCode: number | null;
  errorName: string | null;
  expectedPda: string | null;
  suppliedPda: string | null;
}

export interface ExploitReport {
  source: "devnet" | "modeled";
  victim: string;
  victimLabel: string;
  attacker: string;
  scenarios: ExploitScenario[];
  ranAt: number;
}

export interface Intent {
  action: VaultAction;
  amount: bigint | null;
  origin: "hover" | "select" | "auto";
}
