import type { Metadata } from "next";
import { VaultWorkspace } from "@/components/vault/vault-workspace";

export const metadata: Metadata = {
  title: "Vault Console",
  description: "Initialize, deposit and withdraw on your Solana devnet vault PDA, with a pre-sign audit and a live attack simulator.",
};

export default function VaultPage() {
  return <VaultWorkspace />;
}
