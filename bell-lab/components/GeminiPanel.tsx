"use client";

import { useState } from "react";
import { RunResult } from "@/lib/bell";

type Noise = { type: "none" } | { type: "depolarizing"; p: number };

type GeminiResponse = {
  S: number;
  violationMargin: number;
  interpretation: string;
  nextExperiment: { N: number; noise: Noise; note: string };
  keyTakeaways: string[];
};

export function GeminiPanel({
  run,
  beginnerMode,
  onApplyNext,
}: {
  run: RunResult;
  beginnerMode: boolean;
  onApplyNext: (next: { N: number; noise: Noise }) => void;
}) {
  const [loading, setLoading] = useState(false);
  const [resp, setResp] = useState<GeminiResponse | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function analyze() {
    setLoading(true);
    setErr(null);
    setResp(null);

    try {
      const r = await fetch("/api/gemini/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ run, beginnerMode }),
      });

      const j = await r.json();
      if (!r.ok) throw new Error(j?.error || "Gemini analyze failed");
      setResp(j);
    } catch (e: any) {
      setErr(e?.message || "Unknown error");
    } finally {
      setLoading(false);
    }
  }

  const toneHint = beginnerMode
    ? "Beginner mode: short, plain-language explanations."
    : "Advanced mode: more precise explanations.";

  return (
    <div style={{ padding: 16, border: "1px solid #ddd", borderRadius: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12 }}>
        <h2 style={{ marginTop: 0, marginBottom: 0 }}>Gemini Lab Partner</h2>
        <span style={{ fontSize: 12, opacity: 0.7 }}>{toneHint}</span>
      </div>

      <button
        onClick={analyze}
        disabled={loading}
        style={{
          marginTop: 10,
          padding: 12,
          fontWeight: 800,
          borderRadius: 10,
          border: "1px solid #ddd",
          width: "100%",
        }}
      >
        {loading ? "Analyzing…" : "Analyze with Gemini"}
      </button>

      {err && <p style={{ color: "crimson", marginTop: 10 }}>{err}</p>}

      {!resp && !err && (
        <p style={{ marginTop: 10, opacity: 0.8 }}>
          Gemini will compute S from your measured correlations, explain what it means, and propose the next experiment.
        </p>
      )}

      {resp && (
        <div style={{ marginTop: 12 }}>
          <div style={{ fontSize: 14 }}>
            <b>S:</b> {resp.S.toFixed(4)} &nbsp; <b>Margin:</b> {resp.violationMargin.toFixed(4)}
          </div>

          <p style={{ marginTop: 10, lineHeight: 1.5 }}>{resp.interpretation}</p>

          <h3 style={{ marginBottom: 6 }}>Key takeaways</h3>
          <ul style={{ marginTop: 0 }}>
            {resp.keyTakeaways.map((t, i) => (
              <li key={i} style={{ marginBottom: 4 }}>
                {t}
              </li>
            ))}
          </ul>

          <h3 style={{ marginBottom: 6 }}>Next experiment</h3>
          <div style={{ fontSize: 13, opacity: 0.9 }}>
            <div>
              <b>N</b> = {resp.nextExperiment.N}
            </div>
            <div>
              <b>noise</b> = {JSON.stringify(resp.nextExperiment.noise)}
            </div>
          </div>
          <p style={{ marginTop: 8, lineHeight: 1.5 }}>{resp.nextExperiment.note}</p>

          <button
onClick={() => {
  console.log("Applying next:", resp.nextExperiment);
  onApplyNext({ N: resp.nextExperiment.N, noise: resp.nextExperiment.noise });
}}
            style={{
              marginTop: 8,
              padding: 12,
              fontWeight: 900,
              borderRadius: 10,
              border: "1px solid #ddd",
              width: "100%",
            }}
          >
            Apply Gemini’s next experiment
          </button>
        </div>
      )}
    </div>
  );
}
