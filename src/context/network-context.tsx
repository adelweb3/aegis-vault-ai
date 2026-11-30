"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useConnection } from "@solana/wallet-adapter-react";
import { fetchProgramMetadata, type ProgramMetadata } from "@/lib/vault-client";

export interface RpcTelemetry {
  status: "connecting" | "online" | "degraded" | "offline";
  latencyMs: number | null;
  slot: number | null;
  version: string | null;
  checkedAt: number | null;
}

interface NetworkState {
  telemetry: RpcTelemetry;
  /** undefined while loading, null if it could not be read. */
  metadata: ProgramMetadata | null | undefined;
}

const NetworkContext = createContext<NetworkState | null>(null);

const POLL_MS = 12_000;

export function NetworkProvider({ children }: { children: ReactNode }) {
  const { connection } = useConnection();
  const [telemetry, setTelemetry] = useState<RpcTelemetry>({
    status: "connecting",
    latencyMs: null,
    slot: null,
    version: null,
    checkedAt: null,
  });
  const [metadata, setMetadata] = useState<ProgramMetadata | null | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    connection
      .getVersion()
      .then((v) => !cancelled && setTelemetry((t) => ({ ...t, version: v["solana-core"] })))
      .catch(() => undefined);

    const probe = async () => {
      const start = performance.now();
      try {
        const slot = await connection.getSlot("confirmed");
        const latencyMs = Math.round(performance.now() - start);
        if (!cancelled) {
          setTelemetry((t) => ({ ...t, status: latencyMs > 1_500 ? "degraded" : "online", latencyMs, slot, checkedAt: Date.now() }));
        }
      } catch {
        if (!cancelled) setTelemetry((t) => ({ ...t, status: "offline", latencyMs: null, checkedAt: Date.now() }));
      }
      if (!cancelled) timer = setTimeout(probe, document.hidden ? POLL_MS * 3 : POLL_MS);
    };
    void probe();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [connection]);

  useEffect(() => {
    let cancelled = false;
    fetchProgramMetadata(connection)
      .then((m) => !cancelled && setMetadata(m))
      .catch(() => !cancelled && setMetadata(null));
    return () => {
      cancelled = true;
    };
  }, [connection]);

  return <NetworkContext.Provider value={{ telemetry, metadata }}>{children}</NetworkContext.Provider>;
}

export function useNetwork(): NetworkState {
  const context = useContext(NetworkContext);
  if (!context) throw new Error("useNetwork must be used inside <NetworkProvider>");
  return context;
}
