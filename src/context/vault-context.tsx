"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { PublicKey } from "@solana/web3.js";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { BASE_FEE_LAMPORTS, FALLBACK_RENT_LAMPORTS, VAULT_ACCOUNT_SIZE } from "@/lib/config";
import { humanizeError } from "@/lib/errors";
import {
  applySandboxAction,
  createSandboxState,
  modeledExploitReport,
  randomSignature,
  sandboxFault,
  SANDBOX_TIMINGS,
  simulateSandbox,
  type SandboxState,
} from "@/lib/sandbox";
import type {
  ExploitReport,
  FaultInjection,
  HumanError,
  Mode,
  SimulationResult,
  TxPhase,
  TxRecord,
  VaultAction,
  VaultData,
} from "@/lib/types";
import {
  buildVaultTransaction,
  createVaultProgram,
  decodeVaultAccount,
  deriveVaultPda,
  fetchVault,
  fetchVaultHistory,
  runExploitSimulation,
  simulateVaultAction,
} from "@/lib/vault-client";
import { useNetwork } from "./network-context";
import { useToast } from "./toast-context";

export interface VaultController {
  mode: Mode;
  setMode: (mode: Mode) => void;
  hydrated: boolean;

  walletAddress: string | null;
  walletLabel: string;
  connected: boolean;
  connecting: boolean;

  vaultPda: string | null;
  vaultBump: number | null;
  vault: VaultData | null;
  vaultLoaded: boolean;
  solLamports: number | null;
  rentLamports: number;

  phase: TxPhase;
  phaseAction: VaultAction | null;
  lastError: HumanError | null;
  lastSignature: string | null;
  clearError: () => void;
  busy: boolean;

  txs: TxRecord[];
  historyLoading: boolean;

  execute: (action: VaultAction, amount: bigint | null) => Promise<void>;
  simulate: (action: VaultAction, amount: bigint | null) => Promise<SimulationResult>;
  runExploitTest: () => Promise<ExploitReport>;
  refresh: () => Promise<void>;

  launchSandbox: () => void;
  resetSandbox: () => void;
  exitSandbox: () => void;
  faultInjection: FaultInjection;
  setFaultInjection: (fault: FaultInjection) => void;
}

const VaultContext = createContext<VaultController | null>(null);
const MODE_STORAGE_KEY = "aegisvault:mode";

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

export function VaultProvider({ children }: { children: ReactNode }) {
  const { connection } = useConnection();
  const wallet = useWallet();
  const { telemetry, metadata } = useNetwork();
  const program = useMemo(() => createVaultProgram(connection), [connection]);

  // ---------- Mode (persisted, hydrated after mount to keep SSR output deterministic)
  const [mode, setModeState] = useState<Mode>("live");
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    const stored = window.localStorage.getItem(MODE_STORAGE_KEY);
    if (stored === "live" || stored === "sandbox") setModeState(stored);
    setHydrated(true);
  }, []);

  // ---------- Shared transaction state
  const [phase, setPhase] = useState<TxPhase>("idle");
  const [phaseAction, setPhaseAction] = useState<VaultAction | null>(null);
  const [lastError, setLastError] = useState<HumanError | null>(null);
  const [lastSignature, setLastSignature] = useState<string | null>(null);
  const [sessionTxs, setSessionTxs] = useState<TxRecord[]>([]);
  const busy = phase === "preparing" || phase === "signing" || phase === "confirming";
  const busyRef = useRef(false);

  const resetPhase = useCallback(() => {
    setPhase("idle");
    setPhaseAction(null);
    setLastError(null);
  }, []);

  const setMode = useCallback(
    (next: Mode) => {
      if (busyRef.current) return;
      setModeState(next);
      window.localStorage.setItem(MODE_STORAGE_KEY, next);
      resetPhase();
    },
    [resetPhase],
  );

  // Terminal-style notifications for every settled transaction.
  const toast = useToast();
  useEffect(() => {
    const label = phaseAction ? { initialize: "initialize_vault", deposit: "deposit_points", withdraw: "withdraw_points" }[phaseAction] : "transaction";
    if (phase === "confirmed") {
      toast({ title: `${label} confirmed`, description: lastSignature ? `sig ${lastSignature.slice(0, 8)}…${lastSignature.slice(-8)}` : undefined, tone: "success" });
    } else if (phase === "failed" && lastError) {
      toast({ title: lastError.title, description: `${label} · ${lastError.codeName ?? lastError.kind}`, tone: lastError.kind === "user" ? "warn" : "error" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  // Clear the "Confirmed" state after a moment so the console returns to idle.
  useEffect(() => {
    if (phase !== "confirmed") return;
    const timer = setTimeout(() => setPhase("idle"), 3_500);
    return () => clearTimeout(timer);
  }, [phase]);

  // ---------- Rent (from the RPC, with a measured fallback)
  const [rentLamports, setRentLamports] = useState(FALLBACK_RENT_LAMPORTS);
  useEffect(() => {
    connection
      .getMinimumBalanceForRentExemption(VAULT_ACCOUNT_SIZE)
      .then(setRentLamports)
      .catch(() => undefined);
  }, [connection]);

  // ---------- Live devnet state
  const livePublicKey = wallet.publicKey;
  const liveKey = livePublicKey?.toBase58() ?? null;
  const livePda = useMemo(() => (livePublicKey ? deriveVaultPda(livePublicKey) : null), [livePublicKey]);
  const [liveVault, setLiveVault] = useState<VaultData | null>(null);
  const [liveVaultLoaded, setLiveVaultLoaded] = useState(false);
  const [liveSol, setLiveSol] = useState<number | null>(null);
  const [chainHistory, setChainHistory] = useState<TxRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const refreshLive = useCallback(async () => {
    if (!livePublicKey || !livePda) return;
    try {
      const [vault, lamports] = await Promise.all([
        fetchVault(program, livePda.pda),
        connection.getBalance(livePublicKey, "confirmed"),
      ]);
      setLiveVault(vault);
      setLiveSol(lamports);
    } catch (error) {
      setLastError(humanizeError(error));
    } finally {
      setLiveVaultLoaded(true);
    }
  }, [connection, program, livePublicKey, livePda]);

  const refreshHistory = useCallback(async () => {
    if (!livePda) return;
    setHistoryLoading(true);
    try {
      setChainHistory(await fetchVaultHistory(connection, livePda.pda));
    } catch {
      // History is best-effort: the public RPC may throttle getSignaturesForAddress.
    } finally {
      setHistoryLoading(false);
    }
  }, [connection, livePda]);

  useEffect(() => {
    setLiveVault(null);
    setLiveVaultLoaded(false);
    setLiveSol(null);
    setChainHistory([]);
    if (mode === "live" && liveKey) {
      void refreshLive();
      void refreshHistory();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, liveKey]);

  // Real-time account subscription: the vault updates the moment the validator confirms.
  useEffect(() => {
    if (mode !== "live" || !livePda) return;
    const pda = livePda.pda;
    const subscription = connection.onAccountChange(
      pda,
      (info) => {
        try {
          setLiveVault(decodeVaultAccount(program, pda, info.data));
        } catch {
          // Not a VaultAccount (e.g. closed); ignore.
        }
      },
      "confirmed",
    );
    return () => {
      void connection.removeAccountChangeListener(subscription);
    };
  }, [mode, livePda, connection, program]);

  // Periodic SOL balance refresh while the tab is visible.
  useEffect(() => {
    if (mode !== "live" || !livePublicKey) return;
    const timer = setInterval(() => {
      if (document.hidden) return;
      connection.getBalance(livePublicKey, "confirmed").then(setLiveSol).catch(() => undefined);
    }, 30_000);
    return () => clearInterval(timer);
  }, [mode, livePublicKey, connection]);

  // ---------- Sandbox state
  const [sandbox, setSandbox] = useState<SandboxState | null>(null);
  const sandboxRef = useRef<SandboxState | null>(null);
  sandboxRef.current = sandbox;
  const [faultInjection, setFaultInjection] = useState<FaultInjection>("none");

  const sandboxPda = useMemo(() => (sandbox ? deriveVaultPda(new PublicKey(sandbox.wallet)) : null), [sandbox?.wallet]);

  const launchSandbox = useCallback(() => {
    if (busyRef.current) return;
    setModeState("sandbox");
    window.localStorage.setItem(MODE_STORAGE_KEY, "sandbox");
    resetPhase();
    setSandbox((current) => current ?? createSandboxState(telemetry.slot));
  }, [resetPhase, telemetry.slot]);

  const resetSandbox = useCallback(() => {
    if (busyRef.current) return;
    setSandbox(createSandboxState(telemetry.slot));
    setSessionTxs((txs) => txs.filter((tx) => tx.mode !== "sandbox"));
    setFaultInjection("none");
    resetPhase();
  }, [resetPhase, telemetry.slot]);

  const exitSandbox = useCallback(() => {
    if (busyRef.current) return;
    setSandbox(null);
    setSessionTxs((txs) => txs.filter((tx) => tx.mode !== "sandbox"));
    resetPhase();
  }, [resetPhase]);

  // Entering sandbox mode via the switch should feel instant: create the keypair right away.
  useEffect(() => {
    if (hydrated && mode === "sandbox" && !sandboxRef.current) {
      setSandbox(createSandboxState(telemetry.slot));
    }
  }, [hydrated, mode, telemetry.slot]);

  // ---------- Derived, mode-aware view
  const walletAddress = mode === "live" ? liveKey : (sandbox?.wallet ?? null);
  const pdaInfo = mode === "live" ? livePda : sandboxPda;
  const vault: VaultData | null = useMemo(() => {
    if (mode === "live") return liveVault;
    if (!sandbox?.vault || !sandboxPda) return null;
    return {
      address: sandboxPda.pda.toBase58(),
      owner: sandbox.wallet,
      balance: sandbox.vault.balance,
      interactions: sandbox.vault.interactions,
    };
  }, [mode, liveVault, sandbox, sandboxPda]);

  const txs = useMemo(() => {
    const session = sessionTxs.filter((tx) => tx.mode === mode);
    if (mode !== "live") return session;
    const known = new Set(session.map((tx) => tx.signature).filter(Boolean));
    const chain = chainHistory.filter((tx) => !known.has(tx.signature));
    return [...session, ...chain].sort((a, b) => b.timestamp - a.timestamp);
  }, [sessionTxs, chainHistory, mode]);

  const upsertTx = useCallback((record: TxRecord) => {
    setSessionTxs((current) => {
      const index = current.findIndex((tx) => tx.id === record.id);
      if (index === -1) return [record, ...current];
      const next = [...current];
      next[index] = record;
      return next;
    });
  }, []);

  const fail = useCallback((error: HumanError) => {
    setLastError(error);
    setPhase("failed");
  }, []);

  // ---------- Execution
  const executeSandbox = useCallback(
    async (action: VaultAction, amount: bigint | null) => {
      const state = sandboxRef.current;
      if (!state) return fail({ title: "Sandbox not started", detail: "Launch the instant demo first.", kind: "wallet" });

      const base: TxRecord = {
        id: newId(),
        action,
        amount: action === "initialize" ? null : amount,
        signature: null,
        timestamp: Date.now(),
        status: "pending",
        mode: "sandbox",
        source: "session",
      };

      // Mirrors wallet preflight: rule violations are caught before a signature is requested.
      const precheck = applySandboxAction(state, action, amount, rentLamports);
      if (!precheck.ok) {
        upsertTx({ ...base, status: "failed", error: precheck.error.title });
        return fail(precheck.error);
      }

      setPhase("signing");
      await wait(SANDBOX_TIMINGS.signingMs);
      if (faultInjection === "user-rejects") {
        const error = sandboxFault("user-rejects");
        upsertTx({ ...base, status: "failed", error: error?.title });
        return fail(error!);
      }

      const signature = randomSignature();
      upsertTx({ ...base, signature });
      setPhase("confirming");
      const start = performance.now();
      await wait(SANDBOX_TIMINGS.confirmingMs + Math.round(Math.random() * 400));
      if (faultInjection === "rpc-timeout") {
        const error = sandboxFault("rpc-timeout");
        upsertTx({ ...base, signature, status: "failed", error: error?.title });
        return fail(error!);
      }

      const latest = sandboxRef.current ?? state;
      const result = applySandboxAction(latest, action, amount, rentLamports);
      if (!result.ok) {
        upsertTx({ ...base, signature, status: "failed", error: result.error.title });
        return fail(result.error);
      }
      setSandbox(result.next);
      upsertTx({
        ...base,
        signature,
        status: "confirmed",
        latencyMs: Math.round(performance.now() - start),
        slot: result.next.slot,
      });
      setLastSignature(signature);
      setPhase("confirmed");
    },
    [fail, faultInjection, rentLamports, upsertTx],
  );

  const executeLive = useCallback(
    async (action: VaultAction, amount: bigint | null) => {
      if (!wallet.publicKey || !wallet.connected) {
        return fail({ title: "Wallet not connected", detail: "Connect Phantom to sign devnet transactions.", kind: "wallet" });
      }
      const user = wallet.publicKey;
      const base: TxRecord = {
        id: newId(),
        action,
        amount: action === "initialize" ? null : amount,
        signature: null,
        timestamp: Date.now(),
        status: "pending",
        mode: "live",
        source: "session",
      };
      let signature: string | null = null;
      try {
        const { transaction, blockhash, lastValidBlockHeight } = await buildVaultTransaction(connection, program, {
          action,
          user,
          amount,
        });
        setPhase("signing");
        signature = await wallet.sendTransaction(transaction, connection, { preflightCommitment: "confirmed" });
        upsertTx({ ...base, signature });
        setPhase("confirming");

        const start = performance.now();
        const confirmation = await connection.confirmTransaction({ signature, blockhash, lastValidBlockHeight }, "confirmed");
        if (confirmation.value.err) {
          throw Object.assign(new Error("Transaction failed on-chain"), { message: JSON.stringify(confirmation.value.err) });
        }
        upsertTx({
          ...base,
          signature,
          status: "confirmed",
          latencyMs: Math.round(performance.now() - start),
          slot: confirmation.context.slot,
        });
        setLastSignature(signature);
        setPhase("confirmed");
        await refreshLive();
        void refreshHistory();
      } catch (error) {
        const human = humanizeError(error);
        upsertTx({ ...base, signature, status: "failed", error: human.title });
        fail(human);
      }
    },
    [wallet, connection, program, fail, upsertTx, refreshLive, refreshHistory],
  );

  const execute = useCallback(
    async (action: VaultAction, amount: bigint | null) => {
      if (busyRef.current) return;
      busyRef.current = true;
      setLastError(null);
      setLastSignature(null);
      setPhaseAction(action);
      setPhase("preparing");
      try {
        if (mode === "sandbox") await executeSandbox(action, amount);
        else await executeLive(action, amount);
      } finally {
        busyRef.current = false;
      }
    },
    [mode, executeSandbox, executeLive],
  );

  // ---------- Pre-flight simulation (copilot)
  const simulate = useCallback(
    async (action: VaultAction, amount: bigint | null): Promise<SimulationResult> => {
      if (mode === "sandbox") {
        const state = sandboxRef.current;
        if (!state) throw new Error("Sandbox not started");
        return simulateSandbox(state, action, amount, rentLamports);
      }
      if (!wallet.publicKey) throw new Error("Wallet not connected");
      return simulateVaultAction(connection, program, action, wallet.publicKey, amount);
    },
    [mode, rentLamports, wallet.publicKey, connection, program],
  );

  // ---------- Adversarial simulation (copilot)
  const runExploitTest = useCallback(async (): Promise<ExploitReport> => {
    const authority = metadata?.upgradeAuthority ?? null;
    const minimum = rentLamports + BASE_FEE_LAMPORTS * 4;

    if (mode === "live" && wallet.publicKey && (liveSol ?? 0) >= minimum) {
      return runExploitSimulation(connection, program, wallet.publicKey, "Your wallet");
    }
    if (authority) {
      try {
        return await runExploitSimulation(connection, program, new PublicKey(authority), "Program deployer (fee payer only)");
      } catch (error) {
        if (mode === "live") throw error;
      }
    }
    if (mode === "sandbox" && sandboxRef.current) return modeledExploitReport(sandboxRef.current.wallet);
    throw new Error("No funded devnet account is available to pay for the simulation. Fund your wallet from the faucet and retry.");
  }, [metadata, rentLamports, mode, wallet.publicKey, liveSol, connection, program]);

  const refresh = useCallback(async () => {
    if (mode === "live") {
      await refreshLive();
      await refreshHistory();
    }
  }, [mode, refreshLive, refreshHistory]);

  const value: VaultController = {
    mode,
    setMode,
    hydrated,
    walletAddress,
    walletLabel: mode === "live" ? (wallet.wallet?.adapter.name ?? "Wallet") : "Sandbox keypair",
    connected: walletAddress !== null,
    connecting: mode === "live" && wallet.connecting,
    vaultPda: pdaInfo?.pda.toBase58() ?? null,
    vaultBump: pdaInfo?.bump ?? null,
    vault,
    vaultLoaded: mode === "live" ? liveVaultLoaded : sandbox !== null,
    solLamports: mode === "live" ? liveSol : (sandbox?.lamports ?? null),
    rentLamports,
    phase,
    phaseAction,
    lastError,
    lastSignature,
    clearError: resetPhase,
    busy,
    txs,
    historyLoading: mode === "live" && historyLoading,
    execute,
    simulate,
    runExploitTest,
    refresh,
    launchSandbox,
    resetSandbox,
    exitSandbox,
    faultInjection,
    setFaultInjection,
  };

  return <VaultContext.Provider value={value}>{children}</VaultContext.Provider>;
}

export function useVault(): VaultController {
  const context = useContext(VaultContext);
  if (!context) throw new Error("useVault must be used inside <VaultProvider>");
  return context;
}
