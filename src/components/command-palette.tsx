"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowRight,
  Bug,
  Copy,
  CornerDownLeft,
  ExternalLink,
  FlaskConical,
  Home,
  Info,
  Radio,
  Search,
  Vault,
} from "lucide-react";
import { useCopilot } from "@/context/copilot-context";
import { useToast } from "@/context/toast-context";
import { useVault } from "@/context/vault-context";
import { explorerAddressUrl, PROGRAM_ID_STRING } from "@/lib/config";
import { cn, shortAddress } from "@/lib/format";

interface Command {
  id: string;
  group: "Navigate" | "Vault" | "Program";
  label: string;
  hint?: string;
  icon: ReactNode;
  keywords: string;
  run: () => void | Promise<void>;
}

const PaletteContext = createContext<{ open: () => void } | null>(null);

export function useCommandPalette() {
  const context = useContext(PaletteContext);
  if (!context) throw new Error("useCommandPalette must be used inside <CommandPaletteProvider>");
  return context;
}

function scrollToId(id: string, attempts = 12) {
  const node = document.getElementById(id);
  if (node) {
    node.scrollIntoView({ behavior: "smooth", block: "center" });
    return;
  }
  if (attempts > 0) setTimeout(() => scrollToId(id, attempts - 1), 120);
}

export function CommandPaletteProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);

  const router = useRouter();
  const pathname = usePathname();
  const vault = useVault();
  const copilot = useCopilot();
  const toast = useToast();

  const open = useCallback(() => setIsOpen(true), []);
  const close = useCallback(() => {
    setIsOpen(false);
    setQuery("");
    setActive(0);
  }, []);

  // Global shortcut: Cmd+K on macOS, Ctrl+K elsewhere.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setIsOpen((value) => !value);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    requestAnimationFrame(() => inputRef.current?.focus());
    return () => {
      document.body.style.overflow = previous;
    };
  }, [isOpen]);

  const commands = useMemo<Command[]>(() => {
    const go = (href: string) => () => {
      if (pathname !== href) router.push(href);
    };
    const list: Command[] = [
      { id: "nav-home", group: "Navigate", label: "Go to Home", hint: "/", icon: <Home className="h-4 w-4" />, keywords: "home landing", run: go("/") },
      { id: "nav-vault", group: "Navigate", label: "Go to Vault", hint: "/vault", icon: <Vault className="h-4 w-4" />, keywords: "vault app console", run: go("/vault") },
      { id: "nav-about", group: "Navigate", label: "Go to About & Roadmap", hint: "/about", icon: <Info className="h-4 w-4" />, keywords: "about roadmap pda calculator idl", run: go("/about") },
      {
        id: "mode-live",
        group: "Vault",
        label: "Switch to Live Devnet",
        hint: vault.mode === "live" ? "active" : undefined,
        icon: <Radio className="h-4 w-4 text-accent" />,
        keywords: "live devnet mode phantom toggle",
        run: () => {
          vault.setMode("live");
          toast({ title: "Mode: Live Devnet", description: "Transactions are signed by your wallet", tone: "success" });
        },
      },
      {
        id: "mode-sandbox",
        group: "Vault",
        label: "Switch to Sandbox",
        hint: vault.mode === "sandbox" ? "active" : undefined,
        icon: <FlaskConical className="h-4 w-4 text-warn" />,
        keywords: "sandbox demo mode toggle no wallet",
        run: () => {
          vault.launchSandbox();
          toast({ title: "Mode: Sandbox", description: "Signing and confirmation are simulated", tone: "warn" });
        },
      },
      {
        id: "attack",
        group: "Vault",
        label: "Run Attack Simulation",
        hint: "devnet",
        icon: <Bug className="h-4 w-4" />,
        keywords: "attack exploit simulate security adversarial",
        run: () => {
          if (pathname !== "/vault") router.push("/vault");
          void copilot.runExploit();
          scrollToId("attack-simulator");
        },
      },
      {
        id: "copy-program",
        group: "Program",
        label: "Copy Program ID",
        hint: shortAddress(PROGRAM_ID_STRING),
        icon: <Copy className="h-4 w-4" />,
        keywords: "copy program id address",
        run: async () => {
          await navigator.clipboard.writeText(PROGRAM_ID_STRING).catch(() => undefined);
          toast({ title: "Copied to clipboard", description: PROGRAM_ID_STRING, tone: "success" });
        },
      },
      {
        id: "open-explorer",
        group: "Program",
        label: "Open program in Solana Explorer",
        icon: <ExternalLink className="h-4 w-4" />,
        keywords: "explorer program open",
        run: () => {
          window.open(explorerAddressUrl(PROGRAM_ID_STRING), "_blank", "noopener,noreferrer");
        },
      },
    ];
    if (vault.vaultPda) {
      const pda = vault.vaultPda;
      list.splice(6, 0, {
        id: "copy-pda",
        group: "Program",
        label: "Copy my Vault PDA",
        hint: shortAddress(pda),
        icon: <Copy className="h-4 w-4" />,
        keywords: "copy vault pda address",
        run: async () => {
          await navigator.clipboard.writeText(pda).catch(() => undefined);
          toast({ title: "Copied to clipboard", description: pda, tone: "success" });
        },
      });
    }
    return list;
  }, [pathname, router, vault, copilot, toast]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter((command) => `${command.label} ${command.keywords}`.toLowerCase().includes(q));
  }, [commands, query]);

  useEffect(() => setActive(0), [query]);

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const execute = (command: Command | undefined) => {
    if (!command) return;
    close();
    void command.run();
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((index) => (filtered.length === 0 ? 0 : (index + 1) % filtered.length));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((index) => (filtered.length === 0 ? 0 : (index - 1 + filtered.length) % filtered.length));
    } else if (event.key === "Enter") {
      event.preventDefault();
      execute(filtered[active]);
    } else if (event.key === "Escape") {
      event.preventDefault();
      close();
    }
  };

  let lastGroup: string | null = null;

  return (
    <PaletteContext.Provider value={{ open }}>
      {children}
      {isOpen ? (
        <div className="fixed inset-0 z-[70] flex items-start justify-center px-4 pt-[12vh]" role="dialog" aria-modal="true" aria-label="Command palette">
          <button type="button" aria-label="Close command palette" onClick={close} className="absolute inset-0 bg-bg/70 backdrop-blur-sm" />
          <div className="relative w-full max-w-[560px] animate-fade-up overflow-hidden rounded-xl border border-line-strong bg-surface shadow-2xl shadow-black/70">
            <div className="flex items-center gap-2.5 border-b border-line px-4">
              <Search className="h-4 w-4 shrink-0 text-subtle" />
              <input
                ref={inputRef}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={onKeyDown}
                placeholder="Type a command or search…"
                className="h-12 min-w-0 flex-1 bg-transparent text-sm text-fg outline-none placeholder:text-subtle"
                aria-label="Search commands"
                aria-activedescendant={filtered[active] ? `cmd-${filtered[active].id}` : undefined}
              />
              <kbd className="rounded border border-line bg-bg px-1.5 py-0.5 font-mono text-2xs text-subtle">ESC</kbd>
            </div>
            <ul ref={listRef} role="listbox" className="max-h-[360px] overflow-y-auto p-1.5 [scrollbar-width:thin]">
              {filtered.length === 0 ? <li className="px-3 py-6 text-center text-sm text-subtle">No matching command</li> : null}
              {filtered.map((command, index) => {
                const header = command.group !== lastGroup ? command.group : null;
                lastGroup = command.group;
                return (
                  <li key={command.id}>
                    {header ? <p className="px-2.5 pb-1 pt-2.5 font-mono text-2xs uppercase tracking-wider text-subtle">{header}</p> : null}
                    <button
                      type="button"
                      id={`cmd-${command.id}`}
                      role="option"
                      aria-selected={index === active}
                      data-index={index}
                      onMouseMove={() => setActive(index)}
                      onClick={() => execute(command)}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left text-sm transition-colors duration-100",
                        index === active ? "bg-surface-2 text-fg" : "text-muted",
                      )}
                    >
                      <span className={cn("shrink-0", index === active ? "text-fg" : "text-subtle")}>{command.icon}</span>
                      <span className="min-w-0 flex-1 truncate">{command.label}</span>
                      {command.hint ? <span className="shrink-0 font-mono text-2xs text-subtle">{command.hint}</span> : null}
                      {index === active ? <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-subtle" /> : <ArrowRight className="h-3.5 w-3.5 shrink-0 opacity-0" />}
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="flex items-center justify-between border-t border-line px-4 py-2 font-mono text-2xs text-subtle">
              <span>↑↓ navigate · ↵ run</span>
              <span>AegisVault command palette</span>
            </div>
          </div>
        </div>
      ) : null}
    </PaletteContext.Provider>
  );
}
