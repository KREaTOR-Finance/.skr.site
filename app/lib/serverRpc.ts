// Server-only RPC access. The Helius key stays in server env vars and is never returned or logged.
import { createSolanaRpc } from "@solana/kit";
import { Connection } from "@solana/web3.js";

const PUBLIC_RPC = "https://api.mainnet-beta.solana.com";

function split(value: string | undefined): string[] {
  return (value ?? "").split(",").map((v) => v.trim()).filter(Boolean);
}

/** Helius first (when configured on the server), then any other configured URLs, then the public RPC. */
export function rpcEndpoints(): string[] {
  const configured = [...split(process.env.SOLANA_RPC_URLS), ...split(process.env.NEXT_PUBLIC_SOLANA_RPC_URLS)];
  const key = (process.env.HELIUS_API_KEY || "").trim();
  const hasHelius = configured.some((u) => u.includes("helius-rpc.com"));
  const helius = key && !hasHelius ? [`https://mainnet.helius-rpc.com/?api-key=${key}`] : [];
  const all = [...helius, ...configured];
  all.sort((a, b) => Number(b.includes("helius-rpc.com")) - Number(a.includes("helius-rpc.com")));
  return Array.from(new Set([...all, PUBLIC_RPC]));
}

export function heliusUrl(): string | undefined {
  return rpcEndpoints().find((u) => u.includes("helius-rpc.com"));
}

async function firstWorking<T, C>(make: (url: string) => C, operation: (client: C) => Promise<T>): Promise<T> {
  let lastError: unknown;
  for (const url of rpcEndpoints()) {
    try {
      return await operation(make(url));
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError ?? new Error("Solana lookup unavailable");
}

export type KitRpc = ReturnType<typeof createSolanaRpc>;

export function withKitRpc<T>(operation: (rpc: KitRpc) => Promise<T>): Promise<T> {
  return firstWorking((url) => createSolanaRpc(url), operation);
}

export function withConnection<T>(operation: (connection: Connection) => Promise<T>): Promise<T> {
  return firstWorking((url) => new Connection(url, "confirmed"), operation);
}
