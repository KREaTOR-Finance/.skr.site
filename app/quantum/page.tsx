import type { Metadata } from "next";
import InfoPage from "@/app/components/InfoPage";

export const metadata: Metadata = {
  title: { absolute: "Quantum-ready Solana · SKR.site" },
  description: "What the quantum threat to Solana's signatures is, what exists today, what is planned, and what holders can do. Every claim links to its source.",
};

const S = {
  solanaPost: "https://solana.com/news/solana-is-going-post-quantum",
  solanaReadiness: "https://solana.com/news/quantum-readiness",
  anza: "https://www.anza.xyz/blog/securing-solana-against-a-powerful-quantum-adversary",
  helius: "https://www.helius.dev/blog/solana-post-quantum-cryptography",
  blueshift: "https://blueshift.gg/research/quantum-proofing-solana",
  repo: "https://github.com/blueshift-gg/solana-winternitz-vault",
  tqi: "https://thequantuminsider.com/2025/01/04/solana-takes-a-step-toward-pqc-era-with-quantum-resistant-vault/",
  p11: "https://report.projecteleven.com/section-2/post-quantum-cryptography",
  coindesk: "https://www.coindesk.com/tech/2026/04/04/solana-s-quantum-threat-readiness-reveals-harsh-tradeoff-security-vs-speed",
  fips203: "https://csrc.nist.gov/pubs/fips/203/final",
  fips204: "https://csrc.nist.gov/pubs/fips/204/final",
  fips205: "https://csrc.nist.gov/pubs/fips/205/final",
};

const ext = { target: "_blank", rel: "noopener noreferrer" } as const;

export default function Page() {
  return (
    <InfoPage>
      <h1>Quantum-ready Solana</h1>
      <p className="updated">Last checked: December 6, 2026</p>
      <p className="tldr"><b>In short:</b> a big enough quantum computer could one day forge the signatures that protect Solana accounts. Nobody has built one. Solana teams are preparing, one opt-in tool exists today, and bigger network changes are planned for 2027. Every claim below links to where it came from.</p>

      <h2>The threat, in plain words</h2>
      <p>Solana accounts are protected by Ed25519 signatures. They rely on elliptic-curve math. A large, error-corrected quantum computer running Shor&apos;s algorithm could work out a private key from a public key, and then sign as that account. <a href={S.helius} {...ext}>Helius</a> explains this and notes that its cousin, Grover&apos;s algorithm, is not a realistic concern for hashing.</p>
      <ul>
        <li>Today&apos;s quantum machines are far from that size. Helius says breaking Ed25519 would take hundreds of thousands to millions of stable qubits, and that no one knows when, or whether, that will exist. (<a href={S.helius} {...ext}>Helius</a>)</li>
        <li>In April 2026, Anza wrote that a Google Quantum paper cut the estimated resources a lot: fewer than 1,200 logical qubits, and fewer than 500,000 physical qubits on superconducting hardware. Anza still says such computers are likely several years away, and gives its own estimate of a 3–5% chance of one within five years. (<a href={S.anza} {...ext}>Anza, April 27, 2026</a>)</li>
        <li>Anza lists four places Solana uses elliptic curves: the account model, block propagation, consensus, and programs that check signatures. (<a href={S.anza} {...ext}>Anza</a>)</li>
      </ul>

      <h2>What the Solana Foundation says today</h2>
      <p>The Solana Foundation says assets on Solana are safe today against known attacks, that quantum computing is still years away, and that asset owners need to take no action today. Core developers are targeting March 31, 2027 to bring post-quantum asset security to mainnet. (<a href={S.solanaPost} {...ext}>Solana Foundation</a>, <a href={S.solanaReadiness} {...ext}>Quantum Readiness</a>)</p>

      <h2>What exists today: the Winternitz vault (opt-in)</h2>
      <p>The Solana Winternitz Vault, from Blueshift, was released in January 2025. It works as a normal Solana program, with no change to Solana itself. (<a href={S.blueshift} {...ext}>Blueshift</a>, <a href={S.repo} {...ext}>code</a>)</p>
      <ul>
        <li><b>How it works.</b> It uses Winternitz One-Time Signatures, which are built from hash functions instead of elliptic curves. Each vault is tied to a fresh key. When you spend, the vault is signed and closed, and the change goes into a new vault. (<a href={S.repo} {...ext}>repo</a>, <a href={S.tqi} {...ext}>The Quantum Insider</a>)</li>
        <li><b>Why one-time.</b> Each signature reveals part of the private key, so a key must not be reused. (<a href={S.repo} {...ext}>repo</a>)</li>
        <li><b>It is opt-in.</b> It is not a default feature, and standard Solana wallets don&apos;t include it. You choose to put funds in a vault. (<a href={S.tqi} {...ext}>The Quantum Insider</a>)</li>
        <li><b>Its limits.</b> Anza says vaults protect only what is inside them. They can&apos;t protect validators, consensus or other programs, and a vault can&apos;t pay fees on its own, so a normal fee-paying account would still be exposed. (<a href={S.anza} {...ext}>Anza</a>)</li>
        <li>Blueshift says the vault grew into Winterwallet, which it says works on devnet and mainnet today. This is Blueshift&apos;s own description. We haven&apos;t tested it. (<a href={S.blueshift} {...ext}>Blueshift</a>)</li>
      </ul>

      <h2>What is being built, with dates</h2>
      <p>From the Solana Foundation&apos;s list of 2026 work (<a href={S.solanaPost} {...ext}>source</a>):</p>
      <ul>
        <li>April 8, 2026: Anza created Ed25519-PoKoS, a zero-knowledge proof of owning an Ed25519 key, usable even after a curve break.</li>
        <li>May 2, 2026: Blueshift published a Falcon implementation for onchain programs.</li>
        <li>July 9, 2026: SIMD-0579, a Keccak-p1600 syscall, was written to cut the cost of post-quantum signatures onchain.</li>
        <li>July 30, 2026: Anza published Quantumglow, an upgrade to make consensus quantum secure.</li>
        <li>September 15, 2026: Solana&apos;s transaction v1 format went live, raising the size limit from 1,232 to 4,096 bytes.</li>
        <li>October 11, 2026: a prototype cluster ran post-quantum signatures at 18.5k TPS.</li>
        <li>October 13, 2026: Squads added post-quantum signatures in a test.</li>
      </ul>
      <p>Planned targets (not live, and not promises):</p>
      <ul>
        <li>Q1 2027: a recovery-key program, so holders can register post-quantum backup keys.</li>
        <li>March 31, 2027: asset holders can secure assets with post-quantum cryptography.</li>
        <li>End of 2027: Quantumglow post-quantum consensus on mainnet.</li>
      </ul>
      <p><span className="tag">Best guess</span> Dates like these can slip. Treat them as plans, and check the sources for updates.</p>
      <p>There is a cost. Project Eleven built a test network with post-quantum signatures. It reported the signatures are far larger, and CoinDesk reported the test network ran about 90% slower. (<a href={S.p11} {...ext}>Project Eleven</a>, <a href={S.coindesk} {...ext}>CoinDesk, April 4, 2026</a>) Solana&apos;s later prototype reached 18.5k TPS (see October 11 above), so the picture is still moving.</p>

      <h2>The standards behind it</h2>
      <p>NIST finalized three post-quantum standards in August 2024: <a href={S.fips203} {...ext}>FIPS 203</a> (ML-KEM, for key exchange), <a href={S.fips204} {...ext}>FIPS 204</a> (ML-DSA, signatures) and <a href={S.fips205} {...ext}>FIPS 205</a> (SLH-DSA, hash-based signatures). A fourth, FN-DSA (Falcon), is still in progress. (<a href={S.p11} {...ext}>Project Eleven</a>, <a href={S.anza} {...ext}>Anza</a>) The Solana Foundation lists Falcon-512, ML-DSA-44 and SLH-DSA as options for its recovery-key program.</p>

      <h2>What holders can do</h2>
      <ul>
        <li>The Solana Foundation says no action is needed today.</li>
        <li>If your wallet uses a seed phrase, keep it safe and backed up. The Foundation says you can still prove ownership after a curve break. For keys imported without a seed, it says a separate path will be detailed. (<a href={S.solanaPost} {...ext}>source</a>)</li>
        <li>If you want extra protection for large, long-term funds now, a Winternitz vault is the opt-in option. Blueshift suggests this for people whose risk horizon includes quantum. (<a href={S.blueshift} {...ext}>Blueshift</a>)</li>
        <li>Follow the Solana Foundation and Anza for updates. Be careful with anyone who rushes you to move funds.</li>
      </ul>
      <p>SKR.site is read-only. It can&apos;t move funds, so it can&apos;t do any of this for you, and nothing here is financial advice.</p>

      <h2>Sources</h2>
      <ul className="src-list">
        <li>Solana Foundation: <a href={S.solanaPost} {...ext}>Solana is going post-quantum</a> · <a href={S.solanaReadiness} {...ext}>Quantum readiness</a></li>
        <li>Anza: <a href={S.anza} {...ext}>Securing Solana against a powerful quantum adversary</a> (April 27, 2026)</li>
        <li>Helius: <a href={S.helius} {...ext}>What would Solana need to change to become quantum ready?</a></li>
        <li>Blueshift: <a href={S.blueshift} {...ext}>Quantum-proofing Solana</a> (April 27, 2026) · <a href={S.repo} {...ext}>Winternitz vault code</a></li>
        <li>Project Eleven: <a href={S.p11} {...ext}>Post-quantum cryptography report</a></li>
        <li>News: <a href={S.coindesk} {...ext}>CoinDesk</a> (April 4, 2026) · <a href={S.tqi} {...ext}>The Quantum Insider</a> (January 4, 2025)</li>
        <li>NIST: <a href={S.fips203} {...ext}>FIPS 203</a> · <a href={S.fips204} {...ext}>FIPS 204</a> · <a href={S.fips205} {...ext}>FIPS 205</a></li>
      </ul>
    </InfoPage>
  );
}
