"use client";

import { useEffect, useRef, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { ChevronDown, Copy, ExternalLink, FlaskConical, LogOut, RotateCcw, Wallet } from "lucide-react";
import { useVault } from "@/context/vault-context";
import { useCopy } from "@/hooks/use-copy";
import { explorerAddressUrl } from "@/lib/config";
import { cn, shortAddress } from "@/lib/format";
import { Button } from "../ui/primitives";

/** Every state of this control renders at exactly 190px so the header never reflows. */
const FIXED = "w-[190px] shrink-0 justify-center";

function useClickOutside(onOutside: () => void) {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const handler = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) onOutside();
    };
    const escape = (event: KeyboardEvent) => event.key === "Escape" && onOutside();
    document.addEventListener("mousedown", handler);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("mousedown", handler);
      document.removeEventListener("keydown", escape);
    };
  }, [onOutside]);
  return ref;
}

function MenuItem({ icon, children, onClick, href }: { icon: React.ReactNode; children: React.ReactNode; onClick?: () => void; href?: string }) {
  const className = "flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm text-muted transition-colors hover:bg-surface-2 hover:text-fg";
  if (href) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={className} role="menuitem">
        {icon}
        {children}
      </a>
    );
  }
  return (
    <button type="button" onClick={onClick} className={className} role="menuitem">
      {icon}
      {children}
    </button>
  );
}

/** Client-only (loaded with next/dynamic, ssr: false) so wallet state can never cause a hydration mismatch. */
export default function WalletButton() {
  const vault = useVault();
  const wallet = useWallet();
  const { setVisible } = useWalletModal();
  const { copied, copy } = useCopy();
  const [open, setOpen] = useState(false);
  const menuRef = useClickOutside(() => setOpen(false));

  if (vault.mode === "sandbox") {
    if (!vault.walletAddress) {
      return (
        <Button variant="warn" size="sm" onClick={vault.launchSandbox} className={FIXED}>
          <FlaskConical className="h-3.5 w-3.5" />
          Start sandbox
        </Button>
      );
    }
    return (
      <div className="relative shrink-0" ref={menuRef}>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-haspopup="menu"
          aria-expanded={open}
          className="inline-flex h-8 w-[190px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-warn-line bg-warn-soft px-2.5 text-xs text-warn transition-colors hover:border-warn"
        >
          <FlaskConical className="h-3.5 w-3.5" />
          <span className="font-mono">{shortAddress(vault.walletAddress)}</span>
          <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", open && "rotate-180")} />
        </button>
        {open ? (
          <div role="menu" className="absolute right-0 top-10 z-50 w-56 animate-fade-up rounded-lg border border-line bg-surface p-1 shadow-2xl shadow-black/60">
            <p className="px-2.5 pb-1.5 pt-2 font-mono text-2xs uppercase tracking-wider text-subtle">Sandbox keypair</p>
            <MenuItem icon={<Copy className="h-4 w-4" />} onClick={() => void copy(vault.walletAddress!)}>
              {copied ? "Copied" : "Copy address"}
            </MenuItem>
            <MenuItem icon={<RotateCcw className="h-4 w-4" />} onClick={() => { vault.resetSandbox(); setOpen(false); }}>
              Reset sandbox
            </MenuItem>
            <MenuItem icon={<LogOut className="h-4 w-4" />} onClick={() => { vault.exitSandbox(); vault.setMode("live"); setOpen(false); }}>
              Exit to Live Devnet
            </MenuItem>
          </div>
        ) : null}
      </div>
    );
  }

  if (!wallet.publicKey) {
    return (
      <Button variant="primary" size="sm" loading={wallet.connecting} onClick={() => setVisible(true)} className={FIXED}>
        {!wallet.connecting ? <Wallet className="h-3.5 w-3.5" /> : null}
        {wallet.connecting ? "Connecting…" : "Connect Phantom"}
      </Button>
    );
  }

  const address = wallet.publicKey.toBase58();
  return (
    <div className="relative shrink-0" ref={menuRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="inline-flex h-8 w-[190px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-line bg-surface-2 px-2.5 text-xs text-fg transition-colors hover:border-line-strong"
      >
        {wallet.wallet?.adapter.icon ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={wallet.wallet.adapter.icon} alt="" className="h-4 w-4 rounded" />
        ) : (
          <Wallet className="h-3.5 w-3.5" />
        )}
        <span className="font-mono">{shortAddress(address)}</span>
        <ChevronDown className={cn("h-3.5 w-3.5 text-subtle transition-transform", open && "rotate-180")} />
      </button>
      {open ? (
        <div role="menu" className="absolute right-0 top-10 z-50 w-56 animate-fade-up rounded-lg border border-line bg-surface p-1 shadow-2xl shadow-black/60">
          <p className="px-2.5 pb-1.5 pt-2 font-mono text-2xs uppercase tracking-wider text-subtle">{wallet.wallet?.adapter.name ?? "Wallet"} · Devnet</p>
          <MenuItem icon={<Copy className="h-4 w-4" />} onClick={() => void copy(address)}>
            {copied ? "Copied" : "Copy address"}
          </MenuItem>
          <MenuItem icon={<ExternalLink className="h-4 w-4" />} href={explorerAddressUrl(address)}>
            View on Explorer
          </MenuItem>
          <MenuItem icon={<Wallet className="h-4 w-4" />} onClick={() => { setVisible(true); setOpen(false); }}>
            Change wallet
          </MenuItem>
          <MenuItem icon={<LogOut className="h-4 w-4" />} onClick={() => { void wallet.disconnect(); setOpen(false); }}>
            Disconnect
          </MenuItem>
        </div>
      ) : null}
    </div>
  );
}
