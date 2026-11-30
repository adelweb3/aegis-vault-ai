import { ArrowUpRight } from "lucide-react";
import { PORTFOLIO_LINKS } from "@/lib/config";

const STACK = ["Rust / Anchor", "Solana Devnet", "Next.js", "TypeScript", "AI Copilot"];

const LINKS = [
  { label: "Fiverr", href: PORTFOLIO_LINKS.fiverr },
  { label: "X / Twitter", href: PORTFOLIO_LINKS.twitter },
  { label: "GitHub", href: PORTFOLIO_LINKS.github },
];

export function SiteFooter() {
  return (
    <footer className="mt-10 border-t border-line">
      <div className="mx-auto flex max-w-[1440px] flex-col gap-6 px-4 py-8 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-3">
          <p className="text-sm text-muted">
            Designed &amp; deployed by <span className="font-medium text-fg">AdelWeb3</span> — Web3 Developer &amp; AI Integration
          </p>
          <ul className="flex flex-wrap gap-1.5">
            {STACK.map((item) => (
              <li key={item} className="rounded-md border border-line bg-surface px-2 py-0.5 font-mono text-2xs text-subtle">
                {item}
              </li>
            ))}
          </ul>
        </div>

        <div className="flex flex-col gap-3 lg:items-end">
          <p className="text-sm text-fg">Need a custom Solana dApp or AI-powered Web3 tool?</p>
          <div className="flex flex-wrap gap-2">
            {LINKS.map((link) => (
              <a
                key={link.label}
                href={link.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-line bg-surface px-3 text-xs text-muted transition-colors hover:border-line-strong hover:text-fg"
              >
                {link.label}
                <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
