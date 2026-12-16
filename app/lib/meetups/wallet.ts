"use client";
// Wallet use for meetups on the website. Same official libraries as Passport editing (Mobile Wallet Adapter via
// @solana-mobile/wallet-standard-mobile, and Wallet Standard wallets), but on DEVNET for this test round.
// We only ever ask the wallet to: sign a meetup transaction SKR.site built (checked by the meetup guard first),
// or sign the fixed door message. The signed transaction goes back to skr.site, which re-checks it and sends it.
import type { Wallet, WalletAccount } from "@wallet-standard/base";
import { StandardConnect } from "@wallet-standard/features";
import { SolanaSignMessage, SolanaSignTransaction } from "@solana/wallet-standard-features";
import { Buffer } from "buffer";
import bs58 from "bs58";
import { registerMobileWallet, walletLabel, isMobileWallet } from "../editWallet";
import { getWallets } from "@wallet-standard/app";

export const DEVNET = "solana:devnet";
type Features = Record<string, unknown>;
const feature = <T,>(w: Wallet, name: string) => ((w.features as Features)[name] as T | undefined) ?? null;

interface ConnectFeature {
  connect: (input?: { silent?: boolean }) => Promise<{ accounts: readonly WalletAccount[] }>;
}
interface SignFeature {
  signTransaction: (...inputs: { account: WalletAccount; chain?: string; transaction: Uint8Array }[]) => Promise<readonly { signedTransaction: Uint8Array }[]>;
}
interface SignMessageFeature {
  signMessage: (...inputs: { account: WalletAccount; message: Uint8Array }[]) => Promise<readonly { signature: Uint8Array }[]>;
}

export function prepareMeetupWallets() {
  registerMobileWallet([DEVNET]);
}

/** Wallets that can sign a transaction without sending it (we send it ourselves, to devnet). */
export function meetupWallets(list: readonly Wallet[] = getWallets().get()): Wallet[] {
  return list
    .filter((w) => w.chains.some((c) => c.startsWith("solana:")))
    .filter((w) => feature<ConnectFeature>(w, StandardConnect) && feature<SignFeature>(w, SolanaSignTransaction))
    .sort((a, b) => Number(isMobileWallet(b)) - Number(isMobileWallet(a)));
}

export interface MeetupWallet {
  name: string;
  address: string;
  signTransaction: (tx: Uint8Array) => Promise<string>;
  signMessage: ((text: string) => Promise<string>) | null;
}

export async function connectMeetupWallet(w: Wallet): Promise<MeetupWallet> {
  const connect = feature<ConnectFeature>(w, StandardConnect);
  const sign = feature<SignFeature>(w, SolanaSignTransaction);
  if (!connect || !sign) throw new Error(`${w.name} can't sign transactions.`);
  const { accounts } = await connect.connect();
  const account = accounts[0] ?? w.accounts[0];
  if (!account) throw new Error(`${walletLabel(w)} didn't share an account. Approve in your wallet and try again.`);
  const msg = feature<SignMessageFeature>(w, SolanaSignMessage);
  return {
    name: walletLabel(w),
    address: account.address,
    signTransaction: async (tx) => {
      const [out] = await sign.signTransaction({ account, chain: DEVNET, transaction: tx });
      if (!out?.signedTransaction) throw new Error("The wallet didn't return a signed transaction.");
      return Buffer.from(out.signedTransaction).toString("base64");
    },
    signMessage: msg
      ? async (text) => {
          const [out] = await msg.signMessage({ account, message: new TextEncoder().encode(text) });
          if (!out?.signature) throw new Error("The wallet didn't return a signature.");
          return bs58.encode(out.signature);
        }
      : null,
  };
}
