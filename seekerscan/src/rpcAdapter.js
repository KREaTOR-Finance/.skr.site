// Turns a standard Solana RPC getTransaction (encoding: "jsonParsed") result into the same shape as a
// Helius enhanced transaction, so the explainer has one input format. Used when no Helius key is set,
// and to build the test set from real public mainnet transactions.
// Fields Helius does not have are prefixed with "_" (program log instruction names, RPC-parsed instructions).

function keyOf(k) {
  return typeof k === "string" ? k : k?.pubkey;
}

function convertIx(ix) {
  const out = { programId: ix.programId, accounts: ix.accounts || [], data: ix.data || "" };
  if (ix.parsed && typeof ix.parsed === "object") out._parsed = { program: ix.program, type: ix.parsed.type, info: ix.parsed.info || {} };
  // The RPC returns a memo instruction's text as a plain string in "parsed". Keep it so SeekerScan can show it.
  else if (typeof ix.parsed === "string" && ix.program === "spl-memo") out._memo = ix.parsed;
  return out;
}

// Attribute "Program log: Instruction: X" lines to the program that was executing when it logged them.
export function instructionNamesFromLogs(logs = []) {
  const stack = [];
  const found = [];
  for (const line of logs) {
    let m = line.match(/^Program (\w+) invoke \[(\d+)\]$/);
    if (m) {
      stack.push(m[1]);
      continue;
    }
    m = line.match(/^Program (\w+) (success|failed)/);
    if (m) {
      if (stack[stack.length - 1] === m[1]) stack.pop();
      continue;
    }
    m = line.match(/^Program log: Instruction: (\w+)$/);
    if (m && stack.length) found.push({ programId: stack[stack.length - 1], name: m[1], depth: stack.length });
  }
  return found;
}

export function rpcToEnhanced(rpcTx, signatureHint) {
  const tx = rpcTx.transaction;
  const meta = rpcTx.meta || {};
  const keys = tx.message.accountKeys.map(keyOf);
  const signature = tx.signatures?.[0] || signatureHint;
  const feePayer = keys[0];

  // token account -> { mint, owner, decimals }
  const tokenAccounts = new Map();
  for (const b of [...(meta.preTokenBalances || []), ...(meta.postTokenBalances || [])]) {
    tokenAccounts.set(keys[b.accountIndex], { mint: b.mint, owner: b.owner, decimals: b.uiTokenAmount?.decimals ?? 0 });
  }

  const innerByIndex = new Map();
  for (const group of meta.innerInstructions || []) innerByIndex.set(group.index, group.instructions || []);
  const allIx = [];
  const instructions = tx.message.instructions.map((ix, i) => {
    const top = convertIx(ix);
    top.innerInstructions = (innerByIndex.get(i) || []).map(convertIx);
    allIx.push(top, ...top.innerInstructions);
    return top;
  });

  // Learn owners of token accounts created inside this transaction.
  for (const ix of allIx) {
    const p = ix._parsed;
    if (p && /^initializeAccount/.test(p.type) && p.info.account) {
      if (!tokenAccounts.has(p.info.account)) tokenAccounts.set(p.info.account, { mint: p.info.mint, owner: p.info.owner, decimals: null });
    }
  }

  const nativeTransfers = [];
  const tokenTransfers = [];
  for (const ix of allIx) {
    const p = ix._parsed;
    if (!p) continue;
    if (p.program === "system") {
      if ((p.type === "transfer" || p.type === "transferWithSeed") && p.info.lamports) {
        nativeTransfers.push({ fromUserAccount: p.info.source, toUserAccount: p.info.destination, amount: Number(p.info.lamports) });
      } else if ((p.type === "createAccount" || p.type === "createAccountWithSeed") && p.info.lamports) {
        nativeTransfers.push({ fromUserAccount: p.info.source, toUserAccount: p.info.newAccount, amount: Number(p.info.lamports), _create: true, _owner: p.info.owner, _survives: (meta.postBalances?.[keys.indexOf(p.info.newAccount)] ?? 1) > 0 });
      }
    } else if (p.program === "spl-token" || p.program === "spl-token-2022") {
      const info = p.info;
      if (p.type === "transfer" || p.type === "transferChecked") {
        const src = tokenAccounts.get(info.source) || {};
        const dst = tokenAccounts.get(info.destination) || {};
        const mint = info.mint || src.mint || dst.mint;
        const decimals = info.tokenAmount?.decimals ?? src.decimals ?? dst.decimals ?? 0;
        const raw = info.tokenAmount?.amount ?? info.amount;
        tokenTransfers.push({
          fromTokenAccount: info.source,
          toTokenAccount: info.destination,
          fromUserAccount: src.owner || info.authority || info.multisigAuthority || "",
          toUserAccount: dst.owner || "",
          tokenAmount: Number(raw) / 10 ** decimals,
          _raw: String(raw),
          _decimals: decimals,
          mint,
          tokenStandard: decimals === 0 ? "NonFungible?" : "Fungible",
        });
      } else if (p.type === "mintTo" || p.type === "mintToChecked") {
        const dst = tokenAccounts.get(info.account) || {};
        const decimals = info.tokenAmount?.decimals ?? dst.decimals ?? 0;
        const raw = info.tokenAmount?.amount ?? info.amount;
        tokenTransfers.push({ fromTokenAccount: "", toTokenAccount: info.account, fromUserAccount: "", toUserAccount: dst.owner || "", tokenAmount: Number(raw) / 10 ** decimals, _raw: String(raw), _decimals: decimals, mint: info.mint });
      }
    }
  }

  const accountData = keys.map((account, i) => ({
    account,
    nativeBalanceChange: (meta.postBalances?.[i] ?? 0) - (meta.preBalances?.[i] ?? 0),
    tokenBalanceChanges: [],
  }));
  const pre = new Map((meta.preTokenBalances || []).map((b) => [b.accountIndex, b]));
  const post = new Map((meta.postTokenBalances || []).map((b) => [b.accountIndex, b]));
  for (const idx of new Set([...pre.keys(), ...post.keys()])) {
    const a = pre.get(idx);
    const b = post.get(idx);
    const ref = b || a;
    const delta = BigInt(b?.uiTokenAmount?.amount ?? "0") - BigInt(a?.uiTokenAmount?.amount ?? "0");
    if (delta === 0n) continue;
    accountData[idx].tokenBalanceChanges.push({
      userAccount: ref.owner,
      tokenAccount: keys[idx],
      mint: ref.mint,
      rawTokenAmount: { tokenAmount: delta.toString(), decimals: ref.uiTokenAmount?.decimals ?? 0 },
    });
  }

  return {
    signature,
    slot: rpcTx.slot,
    timestamp: rpcTx.blockTime,
    fee: meta.fee ?? 0,
    feePayer,
    type: "UNKNOWN",
    source: "UNKNOWN",
    description: "",
    transactionError: meta.err ?? null,
    nativeTransfers,
    tokenTransfers,
    accountData,
    instructions,
    events: {},
    _signers: tx.message.accountKeys.filter((k) => typeof k === "object" && k.signer).map(keyOf),
    _logInstructions: instructionNamesFromLogs(meta.logMessages || []),
    _origin: "rpc",
  };
}

// Helius mode: the raw on-chain transaction (full-precision amounts, program logs, signers) is the base,
// and Helius's own labels (type, source, description, events) are laid on top as hints.
export function mergeHelius(converted, helius) {
  if (!helius) return converted;
  return { ...converted, type: helius.type || converted.type, source: helius.source || converted.source, description: helius.description || "", events: helius.events || {}, _origin: "helius+rpc" };
}
