"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { analyzeIntent, serializeReport, type AuditReport } from "@/lib/copilot/engine";
import { answerLocally } from "@/lib/copilot/knowledge";
import { humanizeError } from "@/lib/errors";
import type { ExploitReport, HumanError, Intent, SimulationResult, VaultAction } from "@/lib/types";
import { useNetwork } from "./network-context";
import { useToast } from "./toast-context";
import { useVault } from "./vault-context";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  source: "local" | "anthropic" | "openai";
}

interface LlmStatus {
  enabled: boolean;
  provider: "anthropic" | "openai" | null;
  model: string | null;
}

type AsyncState<T> =
  | { status: "idle" }
  | { status: "running" }
  | { status: "done"; data: T }
  | { status: "error"; error: HumanError };

interface CopilotState {
  intent: Intent;
  setSelectedIntent: (action: VaultAction, amount: bigint | null) => void;
  setHoverIntent: (intent: Intent | null) => void;
  report: AuditReport;
  simulation: AsyncState<SimulationResult>;
  llm: LlmStatus;
  narrative: AsyncState<{ text: string; source: ChatMessage["source"] }>;
  requestNarrative: () => Promise<void>;
  messages: ChatMessage[];
  ask: (question: string) => Promise<void>;
  answering: boolean;
  exploit: AsyncState<ExploitReport>;
  runExploit: () => Promise<void>;
}

const CopilotContext = createContext<CopilotState | null>(null);

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export function CopilotProvider({ children }: { children: ReactNode }) {
  const vault = useVault();
  const { metadata } = useNetwork();

  const [selected, setSelected] = useState<Intent | null>(null);
  const [hover, setHoverIntent] = useState<Intent | null>(null);

  const setSelectedIntent = useCallback((action: VaultAction, amount: bigint | null) => {
    setSelected((current) =>
      current && current.action === action && current.amount === amount ? current : { action, amount, origin: "select" },
    );
  }, []);

  const vaultExists = vault.vault !== null;
  const fallbackIntent: Intent = { action: vaultExists ? "deposit" : "initialize", amount: null, origin: "auto" };
  const intent = hover ?? selected ?? fallbackIntent;

  // A selected deposit/withdraw intent is meaningless until the vault exists, and vice versa.
  const effectiveIntent: Intent =
    intent.action === "initialize" && vaultExists && intent.origin !== "hover"
      ? fallbackIntent
      : intent.action !== "initialize" && !vaultExists && vault.vaultLoaded
        ? { action: "initialize", amount: null, origin: "auto" }
        : intent;

  const upgradeAuthority = metadata === undefined ? undefined : (metadata?.upgradeAuthority ?? null);

  const report = useMemo(
    () =>
      analyzeIntent(effectiveIntent.action, effectiveIntent.amount, {
        mode: vault.mode,
        wallet: vault.walletAddress,
        vaultPda: vault.vaultPda,
        vaultExists,
        balance: vault.vault?.balance ?? null,
        interactions: vault.vault?.interactions ?? null,
        solLamports: vault.solLamports,
        rentLamports: vault.rentLamports,
        upgradeAuthority,
      }),
    [
      effectiveIntent.action,
      effectiveIntent.amount,
      vault.mode,
      vault.walletAddress,
      vault.vaultPda,
      vaultExists,
      vault.vault?.balance,
      vault.vault?.interactions,
      vault.solLamports,
      vault.rentLamports,
      upgradeAuthority,
    ],
  );

  // ---------- Debounced pre-flight simulation of the exact instruction
  const [simulation, setSimulation] = useState<AsyncState<SimulationResult>>({ status: "idle" });
  const simulateRef = useRef(vault.simulate);
  simulateRef.current = vault.simulate;
  const canSimulate = vault.connected && vault.vaultLoaded && !vault.busy;
  const simKey = canSimulate ? `${vault.mode}:${report.key}` : null;

  useEffect(() => {
    if (!simKey) {
      setSimulation({ status: "idle" });
      return;
    }
    let cancelled = false;
    setSimulation({ status: "running" });
    const timer = setTimeout(async () => {
      try {
        const data = await simulateRef.current(report.action, report.amount);
        if (!cancelled) setSimulation({ status: "done", data });
      } catch (error) {
        if (!cancelled) setSimulation({ status: "error", error: humanizeError(error) });
      }
    }, vault.mode === "live" ? 650 : 280);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // report.action / amount are part of report.key
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [simKey]);

  // ---------- Optional LLM layer
  const [llm, setLlm] = useState<LlmStatus>({ enabled: false, provider: null, model: null });
  useEffect(() => {
    let cancelled = false;
    fetch("/api/explain")
      .then((response) => (response.ok ? response.json() : null))
      .then((json: LlmStatus | null) => {
        if (!cancelled && json) setLlm({ enabled: Boolean(json.enabled), provider: json.provider ?? null, model: json.model ?? null });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const [narrative, setNarrative] = useState<CopilotState["narrative"]>({ status: "idle" });
  const narrativeKey = useRef<string | null>(null);
  useEffect(() => {
    if (narrativeKey.current !== report.key) setNarrative({ status: "idle" });
  }, [report.key]);

  const requestNarrative = useCallback(async () => {
    if (!llm.enabled) return;
    narrativeKey.current = report.key;
    setNarrative({ status: "running" });
    try {
      const response = await fetch("/api/explain", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ type: "report", report: serializeReport(report) }),
      });
      const json = (await response.json()) as { text?: string; source?: ChatMessage["source"]; error?: string };
      if (!response.ok || !json.text) throw new Error(json.error ?? "No narrative returned");
      if (narrativeKey.current === report.key) setNarrative({ status: "done", data: { text: json.text, source: json.source ?? "local" } });
    } catch (error) {
      setNarrative({ status: "error", error: humanizeError(error) });
    }
  }, [llm.enabled, report]);

  // ---------- Q&A
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [answering, setAnswering] = useState(false);

  const ask = useCallback(
    async (question: string) => {
      const trimmed = question.trim();
      if (!trimmed || answering) return;
      setMessages((current) => [...current, { id: newId(), role: "user", text: trimmed, source: "local" }]);
      setAnswering(true);

      const local = answerLocally(trimmed);
      // Curated answers are instant and exact; the LLM handles anything outside the knowledge base.
      if (local.entry || !llm.enabled) {
        await new Promise((resolve) => setTimeout(resolve, 260));
        setMessages((current) => [...current, { id: newId(), role: "assistant", text: local.answer, source: "local" }]);
        setAnswering(false);
        return;
      }
      try {
        const response = await fetch("/api/explain", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ type: "question", question: trimmed, report: serializeReport(report) }),
        });
        const json = (await response.json()) as { text?: string; source?: ChatMessage["source"]; error?: string };
        if (!response.ok || !json.text) throw new Error(json.error ?? "No answer");
        setMessages((current) => [...current, { id: newId(), role: "assistant", text: json.text!, source: json.source ?? "local" }]);
      } catch {
        setMessages((current) => [...current, { id: newId(), role: "assistant", text: local.answer, source: "local" }]);
      } finally {
        setAnswering(false);
      }
    },
    [answering, llm.enabled, report],
  );

  // ---------- Adversarial simulation
  const toast = useToast();
  const [exploit, setExploit] = useState<AsyncState<ExploitReport>>({ status: "idle" });
  const exploitRunning = useRef(false);
  const runExploit = useCallback(async () => {
    if (exploitRunning.current) return;
    exploitRunning.current = true;
    setExploit({ status: "running" });
    toast({ title: "Attack simulation started", description: "4 scenarios · fresh attacker keypair", tone: "info" });
    try {
      const data = await vault.runExploitTest();
      setExploit({ status: "done", data });
      const rejected = data.scenarios.filter((s) => s.rejected).length;
      toast({
        title: `${rejected}/${data.scenarios.length} attacks rejected`,
        description: `${data.source === "devnet" ? "verified on devnet" : "modeled"} · ${[...new Set(data.scenarios.map((s) => s.errorCode).filter(Boolean))].join(" / ")}`,
        tone: rejected === data.scenarios.length ? "success" : "error",
      });
    } catch (error) {
      const human = humanizeError(error);
      setExploit({ status: "error", error: human });
      toast({ title: "Attack simulation failed", description: human.title, tone: "error" });
    } finally {
      exploitRunning.current = false;
    }
  }, [vault, toast]);

  useEffect(() => {
    setExploit({ status: "idle" });
  }, [vault.mode, vault.walletAddress]);

  const value: CopilotState = {
    intent: effectiveIntent,
    setSelectedIntent,
    setHoverIntent,
    report,
    simulation,
    llm,
    narrative,
    requestNarrative,
    messages,
    ask,
    answering,
    exploit,
    runExploit,
  };

  return <CopilotContext.Provider value={value}>{children}</CopilotContext.Provider>;
}

export function useCopilot(): CopilotState {
  const context = useContext(CopilotContext);
  if (!context) throw new Error("useCopilot must be used inside <CopilotProvider>");
  return context;
}
