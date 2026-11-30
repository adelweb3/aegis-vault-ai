export interface KnowledgeEntry {
  id: string;
  question: string;
  answer: string;
  keywords: string[];
  quick?: boolean;
}

export const KNOWLEDGE_BASE: KnowledgeEntry[] = [
  {
    id: "steal",
    quick: true,
    question: "Can the developer steal my funds?",
    keywords: ["steal", "developer", "deployer", "rug", "drain", "safe", "trust", "funds", "hack", "admin"],
    answer:
      'No, and you can verify it yourself. (1) deposit_points and withdraw_points receive your wallet as a read-only signer, so the program has no way to debit it. (2) The vault is a PDA derived from ["vault", your key]: it has no private key, so the deployer cannot sign for it. (3) Every mutation re-derives the PDA from the signer, and a foreign key is rejected with ConstraintSeeds (2006). Run the exploit simulation below to watch it fail against devnet. One honest caveat: the program is upgradeable, so its upgrade authority could deploy new logic. On mainnet that authority belongs in a multisig or should be revoked. Note that the vault stores points as a u64 counter; it holds no SOL or SPL tokens beyond its rent deposit.',
  },
  {
    id: "pda",
    quick: true,
    question: "What is a PDA on Solana?",
    keywords: ["pda", "program derived", "address", "seed", "seeds", "bump", "derive", "curve"],
    answer:
      'A Program Derived Address is computed from a list of seeds plus a program ID, then "bumped" off the ed25519 curve so that no private key can ever exist for it. Here the frontend calls PublicKey.findProgramAddressSync(["vault", yourPubkey], 27tf…Wkhe) and gets the same address the Rust program derives on-chain. The derivation is deterministic, so anyone can recompute and audit it. Because there is no key, only the owning program can sign for the PDA, and this program only writes to it when the matching wallet signs.',
  },
  {
    id: "rent",
    quick: true,
    question: "Why does initialization cost rent?",
    keywords: ["rent", "cost", "fee", "fees", "initialize", "initialization", "lamports", "pay", "price", "sol"],
    answer:
      "Every Solana account must hold a minimum lamport balance proportional to its size to stay alive (rent exemption). The vault is 56 bytes: an 8-byte Anchor discriminator, a 32-byte owner, a u64 balance and a u64 interaction counter, which costs about 0.00093 SOL on devnet. You pay it once, and it stays locked inside your own PDA rather than going to the developer. The ~0.000005 SOL network fee goes to validators. This program has no close instruction, so the deposit stays with the account; adding a close_vault instruction would let owners reclaim it.",
  },
  {
    id: "has-one",
    question: "What does has_one = owner do?",
    keywords: ["has_one", "hasone", "owner", "constraint", "check", "anchor"],
    answer:
      "has_one = owner is an Anchor account constraint. Before your instruction logic runs, Anchor compares vault.owner (stored on-chain at init) with the owner account passed in the transaction and aborts with ConstraintHasOne (2001) on mismatch. This program pairs it with seeds = [\"vault\", user.key()], which binds the vault to the actual signer. The seeds check is what stops an attacker who passes your wallet as owner without your signature.",
  },
  {
    id: "discriminator",
    question: "What is an Anchor discriminator?",
    keywords: ["discriminator", "sighash", "selector", "bytes", "instruction data", "hash"],
    answer:
      'Anchor prefixes every instruction with 8 bytes: sha256("global:<snake_case_name>")[0..8]. For example deposit_points is b84937ee67f74ce4, followed by the amount as a little-endian u64. Accounts get the same treatment with sha256("account:VaultAccount"). Anchor rejects data whose discriminator does not match, which prevents type confusion between instructions and accounts.',
  },
  {
    id: "simulation",
    question: "How does the pre-flight simulation work?",
    keywords: ["simulate", "simulation", "preflight", "pre-flight", "compute", "units", "cu", "test"],
    answer:
      "Before you sign, the copilot builds the exact transaction and sends it to devnet's simulateTransaction with sigVerify disabled. The validator executes the real program against current state and returns logs, compute units and the post-transaction vault account, which the app decodes with the IDL. Nothing is signed or broadcast. The exploit test uses the same mechanism with a freshly generated attacker key.",
  },
  {
    id: "sandbox",
    question: "What is Sandbox mode?",
    keywords: ["sandbox", "demo", "simulated", "fake", "without wallet", "no wallet"],
    answer:
      "Sandbox mode lets you try every flow without Phantom. It generates a real keypair in your browser, derives its real vault PDA, and applies the same validation rules as the Rust program (InvalidAmount, InsufficientFunds, owner checks). Signing and network confirmation are simulated, and you can inject faults such as a rejected signature or an RPC timeout to see how errors are handled. Switch to Live Devnet to write to the deployed program.",
  },
  {
    id: "lost-wallet",
    question: "What happens if I lose my wallet?",
    keywords: ["lose", "lost", "recover", "recovery", "seed phrase", "backup"],
    answer:
      "The vault is bound to your public key, and only a signature from that key can modify it. If you lose the key, no one can recover the vault, including the developer. That is what non-custodial means. Back up your seed phrase. For production, a recovery path would be an explicit program feature (for example a guardian multisig), never a hidden admin key.",
  },
];

export const QUICK_QUESTIONS = KNOWLEDGE_BASE.filter((entry) => entry.quick);

export const FALLBACK_ANSWER =
  "Offline, I answer questions about this vault: security, PDAs, rent, has_one, discriminators, simulations and Sandbox mode. Add an ANTHROPIC_API_KEY or OPENAI_API_KEY to the server to unlock open-ended questions.";

export function answerLocally(question: string): { entry: KnowledgeEntry | null; answer: string } {
  const text = question.toLowerCase();
  let best: KnowledgeEntry | null = null;
  let bestScore = 0;
  for (const entry of KNOWLEDGE_BASE) {
    const score = entry.keywords.reduce((total, keyword) => (text.includes(keyword) ? total + keyword.length : total), 0);
    if (score > bestScore) {
      best = entry;
      bestScore = score;
    }
  }
  return best ? { entry: best, answer: best.answer } : { entry: null, answer: FALLBACK_ANSWER };
}
