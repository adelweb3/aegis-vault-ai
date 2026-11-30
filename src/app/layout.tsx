import type { Metadata, Viewport } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import { CommandPaletteProvider } from "@/components/command-palette";
import { SiteHeader } from "@/components/header/site-header";
import { SiteFooter } from "@/components/site-footer";
import { ScrollProgress } from "@/components/ui/scroll-progress";
import { AppProviders } from "@/providers/app-providers";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "AegisVault AI — Stop blind-signing on Solana",
    template: "%s · AegisVault AI",
  },
  description:
    "A non-custodial Solana vault with a pre-sign security copilot: every instruction decoded, every PDA verified, every attack simulated against the live program before you sign.",
  applicationName: "AegisVault AI",
  keywords: ["Solana", "Anchor", "PDA", "Devnet", "Phantom", "blind signing", "Web3 security", "dApp"],
  openGraph: {
    title: "AegisVault AI",
    description: "Non-Custodial Solana PDA + Pre-Sign Copilot",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#09090B",
  colorScheme: "dark",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body className="flex min-h-screen flex-col">
        <AppProviders>
          <CommandPaletteProvider>
            <ScrollProgress />
            <SiteHeader />
            <div className="flex-1">{children}</div>
            <SiteFooter />
          </CommandPaletteProvider>
        </AppProviders>
      </body>
    </html>
  );
}
