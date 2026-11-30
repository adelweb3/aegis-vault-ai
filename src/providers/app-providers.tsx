"use client";

import type { ReactNode } from "react";
import { CopilotProvider } from "@/context/copilot-context";
import { NetworkProvider } from "@/context/network-context";
import { ToastProvider } from "@/context/toast-context";
import { VaultProvider } from "@/context/vault-context";
import { SolanaProvider } from "./solana-provider";

/**
 * Mounted once in the root layout, so wallet connection, mode, sandbox state and the copilot
 * survive client-side navigation between /, /vault and /about.
 */
export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
      <SolanaProvider>
        <NetworkProvider>
          <VaultProvider>
            <CopilotProvider>{children}</CopilotProvider>
          </VaultProvider>
        </NetworkProvider>
      </SolanaProvider>
    </ToastProvider>
  );
}
