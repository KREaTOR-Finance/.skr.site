// Mobile Wallet Adapter, straight from Solana Mobile's official protocol package
// (@solana-mobile/mobile-wallet-adapter-protocol-web3js). On Seeker this opens Seed Vault.
// The app never sees keys. It asks for two things only: your public address, and (after you
// approve the summary) a signature on one Passport record transaction that passed the allowlist.
import { Buffer } from 'buffer'
import { PublicKey, VersionedTransaction } from '@solana/web3.js'
import { transact, type Web3MobileWallet } from '@solana-mobile/mobile-wallet-adapter-protocol-web3js'
import { guardPassportEdit } from './passportEdit/guard'

export const APP_IDENTITY = { name: 'SKR.site', uri: 'https://www.skr.site', icon: 'icon.jpg' }
const CHAIN = 'solana:mainnet'

let authToken: string | undefined

function toAddress(base64: string): string {
  return new PublicKey(Buffer.from(base64, 'base64')).toBase58()
}

async function authorize(wallet: Web3MobileWallet) {
  const res = await wallet.authorize({ chain: CHAIN, identity: APP_IDENTITY, auth_token: authToken })
  authToken = res.auth_token
  const first = res.accounts[0]
  if (!first) throw new Error('Your wallet did not share an account.')
  return toAddress(first.address)
}

export function walletMessage(e: unknown): string {
  const m = String((e as { message?: string })?.message ?? e ?? '')
  if (/ERROR_WALLET_NOT_FOUND|not found|no installed wallet/i.test(m)) return 'No Mobile Wallet Adapter wallet was found. On Seeker, Seed Vault is built in; on other phones install a Solana wallet.'
  if (/declined|reject|cancel|ERROR_AUTHORIZATION_FAILED|NotSubmitted|-3/i.test(m)) return 'You declined in your wallet. Nothing was signed.'
  if (/timeout|timed out/i.test(m)) return 'The wallet took too long to answer. Nothing was signed. Try again.'
  if (m && m.length < 160 && !/undefined|null|TypeError/.test(m)) return m
  return "The wallet couldn't finish. Nothing was signed."
}

/** Opens the wallet and returns the connected public address. Nothing is signed. */
export async function connectWallet(): Promise<string> {
  return transact((wallet) => authorize(wallet))
}

export function forgetWallet() {
  authToken = undefined
}

/**
 * Re-checks the transaction against the allowlist one last time, makes sure the wallet that answers
 * is the name's owner, then asks the wallet to sign and send it. Returns the signature.
 */
export async function signAndSendEdit(txBase64: string, owner: string, label: string, minContextSlot?: number): Promise<string> {
  const tx = VersionedTransaction.deserialize(Buffer.from(txBase64, 'base64'))
  guardPassportEdit(tx, owner, label)
  return transact(async (wallet) => {
    const address = await authorize(wallet)
    if (address !== owner) throw new Error("The wallet that answered isn't the owner of this name. Nothing was signed.")
    const slot = Number.isSafeInteger(minContextSlot) && (minContextSlot as number) > 0 ? { minContextSlot } : {}
    const sigs = await wallet.signAndSendTransactions({ transactions: [tx], ...slot })
    const sig = sigs[0]
    if (!sig) throw new Error('The wallet did not return a signature.')
    return sig
  })
}
