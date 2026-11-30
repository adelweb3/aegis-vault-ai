import { LAMPORTS_PER_SOL } from "@solana/web3.js";

export function shortAddress(address: string | null | undefined, head = 4, tail = 4): string {
  if (!address) return "—";
  if (address.length <= head + tail + 1) return address;
  return `${address.slice(0, head)}…${address.slice(-tail)}`;
}

export function formatPoints(value: bigint | number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  const asBigInt = typeof value === "bigint" ? value : BigInt(Math.round(value));
  return asBigInt.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

export function lamportsToSol(lamports: number): number {
  return lamports / LAMPORTS_PER_SOL;
}

export function formatSol(lamports: number | null | undefined, digits = 4): string {
  if (lamports === null || lamports === undefined) return "—";
  return lamportsToSol(lamports).toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: Math.max(digits, 9),
  });
}

/** Exact SOL string without float rounding noise, e.g. 934720 -> "0.00093472". */
export function lamportsToSolString(lamports: number): string {
  const whole = Math.floor(lamports / LAMPORTS_PER_SOL);
  const fraction = (lamports % LAMPORTS_PER_SOL).toString().padStart(9, "0").replace(/0+$/, "");
  return fraction.length > 0 ? `${whole}.${fraction}` : `${whole}`;
}

export function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return value.toLocaleString("en-US");
}

export function formatTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString("en-US", {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function timeAgo(timestamp: number, now: number = Date.now()): string {
  const seconds = Math.max(0, Math.round((now - timestamp) / 1000));
  if (seconds < 5) return "just now";
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

/** Parses a positive integer string into a u64-safe bigint. Returns null if invalid. */
export function parseAmount(input: string): bigint | null {
  const trimmed = input.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const value = BigInt(trimmed);
  const U64_MAX = BigInt("18446744073709551615");
  if (value > U64_MAX) return null;
  return value;
}

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}
