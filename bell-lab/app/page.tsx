"use client";

import { useMemo, useState } from "react";
import { runBellCHSH, RunResult } from "@/lib/bell";
import { SRunChart } from "@/components/SRunChart";
import { GeminiPanel } from "@/components/GeminiPanel";
import dynamic from "next/dynamic";


const SimCanvas = dynamic(() => import("@/components/SimCanvas").then(m => m.SimCanvas), {
  ssr: false,
});



export default function Home() {
  const [N, setN] = useState(20000);
  const [p, setP] = useState(0.0);
  const [seed, setSeed] = useState<number>(() => Math.floor(Math.random() * 1e9));
  const [runs, setRuns] = useState<RunResult[]>([]);
  const [beginnerMode, setBeginnerMode] = useState(true);



const current = useMemo(
  () =>
    runBellCHSH({
      seed,
      N,
      settingsDeg: beginnerMode ? { a: 0, ap: 90, b: 45, bp: -45 } : undefined,
      noise: p > 0 ? { type: "depolarizing", p } : { type: "none" },
    }),
  [seed, N, p, beginnerMode]
);


  function Badge({ S }: { S: number }) {
  const violated = S > 2;
  return (
    <span
      style={{
        display: "inline-block",
        padding: "6px 10px",
        borderRadius: 999,
        fontWeight: 800,
        fontSize: 12,
        border: "1px solid #ddd",
        background: violated ? "#eaffea" : "#fff4f4",
      }}
    >
      {violated ? "✅ Violation (S > 2)" : "❌ No violation (S ≤ 2)"}
    </span>
  );
}


return (
  
  <main style={{ padding: 20, maxWidth: 1200, margin: "0 auto", fontFamily: "ui-sans-serif" }}>
    {/* Header */}
    <header style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 16 }}>
      <div>
        <h1 style={{ fontSize: 28, fontWeight: 800, margin: 0 }}>Bell Lab (CHSH)</h1>
        <p style={{ margin: "6px 0 0", opacity: 0.8 }}>
          Simulate correlations, then send the measured data to Gemini for live analysis.
        </p>
      </div>

      {/* Status strip */}
<div style={{ textAlign: "right", display: "grid", gap: 6, justifyItems: "end" }}>
  <Badge S={current.S} />
  <div style={{ fontSize: 18, fontWeight: 800 }}>
    S={current.S.toFixed(3)} &nbsp; | &nbsp; Margin={current.violationMargin.toFixed(3)}
  </div>
</div>

    </header>

    {/* Controls row */}
    <section
      style={{
        marginTop: 14,
        display: "grid",
        gap: 10,
        gridTemplateColumns: "1.2fr 1.2fr 1fr 1fr 1fr",
        alignItems: "end",
      }}
    >
<label style={{ display: "grid", gap: 6 }}>
  Mode
  <button
    onClick={() => setBeginnerMode((v) => !v)}
    style={{ padding: 12, fontWeight: 800, borderRadius: 10, border: "1px solid #ddd" }}
  >
    {beginnerMode ? "Beginner ✅" : "Advanced ⚙️"}
  </button>
</label>


      <label style={{ display: "grid", gap: 6 }}>
        Trials per setting (N)
        <input
          type="number"
          value={N}
          min={100}
          step={1000}
          onChange={(e) => setN(parseInt(e.target.value || "0", 10))}
          style={{ padding: 10, border: "1px solid #ddd", borderRadius: 10 }}
        />
      </label>

      <label style={{ display: "grid", gap: 6 }}>
        Depolarizing noise p (0..1)
        <input
          type="number"
          value={p}
          min={0}
          max={1}
          step={0.01}
          onChange={(e) => setP(parseFloat(e.target.value || "0"))}
          style={{ padding: 10, border: "1px solid #ddd", borderRadius: 10 }}
        />
      </label>

      <button
        onClick={() => setSeed(Math.floor(Math.random() * 1e9))}
        style={{ padding: 12, fontWeight: 700, borderRadius: 10, border: "1px solid #ddd" }}
      >
        New seed
      </button>

      <button
        onClick={() => setRuns((r) => [current, ...r].slice(0, 30))}
        style={{ padding: 12, fontWeight: 700, borderRadius: 10, border: "1px solid #ddd" }}
      >
        Save run
      </button>
    </section>

    {/* Hero row: Canvas + Gemini side-by-side */}
    <section
      style={{
        marginTop: 14,
        display: "grid",
        gap: 14,
        gridTemplateColumns: "1.6fr 1fr",
        alignItems: "start",
      }}
    >
      <div style={{ border: "1px solid #ddd", borderRadius: 14, padding: 10 }}>
<SimCanvas settingsDeg={current.settingsDeg} noise={current.noise} />
      </div>

<GeminiPanel
  run={current}
  beginnerMode={beginnerMode}
onApplyNext={({ N, noise }) => {
  setN(N);
  setP(noise.type === "depolarizing" ? noise.p : 0);
  setSeed(Math.floor(Math.random() * 1e9));
}}

/>
    </section>

    {/* Below-the-fold content */}
    <section style={{ marginTop: 14, display: "grid", gap: 14, gridTemplateColumns: "1fr 1fr" }}>
      <div style={{ padding: 16, border: "1px solid #ddd", borderRadius: 14 }}>
        <h2 style={{ marginTop: 0 }}>Saved runs ({runs.length})</h2>
        <SRunChart runs={runs} />
        <ol style={{ marginTop: 10 }}>
          {runs.map((r, i) => (
            <li key={i}>
              S={r.S.toFixed(3)} (p={r.noise.type === "depolarizing" ? r.noise.p : 0}, N={r.N})
            </li>
          ))}
        </ol>
      </div>

      <div style={{ padding: 16, border: "1px solid #ddd", borderRadius: 14 }}>
        <h2 style={{ marginTop: 0 }}>Current correlations</h2>
        <div style={{ display: "grid", gap: 6 }}>
          <div>E(a,b): {current.correlations.ab.toFixed(4)}</div>
          <div>E(a,b′): {current.correlations.abp.toFixed(4)}</div>
          <div>E(a′,b): {current.correlations.apb.toFixed(4)}</div>
          <div>E(a′,b′): {current.correlations.apbp.toFixed(4)}</div>
        </div>

        <details style={{ marginTop: 12 }}>
          <summary style={{ cursor: "pointer", fontWeight: 700 }}>Show raw counts</summary>
          <pre style={{ whiteSpace: "pre-wrap", fontSize: 12 }}>
            {JSON.stringify(current.counts, null, 2)}
          </pre>
        </details>
      </div>
    </section>
  </main>
);

}
