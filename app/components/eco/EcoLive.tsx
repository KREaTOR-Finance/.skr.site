"use client";

// Seeker Ecosystem live sections: Staked, Activity, Leaderboard and Guardian Votes.
// Data comes from /api/ecosystem, a 15-minute snapshot our server reads from Solana. Read-only.
import { useCallback, useEffect, useMemo, useState } from "react";
import { ago, clock, countdown, secs, short, skr, skrShort, skrSite, solscanAcct, solscanTx } from "./format";

type Kind = "stake" | "unstake" | "withdraw" | "cancel";
interface FlowItem { kind: Kind; wallet: string; name: string | null; amount: number; accuracy: "exact" | "estimated"; at: number; sig: string | null; position: string; unlockAt?: number }
interface QueueItem { position: string; wallet: string; amount: number; startedAt: number; unlockAt: number; name: string | null; sig: string | null }
interface Vote { guardian: string; who: string; confidence?: "official" | "guess" | "unknown"; approve: boolean; at: number; seconds: number | null; sig: string }
interface Release { release: string; app: string; name: string | null; versionCode: number; requestedAt: number | null; requestSig: string | null; lastAt: number; votes: Vote[]; approvals: number; rejections: number }
interface Guardian { key: string; name: string | null; confidence?: "official" | "guess" | "unknown"; how: string; sources?: { label: string; url: string }[]; votes24h: number; approvals24h: number; rejections24h: number; medianSeconds24h: number | null; lastVoteAt: number | null }
export interface EcoData {
  at: number;
  stale: boolean;
  sources: { stakingProgram: string; stakeConfig: string; stakeVault: string; guardiansProgram: string; guardiansConfig?: string; docs?: string; guardiansPost?: string };
  vault: {
    totalStaked: number; vaultBalance: number; supply: number | null; sharePrice: number; cooldownSeconds: number;
    pending: number; cooling: number; withdrawable: number;
    horizon: { ready: number; next6h: number; next12h: number; next24h: number; next48h: number };
    exits24h: { count: number; amount: number }; positions: number; stakers: number; pools: number; queue: QueueItem[];
  };
  flow: { items: FlowItem[]; biggest: FlowItem | null; minSkr: number; since: number; trend: { staked: number; withdrawn: number; exitsStarted: number; exitsCount: number } };
  top: { people: number; treasury: { count: number; amount: number; minSkr: number }; rows: { rank: number; wallet: string; stake: number; position: string; name: string | null }[] };
  guardians: { releases: Release[]; guardians: Guardian[]; since: number; today: { votes: number; releases: number; apps: number } };
}

const KIND_LABEL: Record<Kind, string> = { stake: "Staked", unstake: "Exit started", withdraw: "Withdrew", cancel: "Exit cancelled" };

function Acc({ v }: { v: "exact" | "estimated" | "unavailable" }) {
  return <span className={`acc acc-${v}`}>{v}</span>;
}

function Who({ wallet, name }: { wallet: string; name: string | null }) {
  return name ? (
    <a className="who" href={skrSite(name)}>{name}</a>
  ) : (
    <a className="who mono" href={solscanAcct(wallet)} target="_blank" rel="noopener noreferrer" title={wallet}>{short(wallet)}</a>
  );
}

function Receipt({ sig, account }: { sig: string | null; account: string }) {
  return sig ? (
    <a className="rcpt" href={solscanTx(sig)} target="_blank" rel="noopener noreferrer">View on Solscan</a>
  ) : (
    <a className="rcpt" href={solscanAcct(account)} target="_blank" rel="noopener noreferrer" title="Receipt not fetched yet; this opens the stake account">Account on Solscan</a>
  );
}

function Skeleton() {
  return (
    <div className="sk-wrap" role="status"><span className="sr">Loading</span><span className="sk sk-big" /><span className="sk sk-line w80" /><span className="sk sk-line w60" /></div>
  );
}

// A calm vault: a chrome ring with a teal level for the share of SKR supply that is staked.
function StakedArt({ pct }: { pct: number | null }) {
  const level = pct === null ? 0.5 : Math.min(1, Math.max(0, pct / 100));
  const y = 100 - level * 84 - 8;
  return (
    <svg className="vault-art" viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <linearGradient id="va-chrome" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#e8e8e8" /><stop offset=".5" stopColor="#7d817f" /><stop offset="1" stopColor="#bebebe" /></linearGradient>
        <linearGradient id="va-teal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#00c9a7" stopOpacity=".95" /><stop offset="1" stopColor="#00c9a7" stopOpacity=".35" /></linearGradient>
        <clipPath id="va-clip"><circle cx="50" cy="50" r="40" /></clipPath>
      </defs>
      <circle cx="50" cy="50" r="40" fill="#0f1312" />
      <g clipPath="url(#va-clip)">
        <g className="va-wave">
          <path d={`M-60 ${y} q15 -4 30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 V110 H-60 Z`} fill="url(#va-teal)" />
        </g>
        <g className="va-wave va-wave2">
          <path d={`M-60 ${y + 3} q15 3 30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 V110 H-60 Z`} fill="#00c9a7" opacity=".25" />
        </g>
      </g>
      <circle cx="50" cy="50" r="44" fill="none" stroke="url(#va-chrome)" strokeWidth="3" />
      <circle className="va-orbit" cx="50" cy="50" r="48" fill="none" stroke="#00c9a7" strokeOpacity=".5" strokeWidth=".8" strokeDasharray="2 10" />
    </svg>
  );
}

function SourceLine({ children }: { children: React.ReactNode }) {
  return <p className="src-line">{children}</p>;
}

function Staked({ d }: { d: EcoData }) {
  const v = d.vault;
  const pct = v.supply ? (v.vaultBalance / v.supply) * 100 : null;
  const bands = [
    { k: "Ready to withdraw", n: v.horizon.ready },
    { k: "Unlocks in 6h", n: v.horizon.next6h },
    { k: "6–12h", n: v.horizon.next12h },
    { k: "12–24h", n: v.horizon.next24h },
    { k: "24–48h", n: v.horizon.next48h },
  ];
  const maxBand = Math.max(1, ...bands.map((b) => b.n));
  const t = d.flow.trend;
  return (
    <section className="panel eco-sec" aria-labelledby="eco-staked">
      <div className="sec-head"><h2 id="eco-staked">Staked</h2><span className="as-of mono">as of {clock(d.at)}{d.stale ? " · refreshing" : ""}</span></div>
      <div className="vault-top">
        <StakedArt pct={pct} />
        <div className="vault-total">
          <small>Total staked</small>
          <b className="mono">{skrShort(v.totalStaked)} <span>SKR</span></b>
          <span className="sub mono">{skr(v.totalStaked)} SKR <Acc v="exact" /></span>
          {pct !== null && <span className="sub">{pct.toFixed(1)}% of SKR supply is staked <Acc v="exact" /></span>}
        </div>
      </div>
      <div className="stat-grid">
        <div><small>Stakers</small><b className="mono">{skr(v.stakers)}</b><Acc v="exact" /></div>
        <div><small>Share price</small><b className="mono">{v.sharePrice.toFixed(4)}</b><Acc v="exact" /></div>
        <div><small>Exits started, 24h</small><b className="mono">{skrShort(t.exitsStarted)}</b><span className="mini">{t.exitsCount} exits</span> <Acc v="exact" /></div>
        <div><small>Staked since {clock(d.flow.since)}</small><b className="mono">+{skrShort(t.staked)}</b><span className="mini">moves of {skrShort(d.flow.minSkr)}+</span> <Acc v="estimated" /></div>
        <div><small>Withdrawn since {clock(d.flow.since)}</small><b className="mono">−{skrShort(t.withdrawn)}</b><span className="mini">moves of {skrShort(d.flow.minSkr)}+</span> <Acc v="estimated" /></div>
        <div><small>Waiting to leave</small><b className="mono">{skrShort(v.pending)}</b><Acc v="exact" /></div>
      </div>

      <h3 className="sub-h">48-hour exit queue</h3>
      <p className="note">After an unstake, SKR waits {Math.round(v.cooldownSeconds / 3600)} hours before it can be withdrawn. Read straight from every stake account, so this is complete.</p>
      <ul className="bands">
        {bands.map((b) => (
          <li key={b.k}>
            <span className="b-k">{b.k}</span>
            <span className="b-bar"><i style={{ width: `${Math.max(2, (b.n / maxBand) * 100)}%` }} /></span>
            <span className="b-n mono">{skrShort(b.n)}</span>
          </li>
        ))}
      </ul>
      {v.queue.length > 0 && (
        <ol className="queue">
          {v.queue.slice(0, 6).map((q) => (
            <li key={q.position + q.startedAt}>
              <div className="q-main"><Who wallet={q.wallet} name={q.name} /><b className="mono">{skr(q.amount)} SKR</b></div>
              <div className="q-sub"><span>{countdown(q.unlockAt)}</span><Receipt sig={q.sig} account={q.position} /></div>
            </li>
          ))}
        </ol>
      )}
      <SourceLine>
        Source: the SKR staking program addresses published in <a href={d.sources.docs || "https://docs.solanamobile.com/solana-mobile-stack/skr"} target="_blank" rel="noopener noreferrer">Solana Mobile&apos;s SKR docs</a> (<a href={solscanAcct(d.sources.stakingProgram)} target="_blank" rel="noopener noreferrer">program</a>, <a href={solscanAcct(d.sources.stakeConfig)} target="_blank" rel="noopener noreferrer">config</a>, <a href={solscanAcct(d.sources.stakeVault)} target="_blank" rel="noopener noreferrer">stake vault</a>). Totals and the queue are exact reads of {skr(v.positions)} stake accounts. The 48-hour wait is both in those docs and in the on-chain config. Stakes and withdrawals in the figures above are estimated from changes between our 15-minute scans.
      </SourceLine>
    </section>
  );
}

const SIZES = [
  { k: "10K+", n: 10_000 },
  { k: "100K+", n: 100_000 },
  { k: "1M+", n: 1_000_000 },
];

function FlowRowView({ i, pinned }: { i: FlowItem; pinned?: boolean }) {
  return (
    <li className={`fl fl-${i.kind}${pinned ? " pinned" : ""}`}>
      <div className="fl-main">
        <span className="fl-kind">{pinned ? "Biggest move today · " : ""}{KIND_LABEL[i.kind]}</span>
        <b className="mono">{i.kind === "stake" ? "+" : i.kind === "withdraw" ? "−" : ""}{skr(i.amount)} SKR</b>
      </div>
      <div className="fl-sub">
        <Who wallet={i.wallet} name={i.name} />
        <span className="muted">{ago(i.at)}</span>
        <Acc v={i.accuracy} />
        {i.unlockAt ? <span className="muted">{countdown(i.unlockAt)}</span> : null}
        <Receipt sig={i.sig} account={i.position} />
      </div>
    </li>
  );
}

function Activity({ d }: { d: EcoData }) {
  const [kinds, setKinds] = useState<Set<Kind>>(new Set(["stake", "unstake", "withdraw", "cancel"]));
  const [min, setMin] = useState(10_000);
  const [more, setMore] = useState(false);
  const items = useMemo(() => d.flow.items.filter((i) => kinds.has(i.kind) && i.amount >= min), [d, kinds, min]);
  const toggle = (k: Kind) => setKinds((s) => {
    const n = new Set(s);
    if (n.has(k) && n.size > 1) n.delete(k); else n.add(k);
    return n;
  });
  const b = d.flow.biggest;
  return (
    <section className="panel eco-sec" aria-labelledby="eco-activity">
      <div className="sec-head"><h2 id="eco-activity">Activity</h2><span className="as-of mono">{items.length} moves</span></div>
      <p className="note">Recent stakes, exits and withdrawals of {skr(d.flow.minSkr)} SKR or more, newest first.</p>
      {b && <ul className="flow"><FlowRowView i={b} pinned /></ul>}
      <div className="chips fl-chips" role="group" aria-label="Kind">
        {(Object.keys(KIND_LABEL) as Kind[]).map((k) => (
          <button key={k} type="button" className={`chip${kinds.has(k) ? " on" : ""}`} aria-pressed={kinds.has(k)} onClick={() => toggle(k)}>{KIND_LABEL[k]}</button>
        ))}
      </div>
      <div className="chips fl-chips" role="group" aria-label="Size">
        {SIZES.map((s) => (
          <button key={s.k} type="button" className={`chip${min === s.n ? " on" : ""}`} aria-pressed={min === s.n} onClick={() => setMin(s.n)}>{s.k}</button>
        ))}
      </div>
      {items.length ? (
        <ul className="flow">{items.slice(0, more ? 80 : 12).map((i) => <FlowRowView key={`${i.sig || i.position}:${i.kind}:${i.at}`} i={i} />)}</ul>
      ) : (
        <p className="state">No moves match these filters yet.</p>
      )}
      {items.length > 12 && !more && <button type="button" className="btn more" onClick={() => setMore(true)}>Show more</button>}
      <SourceLine>
        Coverage: exits from the last 48 hours are complete (read from the stake accounts). Stakes, withdrawals and cancels are seen from {clock(d.flow.since)}, by comparing our 15-minute scans; we fetch the transaction receipt for the largest ones, which makes them exact. <b>Partial coverage</b>: moves under {skr(d.flow.minSkr)} SKR are not listed.
      </SourceLine>
    </section>
  );
}

interface StakerResult { found: boolean; wallet?: string; name?: string | null; staked?: number; unstaking?: number; unlockAt?: number | null; weightPercent?: number | null; treasury?: boolean; rank?: number | null; people?: number; message?: string }

function Leaderboard({ d }: { d: EcoData }) {
  const [q, setQ] = useState("");
  const [res, setRes] = useState<StakerResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [more, setMore] = useState(false);
  const search = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    const v = q.trim();
    if (!v) return;
    setBusy(true);
    setRes(null);
    try {
      const r = await fetch(`/api/ecosystem/staker?q=${encodeURIComponent(v)}`);
      const j = await r.json();
      setRes(r.ok ? j : { found: false, message: r.status === 400 && j?.error ? j.error : "That search didn't work. Try again in a moment." });
    } catch {
      setRes({ found: false, message: "That search didn't work. Try again in a moment." });
    } finally {
      setBusy(false);
    }
  }, [q]);
  const tr = d.top.treasury;
  return (
    <section className="panel eco-sec" aria-labelledby="eco-leaderboard">
      <div className="sec-head"><h2 id="eco-leaderboard">Leaderboard</h2><span className="as-of mono">{skr(d.top.people)} people</span></div>
      <form className="search eco-search" onSubmit={search} role="search">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a .skr name or wallet" aria-label="Find a .skr name or wallet" autoComplete="off" spellCheck={false} />
        <button className="go" type="submit" disabled={busy}>{busy ? "…" : "Find"}</button>
      </form>
      {res && (
        <div className="find-res" aria-live="polite">
          {res.found ? (
            <>
              <div className="q-main"><Who wallet={res.wallet!} name={res.name ?? null} /><b className="mono">{skr(res.staked)} SKR</b></div>
              <div className="q-sub">
                {res.treasury ? <span>Treasury-size wallet, set aside from the ranking</span> : res.rank ? <span>Rank <b className="mono">{skr(res.rank)}</b> of {skr(res.people)}</span> : <span>Not ranked (no active stake)</span>}
                {res.weightPercent != null && <span className="mono">{res.weightPercent < 0.001 ? "<0.001" : res.weightPercent.toFixed(3)}% of staked SKR</span>}
                {res.unstaking ? <span>{skr(res.unstaking)} SKR leaving · {res.unlockAt ? countdown(res.unlockAt) : ""}</span> : null}
                <Acc v="exact" />
              </div>
            </>
          ) : (
            <p className="state">{res.message || "No stake found for that name or wallet."}</p>
          )}
        </div>
      )}
      <ol className="lb">
        {d.top.rows.slice(0, more ? 100 : 15).map((r) => (
          <li key={r.wallet}>
            <span className="lb-rank mono">{r.rank}</span>
            <Who wallet={r.wallet} name={r.name} />
            <b className="mono">{skrShort(r.stake)}</b>
          </li>
        ))}
      </ol>
      {!more && d.top.rows.length > 15 && <button type="button" className="btn more" onClick={() => setMore(true)}>Show top 100</button>}
      <SourceLine>
        Our rule, not a Solana Mobile one: wallets with {skrShort(tr.minSkr)} SKR or more staked are set aside so this list shows individual holders. That is {tr.count} wallets holding {skrShort(tr.amount)} SKR ({d.vault.totalStaked ? ((tr.amount / d.vault.totalStaked) * 100).toFixed(1) : "—"}% of all staked SKR). The largest wallet under the line holds {skrShort(d.top.rows[0]?.stake)} SKR. Stakes are exact reads of each stake account, valued at the current share price; a wallet with several stake accounts is added up.
      </SourceLine>
    </section>
  );
}

function Guardians({ d }: { d: EcoData }) {
  const g = d.guardians;
  const [more, setMore] = useState(false);
  return (
    <section className="panel eco-sec" aria-labelledby="eco-guardian-votes">
      <div className="sec-head"><h2 id="eco-guardian-votes">Guardian Votes</h2><span className="as-of mono">{g.today.votes} votes · 24h</span></div>
      <p className="note">Guardians review each dApp Store release and vote onchain to approve or reject it. These are the latest votes, read from the official Solana Mobile Guardians program.</p>
      <ul className="g-list">
        {g.guardians.map((x) => (
          <li key={x.key}>
            <div className="q-main">
              <a className="who" href={solscanAcct(x.key)} target="_blank" rel="noopener noreferrer">{x.name ?? short(x.key)}</a>
              {x.confidence === "guess" ? <span className="guess">Best guess</span> : null}
              {x.confidence === "official" ? <span className="official-tag">Official source</span> : null}
              <span className="mono">{x.votes24h} votes</span>
            </div>
            <div className="q-sub">
              <span className="ok">{x.approvals24h} approve</span><span className="no">{x.rejections24h} reject</span>
              <span>median {secs(x.medianSeconds24h)} after request</span>
            </div>
            <p className="g-how">{x.how}</p>
            {x.sources && x.sources.length > 0 && (
              <p className="g-sources">
                {x.sources.map((s, i) => (
                  <span key={s.url}>
                    {i > 0 ? " · " : ""}
                    <a href={s.url} target="_blank" rel="noopener noreferrer">{s.label}</a>
                  </span>
                ))}
              </p>
            )}
          </li>
        ))}
      </ul>
      <h3 className="sub-h">Releases in the last 24 hours</h3>
      {g.releases.length ? (
        <ul className="rel">
          {g.releases.slice(0, more ? 30 : 8).map((r) => (
            <li key={r.release}>
              <div className="q-main">
                <a className="who" href={solscanAcct(r.app)} target="_blank" rel="noopener noreferrer">{r.name ?? short(r.app)}</a>
                <span className="mono muted">v{r.versionCode}</span>
                <span className={`verdict ${r.approvals > r.rejections ? "ok" : r.rejections > r.approvals ? "no" : ""}`}>{r.approvals} ✓ · {r.rejections} ✗</span>
              </div>
              <ul className="votes">
                {r.votes.map((v) => (
                  <li key={v.sig}>
                    <span>{v.who}{v.confidence === "guess" ? " · Best guess" : ""}</span>
                    <span className={v.approve ? "ok" : "no"}>{v.approve ? "approve" : "reject"}</span>
                    <span className="mono muted">{v.seconds !== null ? `+${secs(v.seconds)}` : clock(v.at)}</span>
                    <a className="rcpt" href={solscanTx(v.sig)} target="_blank" rel="noopener noreferrer">View on Solscan</a>
                  </li>
                ))}
              </ul>
              <div className="q-sub">
                {r.requestedAt ? <span>requested {ago(r.requestedAt)}</span> : <span>request before our window</span>}
                {r.requestSig && <a className="rcpt" href={solscanTx(r.requestSig)} target="_blank" rel="noopener noreferrer">Request on Solscan</a>}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="state">No release votes in the last 24 hours.</p>
      )}
      {!more && g.releases.length > 8 && <button type="button" className="btn more" onClick={() => setMore(true)}>Show all {g.releases.length}</button>}
      <SourceLine>
        Source: the <a href={solscanAcct(d.sources.guardiansProgram)} target="_blank" rel="noopener noreferrer">Solana Mobile Guardians program</a> named in <a href={d.sources.guardiansPost || "https://solanamobile.com/blog/introducing-the-first-solana-mobile-guardians"} target="_blank" rel="noopener noreferrer">Solana Mobile&apos;s 11 Nov 2026 announcement</a>, plus the <a href={solscanAcct(d.sources.guardiansConfig || "4ipck9zM9o5cwBwtsuwKD4zQRbFaYBTeWiKt7bW9NSrR")} target="_blank" rel="noopener noreferrer">program config account</a> from the first vote that post links. Votes and times are exact reads by SKR.site (the program has no public interface file). Coverage from {clock(g.since)}. We don&apos;t show the number of votes a release needs, because Solana Mobile has not published it. Guardian review is not a guarantee that an app is safe.
      </SourceLine>
    </section>
  );
}

export default function EcoLive() {
  const [d, setD] = useState<EcoData | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => {
    setErr(null);
    try {
      const r = await fetch("/api/ecosystem");
      if (!r.ok) throw new Error();
      setD(await r.json());
    } catch {
      setErr("We couldn't read staking data from Solana just now.");
    }
  }, []);
  useEffect(() => {
    const t0 = setTimeout(load, 0);
    const t = setInterval(load, 5 * 60_000);
    return () => { clearTimeout(t0); clearInterval(t); };
  }, [load]);
  if (err && !d)
    return (
      <section className="panel eco-sec state err">
        <p>{err}</p>
        <button type="button" className="btn more" onClick={load}>Try again</button>
      </section>
    );
  if (!d)
    return (
      <>
        {["Staked", "Activity", "Leaderboard", "Guardian Votes"].map((h) => (
          <section className="panel eco-sec" key={h}><h2>{h}</h2><Skeleton /></section>
        ))}
      </>
    );
  return (
    <>
      <nav className="eco-jump" aria-label="Sections">
        <a href="#eco-staked">Staked</a><a href="#eco-activity">Activity</a><a href="#eco-leaderboard">Leaderboard</a><a href="#eco-guardian-votes">Guardian Votes</a>
      </nav>
      <Staked d={d} />
      <Activity d={d} />
      <Leaderboard d={d} />
      <Guardians d={d} />
    </>
  );
}
