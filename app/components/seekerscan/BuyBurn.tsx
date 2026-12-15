"use client";

import { useEffect, useRef } from "react";
import "./seekerscan.css";
import "./extra.css";
import AppNav from "./AppNav";
import Foot from "./Foot";

// SKR buy and burn: Solana Mobile's official daily burn, counted from the chain (our own work, rendered by ui.js).
export default function BuyBurn() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let cleanup: (() => void) | undefined;
    let dead = false;
    import("./ui.js").then((m) => {
      if (!dead && root.current) cleanup = m.mountMetrics(root.current);
    });
    return () => {
      dead = true;
      cleanup?.();
    };
  }, []);
  return (
    <div className="ss" ref={root}>
      <div className="app">
        <AppNav active="info" />
        <main className="eco">
          <h1 className="display eco-title">SKR buy &amp; burn</h1>
          <section className="panel" aria-labelledby="burn-h" style={{ marginTop: 14 }}>
            <h2 id="burn-h" className="sr">Buy and burn</h2>
            <div id="ss-main" aria-live="polite">
              <div className="sk-wrap" role="status"><span className="sr">Loading</span><span className="sk sk-big" /><span className="sk sk-line w80" /><span className="sk sk-line w60" /></div>
            </div>
          </section>
        </main>
        <Foot />
      </div>
    </div>
  );
}
