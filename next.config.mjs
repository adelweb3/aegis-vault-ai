import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Pin the tracing root to this folder (a stray lockfile higher up would otherwise be picked).
  outputFileTracingRoot: projectRoot,
  experimental: {
    // Rewrites barrel imports to direct module imports, which keeps the bundle small.
    optimizePackageImports: ["lucide-react", "@solana/wallet-adapter-wallets"],
  },
  webpack: (config, { isServer }) => {
    // Optional peer dependencies pulled in by WalletConnect / Ledger / Trezor adapters.
    // They are never used in the browser, so we mark them external instead of polyfilling them.
    config.externals = [...(config.externals ?? []), "pino-pretty", "lokijs", "encoding"];

    // The WalletConnect adapter bundled by @solana/wallet-adapter-wallets pulls in viem/ox, whose
    // EVM "tempo" module uses a dynamic import that webpack flags as a critical dependency.
    // That code path is never reached by the Phantom / Solflare adapters used here.
    config.ignoreWarnings = [
      ...(config.ignoreWarnings ?? []),
      (warning) =>
        /Critical dependency/.test(warning.message ?? "") &&
        /[\\/]node_modules[\\/](ox|viem)[\\/]/.test(String(warning.module?.resource ?? "")),
    ];

    if (!isServer) {
      config.resolve.fallback = {
        ...(config.resolve.fallback ?? {}),
        fs: false,
        net: false,
        tls: false,
        path: false,
        os: false,
      };
    }
    return config;
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'",
          },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
