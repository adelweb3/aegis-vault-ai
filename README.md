# AegisVault AI

**Non-Custodial Solana PDA + Pre-Sign Copilot.** A Next.js dApp for the `ai_vault` Anchor program on Solana Devnet
(`27tf1szQ4Sq2Ab4MzQEDvZKdGJJDgvdKii8jSWZcWkhe`). Before you sign anything, it audits the transaction: it inspects the instruction, simulates it against the live program, and runs an adversarial test.

## Highlights

- **Live Devnet mode**: Phantom / Solflare via `@solana/wallet-adapter`. Initialize, deposit and withdraw on the deployed program, with live updates through `onAccountChange` and vault history decoded from the ledger.
- **Sandbox mode** (one click, no wallet): a real keypair and a real PDA, with the program's exact validation rules. Only signing and confirmation are simulated. Includes fault injection (wallet rejection, RPC timeout).
- **Pre-Sign Security Auditor**: a deterministic local engine that needs no API key:
  - verdict and state diff
  - accounts with their writable / signer flags, read from the IDL
  - pre-flight `simulateTransaction` with compute units and the decoded post-state
  - protection checklist
  - adversarial simulation: a fresh attacker key tries to drain or spoof a vault, and the result comes back from devnet itself
- **Optional LLM layer**: `/api/explain` adds AI narratives and open questions when `ANTHROPIC_API_KEY` or `OPENAI_API_KEY` is set. Keys stay on the server.
- **Under the Hood**: request flow, live program metadata (upgrade authority, ProgramData, deploy slot), IDL viewer, and the Rust constraints.

## Contract facts (verified on devnet)

| Item | Value |
| --- | --- |
| IDL format | Anchor legacy (`isMut` / `isSigner`, `publicKey`) → client pinned to `@coral-xyz/anchor@0.29.0` |
| Instructions | `initializeVault()` · `depositPoints(amount: u64)` · `withdrawPoints(amount: u64)` |
| Vault PDA | `seeds = ["vault", user.key()]` |
| Account | `VaultAccount { owner: Pubkey, balance: u64, interactions: u64 }` (56 bytes) |
| Errors | `6000 InvalidAmount` · `6001 InsufficientFunds` |
| Access control | Foreign signer → `ConstraintSeeds (2006)`; wrong owner account → `ConstraintHasOne (2001)` |

## Project structure

```
src/
├─ app/
│  ├─ page.tsx                  /       Home: hero, blind-signing comparator, security pillars
│  ├─ vault/page.tsx            /vault  Vault console + pre-sign auditor + attack simulator
│  ├─ about/page.tsx            /about  Architecture narrative, PDA calculator, roadmap, internals
│  ├─ api/explain/route.ts      Optional LLM endpoint (Anthropic / OpenAI)
│  ├─ layout.tsx                Shared shell: providers, scroll progress, header, ⌘K, toasts, footer
│  └─ globals.css               Design tokens, grid, spotlight cards, wallet modal theme
├─ components/
│  ├─ home/                     Hero, Comparator, Pillars
│  ├─ vault/                    Workspace, Identity & PDA, metrics, action console, welcome
│  ├─ copilot/copilot-panel.tsx Pre-Sign Security Auditor + Live Devnet Attack Simulator + Q&A
│  ├─ about/                    PDA calculator, roadmap timeline, collapsible internals
│  ├─ activity/tx-feed.tsx      Live transaction feed
│  ├─ header/                   Telemetry header, fixed-width mode toggle and wallet button
│  ├─ command-palette.tsx       ⌘K / Ctrl+K palette
│  └─ ui/                       Primitives, spotlight card, scroll progress
├─ context/                     Toasts, network telemetry, vault controller, copilot
└─ hooks/ · idl/ · lib/ · providers/
```

## Run locally

```bash
npm install          # on Windows PowerShell, use npm.cmd if scripts are blocked
cp .env.example .env.local   # optional
npm run dev                  # http://localhost:3000
```

Set Phantom to Devnet (Settings → Developer Settings → Testnet Mode) and get devnet SOL from https://faucet.solana.com.

## Deploy on Vercel

```bash
npm i -g vercel
vercel          # preview
vercel --prod   # production
```

Or import the Git repository at vercel.com/new. Optional environment variables: `NEXT_PUBLIC_SOLANA_RPC_URL`, `ANTHROPIC_API_KEY` (+ `ANTHROPIC_MODEL`), `OPENAI_API_KEY` (+ `OPENAI_MODEL`).

## Customize

- Portfolio links: `PORTFOLIO_LINKS` in `src/lib/config.ts`
- Footer copy: `src/components/site-footer.tsx`
