// Meetup signing over Mobile Wallet Adapter, the same official Solana Mobile flow the Passport editor uses.
// Round 1 is a devnet test, so these calls ask the wallet for the devnet chain. The app only asks
// the wallet to SIGN (signTransactions, never signAndSend); skr.site re-checks and relays it.
// Every transaction passes the meetup guard here first: only the Solana Attestation Service and
// compute budget, your wallet pays, SKR.site's issuer only approves.
import { Buffer } from 'buffer'
import bs58 from 'bs58'
import { PublicKey, VersionedTransaction } from '@solana/web3.js'
import { transact, type Web3MobileWallet } from '@solana-mobile/mobile-wallet-adapter-protocol-web3js'
import { APP_IDENTITY, forgetWallet } from '@/lib/wallet'
import { store } from '@/lib/store'
import { guardMeetupTx } from './guard'
import type { RecordKind } from './schema'
import { meetupsApi, type MeetupConfig, type Prepared, type Sent } from './api'

const CHAIN = 'solana:devnet'
let authToken: string | undefined

async function authorize(wallet: Web3MobileWallet): Promise<string> {
  const res = await wallet.authorize({ chain: CHAIN, identity: APP_IDENTITY, auth_token: authToken })
  authToken = res.auth_token
  const first = res.accounts[0]
  if (!first) throw new Error('Your wallet did not share an account.')
  return new PublicKey(Buffer.from(first.address, 'base64')).toBase58()
}

/** Connects for meetups and remembers the public address (shared with the Passport tab). */
export async function connectMeetupWallet(): Promise<string> {
  const address = await transact((w) => authorize(w))
  await store.setWallet(address)
  return address
}

export async function signMeetupTx(kind: RecordKind, prepared: Prepared, wallet: string, cfg: MeetupConfig): Promise<Sent> {
  if (!cfg.enabled || !cfg.issuer || !cfg.credential || !cfg.schemas) throw new Error("Meetups aren't switched on.")
  const tx = VersionedTransaction.deserialize(Buffer.from(prepared.transaction, 'base64'))
  const report = guardMeetupTx(tx, { kind, payer: wallet, issuer: cfg.issuer, credential: cfg.credential, schema: cfg.schemas[kind] })
  if (report.attestation !== prepared.attestation) throw new Error('The record address changed. Nothing was signed.')
  const signed = await transact(async (w) => {
    const address = await authorize(w)
    if (address !== wallet) throw new Error("A different wallet answered. Nothing was signed.")
    const out = await w.signTransactions({ transactions: [tx] })
    const s = out[0]
    if (!s) throw new Error('The wallet did not return a signature.')
    return Buffer.from(s.serialize()).toString('base64')
  })
  // Check what came back is still the same transaction before it leaves the phone.
  const back = VersionedTransaction.deserialize(Buffer.from(signed, 'base64'))
  guardMeetupTx(back, { kind, payer: wallet, issuer: cfg.issuer, credential: cfg.credential, schema: cfg.schemas[kind] })
  return meetupsApi.send(kind, wallet, signed)
}

/** Signs the plain-text door message (proves you're the host). It can't move funds. Returns base58. */
export async function signDoorMessage(text: string, wallet: string): Promise<string> {
  const payload = new Uint8Array(Buffer.from(text, 'utf8'))
  const sig = await transact(async (w) => {
    const address = await authorize(w)
    if (address !== wallet) throw new Error("A different wallet answered. Nothing was signed.")
    const out = await w.signMessages({ addresses: [address], payloads: [payload] })
    return out[0]
  })
  if (!sig) throw new Error('The wallet did not return a signature.')
  // Wallets return either the 64-byte signature or the message with the signature appended.
  const bytes = sig.length === 64 ? sig : sig.slice(sig.length - 64)
  return bs58.encode(Buffer.from(bytes))
}

/** Disconnects on this phone: forgets the saved public address and both in-memory wallet sessions.
 *  Nothing on-chain changes, and door codes saved by a host stay so the door can reopen without signing again. */
export async function disconnectMeetupWallet(): Promise<void> {
  authToken = undefined
  forgetWallet()
  await store.setWallet(null)
}
