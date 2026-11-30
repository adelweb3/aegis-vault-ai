import type { HumanError } from "./types";

interface KnownCode {
  name: string;
  title: string;
  detail: string;
  kind: HumanError["kind"];
}

/** Program errors (from the IDL) plus the Anchor framework errors this program can surface. */
const KNOWN_CODES: Record<number, KnownCode> = {
  6000: {
    name: "InvalidAmount",
    title: "Amount must be greater than zero",
    detail: "The program rejects zero-value deposits and withdrawals. Enter a positive whole number of points.",
    kind: "program",
  },
  6001: {
    name: "InsufficientFunds",
    title: "Withdrawal exceeds your vault balance",
    detail: "The vault does not hold enough points for this withdrawal. Use MAX to withdraw your full balance.",
    kind: "program",
  },
  2001: {
    name: "ConstraintHasOne",
    title: "Owner check failed",
    detail: "The owner account passed in does not match the owner stored in the vault (has_one = owner).",
    kind: "program",
  },
  2006: {
    name: "ConstraintSeeds",
    title: "This vault belongs to a different signer",
    detail: 'The vault address is re-derived from ["vault", signer]. A different signer resolves to a different PDA, so the program refuses the call.',
    kind: "program",
  },
  3012: {
    name: "AccountNotInitialized",
    title: "Vault not initialized yet",
    detail: "Initialize your vault PDA before depositing or withdrawing.",
    kind: "program",
  },
};

export function describeProgramCode(code: number): KnownCode | null {
  return KNOWN_CODES[code] ?? null;
}

function errorText(error: unknown): string {
  if (!error) return "";
  if (typeof error === "string") return error;
  const parts: string[] = [];
  const candidate = error as {
    name?: unknown;
    message?: unknown;
    logs?: unknown;
    error?: unknown;
    cause?: unknown;
    transactionMessage?: unknown;
    transactionLogs?: unknown;
  };
  if (typeof candidate.name === "string") parts.push(candidate.name);
  if (typeof candidate.message === "string") parts.push(candidate.message);
  if (typeof candidate.transactionMessage === "string") parts.push(candidate.transactionMessage);
  if (Array.isArray(candidate.logs)) parts.push(candidate.logs.join("\n"));
  if (Array.isArray(candidate.transactionLogs)) parts.push(candidate.transactionLogs.join("\n"));
  if (candidate.error && candidate.error !== error) parts.push(errorText(candidate.error));
  if (candidate.cause && candidate.cause !== error) parts.push(errorText(candidate.cause));
  if (parts.length === 0) {
    try {
      parts.push(JSON.stringify(error));
    } catch {
      parts.push(String(error));
    }
  }
  return parts.join(" | ");
}

/** Extracts a custom program error code from any Solana / Anchor / wallet error shape. */
export function extractProgramCode(error: unknown): number | null {
  const text = errorText(error);
  const hex = text.match(/custom program error: 0x([0-9a-f]+)/i);
  if (hex?.[1]) return parseInt(hex[1], 16);
  const anchor = text.match(/Error Number: (\d+)/);
  if (anchor?.[1]) return parseInt(anchor[1], 10);
  const json = text.match(/"Custom"\s*:\s*(\d+)/);
  if (json?.[1]) return parseInt(json[1], 10);
  if (error && typeof error === "object" && "code" in error) {
    const code = (error as { code: unknown }).code;
    if (typeof code === "number" && code >= 2000) return code;
  }
  return null;
}

/** Translates any wallet, RPC or program failure into a clear, actionable message. */
export function humanizeError(error: unknown): HumanError {
  const text = errorText(error);
  const lower = text.toLowerCase();

  const programCode = extractProgramCode(error);
  if (programCode !== null) {
    const known = describeProgramCode(programCode);
    if (known) {
      return { title: known.title, detail: known.detail, kind: known.kind, code: programCode, codeName: known.name };
    }
    return {
      title: `Program rejected the transaction (code ${programCode})`,
      detail: "The on-chain program returned an error. No state was changed and only the network fee may have been charged.",
      kind: "program",
      code: programCode,
    };
  }

  const walletCode =
    error && typeof error === "object" && "code" in error ? (error as { code: unknown }).code : undefined;
  if (
    walletCode === 4001 ||
    lower.includes("user rejected") ||
    lower.includes("rejected the request") ||
    lower.includes("user denied") ||
    lower.includes("request rejected") ||
    lower.includes("cancelled") ||
    lower.includes("canceled")
  ) {
    return {
      title: "Signature cancelled",
      detail: "You declined the request in your wallet. Nothing was sent to the network and no fee was charged.",
      kind: "user",
    };
  }

  if (lower.includes("already in use")) {
    return {
      title: "Vault already initialized",
      detail: "A vault PDA already exists for this wallet. Refresh to load it; you can deposit right away.",
      kind: "program",
    };
  }

  if (
    lower.includes("insufficient lamports") ||
    lower.includes("insufficient funds for fee") ||
    lower.includes("insufficientfundsforfee") ||
    lower.includes("insufficientfundsforrent") ||
    lower.includes("no record of a prior credit") ||
    lower.includes("accountnotfound")
  ) {
    return {
      title: "Not enough devnet SOL",
      detail: "Your wallet cannot cover the network fee or rent deposit. Request free devnet SOL from the faucet, then retry.",
      kind: "funds",
    };
  }

  if (lower.includes("walletnotconnected") || lower.includes("wallet not connected")) {
    return { title: "Wallet not connected", detail: "Connect Phantom to sign devnet transactions.", kind: "wallet" };
  }

  if (lower.includes("blockheight exceeded") || lower.includes("block height exceeded") || lower.includes("expired")) {
    return {
      title: "Transaction expired",
      detail: "The network did not confirm the transaction before its blockhash expired. It was not executed; retry safely.",
      kind: "network",
    };
  }

  if (lower.includes("timeout") || lower.includes("timed out") || lower.includes("not confirmed in")) {
    return {
      title: "Confirmation timed out",
      detail: "Devnet is congested. The transaction may still land: check the activity feed or Solana Explorer before retrying.",
      kind: "network",
    };
  }

  if (lower.includes("429") || lower.includes("too many requests") || lower.includes("rate limit")) {
    return {
      title: "Devnet RPC is rate-limiting",
      detail: "The public RPC endpoint is throttling requests. Wait a few seconds or configure a dedicated RPC URL.",
      kind: "network",
    };
  }

  if (lower.includes("failed to fetch") || lower.includes("network request failed") || lower.includes("econn")) {
    return {
      title: "Devnet RPC unreachable",
      detail: "Could not reach the Solana devnet RPC. Check your connection and retry.",
      kind: "network",
    };
  }

  if (lower.includes("walletsigntransactionerror") || lower.includes("walletsendtransactionerror")) {
    return {
      title: "Wallet could not send the transaction",
      detail: "Make sure Phantom is unlocked and set to Devnet (Settings → Developer Settings → Testnet Mode).",
      kind: "wallet",
    };
  }

  return {
    title: "Unexpected error",
    detail: text.length > 0 ? text.slice(0, 220) : "Something went wrong. Please retry.",
    kind: "unknown",
  };
}
