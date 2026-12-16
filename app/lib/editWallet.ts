// Wallet connection for editing your own Passport on skr.site. Official libraries only:
//  - @solana-mobile/wallet-standard-mobile registers Mobile Wallet Adapter (Seed Vault on Seeker, Android Chrome)
//  - @wallet-standard/app + @solana/wallet-standard-features find desktop Solana wallets that implement the
//    Solana Wallet Standard (the same standard @solana/wallet-adapter uses).
// The wallet signs. SKR.site never sees keys, and only connects when you open the editor.
import {
  SolanaMobileWalletAdapterRemoteWalletName,
  SolanaMobileWalletAdapterWalletName,
  createDefaultAuthorizationCache,
  createDefaultChainSelector,
  createDefaultWalletNotFoundHandler,
  registerMwa,
} from "@solana-mobile/wallet-standard-mobile";
import { SolanaSignAndSendTransaction, SolanaSignTransaction } from "@solana/wallet-standard-features";
import { getWallets } from "@wallet-standard/app";
import type { Wallet, WalletAccount } from "@wallet-standard/base";
import { StandardConnect, StandardDisconnect } from "@wallet-standard/features";
import bs58 from "bs58";
import { Buffer } from "buffer";

export const MAINNET = "solana:mainnet";

type Features = Record<string, unknown>;
const feature = <T,>(w: Wallet, name: string) => ((w.features as Features)[name] as T | undefined) ?? null;

interface ConnectFeature {
  connect: (input?: { silent?: boolean }) => Promise<{ accounts: readonly WalletAccount[] }>;
}
interface DisconnectFeature {
  disconnect: () => Promise<void>;
}
type SignOptions = { commitment?: "confirmed"; minContextSlot?: number };
interface SignFeature {
  signTransaction: (...inputs: { account: WalletAccount; chain?: string; transaction: Uint8Array; options?: SignOptions }[]) => Promise<readonly { signedTransaction: Uint8Array }[]>;
}
interface SignAndSendFeature {
  signAndSendTransaction: (...inputs: { account: WalletAccount; chain: string; transaction: Uint8Array; options?: SignOptions }[]) => Promise<readonly { signature: Uint8Array }[]>;
}

let registered = false;
/** Register Mobile Wallet Adapter once. On Android Chrome this adds Seed Vault (and other MWA wallets).
 *  Meetup pages (devnet test round) pass extraChains=["solana:devnet"]; Passport editing stays mainnet-only. */
export function registerMobileWallet(extraChains: readonly `solana:${string}`[] = []) {
  if (registered || typeof window === "undefined") return;
  registered = true;
  registerMwa({
    appIdentity: { name: "SKR.site", uri: window.location.origin, icon: "/brand/raven-s.jpg" },
    authorizationCache: createDefaultAuthorizationCache(),
    chains: [MAINNET, ...extraChains],
    chainSelector: createDefaultChainSelector(),
    onWalletNotFound: createDefaultWalletNotFoundHandler(),
  });
}

export function isMobileWallet(w: Pick<Wallet, "name">): boolean {
  return w.name === SolanaMobileWalletAdapterWalletName || w.name === SolanaMobileWalletAdapterRemoteWalletName || /mobile wallet adapter/i.test(w.name);
}

/** Solana wallets that can connect and sign on mainnet. MWA (Seed Vault) is listed first. */
export function editWallets(list: readonly Wallet[] = getWallets().get()): Wallet[] {
  return list
    .filter((w) => w.chains.some((c) => c === MAINNET || c.startsWith("solana:")))
    .filter((w) => feature<ConnectFeature>(w, StandardConnect) && (feature<SignFeature>(w, SolanaSignTransaction) || feature<SignAndSendFeature>(w, SolanaSignAndSendTransaction)))
    .sort((a, b) => Number(isMobileWallet(b)) - Number(isMobileWallet(a)));
}

export function walletLabel(w: Pick<Wallet, "name">): string {
  return isMobileWallet(w) ? "Seed Vault (Mobile Wallet Adapter)" : w.name;
}

export function onWalletsChange(cb: () => void): () => void {
  const api = getWallets();
  const a = api.on("register", cb);
  const b = api.on("unregister", cb);
  return () => {
    a();
    b();
  };
}

export interface EditWallet {
  name: string;
  address: string;
  /** Signs the exact bytes and returns a signature. Prefers the wallet's own sign-and-send. */
  signAndSend: (tx: Uint8Array, relay: (signedBase64: string) => Promise<string>, minContextSlot?: number) => Promise<string>;
  disconnect: () => Promise<void>;
}

export async function connectEditWallet(w: Wallet): Promise<EditWallet> {
  const connect = feature<ConnectFeature>(w, StandardConnect);
  if (!connect) throw new Error(`${w.name} can't connect.`);
  const { accounts } = await connect.connect();
  const account = accounts[0] ?? w.accounts[0];
  if (!account) throw new Error(`${walletLabel(w)} didn't share an account. Approve in your wallet and try again.`);
  const chain = account.chains.find((c) => c === MAINNET) ?? MAINNET;
  const sas = feature<SignAndSendFeature>(w, SolanaSignAndSendTransaction);
  const sign = feature<SignFeature>(w, SolanaSignTransaction);
  return {
    name: walletLabel(w),
    address: account.address,
    signAndSend: async (tx, relay, minContextSlot) => {
      const slot = Number.isSafeInteger(minContextSlot) && (minContextSlot as number) > 0 ? { minContextSlot } : {};
      if (sas) {
        const [out] = await sas.signAndSendTransaction({ account, chain, transaction: tx, options: { commitment: "confirmed", ...slot } });
        if (!out?.signature) throw new Error("The wallet didn't return a signature.");
        return bs58.encode(out.signature);
      }
      if (!sign) throw new Error(`${w.name} can't sign transactions.`);
      const [out] = await sign.signTransaction({ account, chain, transaction: tx, ...(slot.minContextSlot ? { options: slot } : {}) });
      if (!out?.signedTransaction) throw new Error("The wallet didn't return a signed transaction.");
      return relay(Buffer.from(out.signedTransaction).toString("base64"));
    },
    disconnect: async () => {
      await feature<DisconnectFeature>(w, StandardDisconnect)?.disconnect().catch(() => {});
    },
  };
}
