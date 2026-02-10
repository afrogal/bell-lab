"use client";

import { RunResult } from "@/lib/bell";
import { LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer } from "recharts";

export function SRunChart({ runs }: { runs: RunResult[] }) {
  const data = runs
    .slice()
    .reverse()
    .map((r, idx) => ({
      idx,
      S: Number(r.S.toFixed(4)),
      p: r.noise.type === "depolarizing" ? r.noise.p : 0,
      N: r.N,
    }));

  return (
    <div style={{ height: 180 }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data}>
          <CartesianGrid />
          <XAxis dataKey="idx" />
          <YAxis domain={[1.5, 3]} />
          <Tooltip />
          <Line type="monotone" dataKey="S" dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
