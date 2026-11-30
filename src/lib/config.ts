import { PublicKey } from "@solana/web3.js";

export const PROGRAM_ID_STRING = "27tf1szQ4Sq2Ab4MzQEDvZKdGJJDgvdKii8jSWZcWkhe";
export const PROGRAM_ID = new PublicKey(PROGRAM_ID_STRING);

export const CLUSTER = "devnet" as const;
export const RPC_ENDPOINT =
  process.env.NEXT_PUBLIC_SOLANA_RPC_URL && process.env.NEXT_PUBLIC_SOLANA_RPC_URL.length > 0
    ? process.env.NEXT_PUBLIC_SOLANA_RPC_URL
    : "https://api.devnet.solana.com";

/** PDA seed prefix. Verified against the deployed program: seeds = [b"vault", user.key()]. */
export const VAULT_SEED = "vault";

/** 8-byte Anchor discriminator + owner (32) + balance (u64) + interactions (u64). */
export const VAULT_ACCOUNT_SIZE = 8 + 32 + 8 + 8;

/** Base fee for a single-signature transaction without priority fees. */
export const BASE_FEE_LAMPORTS = 5_000;

/** Rent for a 56-byte account measured on devnet; used until the RPC answers. */
export const FALLBACK_RENT_LAMPORTS = 934_720;

export const LOW_BALANCE_LAMPORTS = 10_000_000; // 0.01 SOL

/** Anchor discriminators: sha256("global:<snake_case_name>")[0..8] and sha256("account:VaultAccount")[0..8]. */
export const DISCRIMINATORS = {
  initialize: "30bfa32c47813fa4",
  deposit: "b84937ee67f74ce4",
  withdraw: "5fed584b2b6f227c",
  vaultAccount: "e6fbf1538bca5d1c",
} as const;

/** Compute units measured by simulating each instruction against the deployed program. */
export const MEASURED_COMPUTE_UNITS = {
  initialize: 9_346,
  deposit: 5_645,
  withdraw: 5_646,
} as const;

export const FAUCET_URL = "https://faucet.solana.com";

export const explorerAddressUrl = (address: string) =>
  `https://explorer.solana.com/address/${address}?cluster=${CLUSTER}`;

export const explorerTxUrl = (signature: string) =>
  `https://explorer.solana.com/tx/${signature}?cluster=${CLUSTER}`;

export const PORTFOLIO_LINKS = {
  fiverr: "https://www.fiverr.com/adelweb3",
  twitter: "https://x.com/adel_web3",
  github: "https://github.com/adelweb3",
} as const;
