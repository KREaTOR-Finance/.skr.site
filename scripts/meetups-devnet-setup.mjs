// One-time DEVNET setup for Host a meetup: creates SKR.site's SAS credential and its three schemas with the
// official @solana/attestation client. Run: AUTHORITY_KEYPAIR=<path> ISSUER_PUBKEY=<pubkey> node scripts/meetups-devnet-setup.mjs
// The authority pays devnet rent (free devnet SOL). Prints public addresses only; never prints keys.
import fs from "node:fs";
import { createNoopSigner, address } from "@solana/kit";
import { getCreateCredentialInstruction, getCreateSchemaInstruction, findCredentialPda, findSchemaPda } from "@solana/attestation";
import { Connection, Keypair, PublicKey, Transaction, TransactionInstruction, sendAndConfirmTransaction } from "@solana/web3.js";

const RPC = process.env.MEETUPS_RPC_URL || "https://api.devnet.solana.com";
if (!/devnet/.test(RPC)) throw new Error("Devnet only.");
const authority = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(process.env.AUTHORITY_KEYPAIR, "utf8"))));
const issuer = new PublicKey(process.env.ISSUER_PUBKEY);
const conn = new Connection(RPC, "confirmed");

const CREDENTIAL_NAME = "skr-site-meetups";
const SCHEMAS = {
  event: { name: "skr-meetup-event", description: "A community meetup hosted on SKR.site. Subject: host wallet.", layout: [13, 12, 12, 12, 8, 8, 1, 0, 12, 12, 12, 12, 13], fields: ["host", "label", "slug", "title", "starts", "ends", "cap", "mode", "place", "about", "links", "flyer", "fingerprint"] },
  registration: { name: "skr-meetup-registration", description: "A guest registered for an SKR.site meetup. Subject: guest wallet.", layout: [13, 13, 1, 8], fields: ["guest", "event", "entrant", "at"] },
  checkin: { name: "skr-meetup-checkin", description: "A guest checked in at an SKR.site meetup. Subject: guest wallet.", layout: [13, 13, 8, 0], fields: ["guest", "event", "at", "method"] },
};

function toWeb3(ix) {
  return new TransactionInstruction({
    programId: new PublicKey(ix.programAddress),
    keys: ix.accounts.map((a) => ({ pubkey: new PublicKey(a.address), isSigner: a.role >= 2, isWritable: a.role === 1 || a.role === 3 })),
    data: Buffer.from(ix.data),
  });
}
async function send(ix) {
  return sendAndConfirmTransaction(conn, new Transaction().add(toWeb3(ix)), [authority], { commitment: "confirmed" });
}

const auth = createNoopSigner(address(authority.publicKey.toBase58()));
const [credential] = await findCredentialPda({ authority: auth.address, name: CREDENTIAL_NAME });
console.log("authority", authority.publicKey.toBase58(), "issuer", issuer.toBase58());
console.log("credential", credential);
if (!(await conn.getAccountInfo(new PublicKey(credential)))) {
  const sig = await send(getCreateCredentialInstruction({ payer: auth, credential, authority: auth, name: CREDENTIAL_NAME, signers: [address(issuer.toBase58())] }));
  console.log("created credential", sig);
}
for (const [kind, s] of Object.entries(SCHEMAS)) {
  const [schema] = await findSchemaPda({ credential, name: s.name, version: 1 });
  console.log(kind, "schema", schema);
  if (await conn.getAccountInfo(new PublicKey(schema))) continue;
  const sig = await send(getCreateSchemaInstruction({ payer: auth, authority: auth, credential, schema, name: s.name, description: s.description, layout: Uint8Array.from(s.layout), fieldNames: s.fields }));
  console.log("created", kind, sig);
}
