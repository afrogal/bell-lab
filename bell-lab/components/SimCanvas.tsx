"use client";

import { useEffect, useRef } from "react";

type Noise = { type: "none" } | { type: "depolarizing"; p: number };
type SettingsDeg = { a: number; ap: number; b: number; bp: number };
type PairKey = "ab" | "abp" | "apb" | "apbp";

export function SimCanvas(props: {
  settingsDeg: SettingsDeg;
  noise: Noise;
  width?: number;
  height?: number;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let p5inst: any = null;
    let destroyed = false;

    async function mount() {
      if (!hostRef.current) return;
      const mod = await import("p5");
      const P5 = mod.default;

      // ---------- helpers ----------
      function mulberry32(seed: number) {
        let t = seed >>> 0;
        return function rand() {
          t += 0x6d2b79f5;
          let r = Math.imul(t ^ (t >>> 15), 1 | t);
          r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
          return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
        };
      }
      const degToRad = (d: number) => (d * Math.PI) / 180;

      const quantumCorrelation = (aRad: number, bRad: number) => -Math.cos(aRad - bRad);

      function sampleOutcomes(rand: () => number, E: number): { A: 1 | -1; B: 1 | -1 } {
        const A: 1 | -1 = rand() < 0.5 ? 1 : -1;
        const pSame = (1 + E) / 2;
        const same = rand() < pSame;
        const B: 1 | -1 = same ? A : ((-A) as 1 | -1);
        return { A, B };
      }

      function applyNoiseToBob(rand: () => number, B: 1 | -1, noise: Noise): 1 | -1 {
        if (noise.type !== "depolarizing") return B;
        const p = Math.max(0, Math.min(1, noise.p));
        if (rand() < p) return rand() < 0.5 ? 1 : -1;
        return B;
      }

      // ---------- sketch state ----------
      let settingsDeg: SettingsDeg = props.settingsDeg;
      let noise: Noise = props.noise;

      let pair: PairKey = "ab";
      let seed = Math.floor(Math.random() * 1e9);
      let rand = mulberry32(seed);

      let n = 0;
      let sumAB = 0;
      let lastEvents: Array<{ same: boolean; A: 1 | -1; B: 1 | -1 }> = [];
      const maxEvents = 240;

      let samplesPerFrame = 250;

      function resetStream(newSeed?: number) {
        seed = newSeed ?? Math.floor(Math.random() * 1e9);
        rand = mulberry32(seed);
        n = 0;
        sumAB = 0;
        lastEvents = [];
      }

      function setPair(next: PairKey) {
        pair = next;
        resetStream(seed);
      }

      function currentAnglesRad() {
        const a = pair === "ab" || pair === "abp" ? settingsDeg.a : settingsDeg.ap;
        const b = pair === "ab" || pair === "apb" ? settingsDeg.b : settingsDeg.bp;
        return { aRad: degToRad(a), bRad: degToRad(b), aDeg: a, bDeg: b };
      }

      function labelPair(k: PairKey) {
        if (k === "ab") return "E(a,b)";
        if (k === "abp") return "E(a,b′)";
        if (k === "apb") return "E(a′,b)";
        return "E(a′,b′)";
      }

      function labelShort(k: PairKey) {
        if (k === "ab") return "ab";
        if (k === "abp") return "ab′";
        if (k === "apb") return "a′b";
        return "a′b′";
      }

      // ---------- p5 sketch ----------
      const sketch = (p: any) => {
        const W = props.width ?? 940;
        const H = props.height ?? 420;

        p.setup = () => {
          p.createCanvas(W, H);
          p.pixelDensity(Math.min(2, (window.devicePixelRatio || 1)));
          p.textFont("ui-sans-serif");
          p.textAlign(p.LEFT, p.BASELINE);
        };

        p.keyPressed = () => {
          if (p.key === "1") setPair("ab");
          if (p.key === "2") setPair("abp");
          if (p.key === "3") setPair("apb");
          if (p.key === "4") setPair("apbp");
          if (p.key === "r" || p.key === "R") resetStream();
          if (p.key === "+" || p.key === "=") samplesPerFrame = Math.min(5000, samplesPerFrame + 100);
          if (p.key === "-" || p.key === "_") samplesPerFrame = Math.max(10, samplesPerFrame - 100);
        };

    p.mousePressed = () => {
    const mx = p.mouseX;
    const my = p.mouseY;

    const sidebarX = 12;
    const sidebarY = 70;
  const sidebarW = 120 - 24; 
  const btnX = sidebarX + 10;
  const btnY0 = sidebarY + 34;
  const btnW = sidebarW - 20;
  const btnH = 30;
  const gap = 10;

  const keys: PairKey[] = ["ab", "abp", "apb", "apbp"];

  // Pair buttons
  for (let i = 0; i < keys.length; i++) {
    const y = btnY0 + i * (btnH + gap);
    if (mx >= btnX && mx <= btnX + btnW && my >= y && my <= y + btnH) {
      setPair(keys[i]);
      return;
    }
  }

  const reseedY = btnY0 + keys.length * (btnH + gap) + 6;

  if (mx >= btnX && mx <= btnX + btnW && my >= reseedY && my <= reseedY + btnH) {
    resetStream(); // new random seed
    return;
  }
};


        p.draw = () => {
          settingsDeg = props.settingsDeg;
          noise = props.noise;

          // background
          p.background(246);

          // stream samples
          const { aRad, bRad } = currentAnglesRad();
          const E = quantumCorrelation(aRad, bRad);

          for (let i = 0; i < samplesPerFrame; i++) {
            const { A, B } = sampleOutcomes(rand, E);
            const B2 = applyNoiseToBob(rand, B, noise);
            const prod = A * B2;

            n++;
            sumAB += prod;

            lastEvents.push({ same: prod === 1, A, B: B2 });
            if (lastEvents.length > maxEvents) lastEvents.shift();
          }

          const Ehat = n > 0 ? sumAB / n : 0;

          // layout
          const pad = 16;
          const sidebarW = 120;
          const contentX = sidebarW + pad;
          const contentW = W - contentX - pad;

          // title bar
          drawTopBar(p, 12, 10, W - 24, 48, {
            title: "Live Bell Lab",
            subtitle: "1–4 switch pairs • R reseed • +/- speed • ● same, ○ different",
            right: `Seed ${seed} • ${noise.type === "depolarizing" ? `noise p=${noise.p.toFixed(2)}` : "noise none"}`,
          });

          // buttons
          drawSidebar(p, 12, 70, sidebarW - 24, H - 82, pair);

          // main cards
          const cardsTop = 70;
          const cardsH = H - cardsTop - 16;

          const row1H = Math.floor(cardsH * 0.56);
          const row2H = cardsH - row1H - 12;

          // row 1: two dials + correlation
          const gap = 12;
          const dialW = Math.floor((contentW - gap * 2) * 0.36);
          const corrW = contentW - dialW * 2 - gap * 2;

          const xA = contentX;
          const xB = contentX + dialW + gap;
          const xC = contentX + dialW * 2 + gap * 2;

          const { aDeg, bDeg } = currentAnglesRad();

          drawDialCard(p, xA, cardsTop, dialW, row1H, "Alice", aDeg);
          drawDialCard(p, xB, cardsTop, dialW, row1H, "Bob", bDeg);

          drawCorrelationCard(p, xC, cardsTop, corrW, row1H, {
            pairLabel: labelPair(pair),
            Ehat,
            E,
            n,
            speed: samplesPerFrame,
          });

          // row 2: stream
          drawStreamCard(p, contentX, cardsTop + row1H + 12, contentW, row2H, lastEvents);
        };
      };

      // ---------- UI drawing (all sandboxed) ----------
      function drawCard(p: any, x: number, y: number, w: number, h: number) {
        p.push();
        p.noStroke();
        p.fill(255);
        p.rect(x, y, w, h, 14);

        // subtle border
        p.noFill();
        p.stroke(220);
        p.rect(x, y, w, h, 14);
        p.pop();
      }

      function drawTopBar(
        p: any,
        x: number,
        y: number,
        w: number,
        h: number,
        data: { title: string; subtitle: string; right: string }
      ) {
        p.push();
        drawCard(p, x, y, w, h);

        p.noStroke();
        p.fill(20);
        p.textAlign(p.LEFT, p.TOP);

        p.textSize(18);
        p.text(data.title, x + 14, y + 10);

        p.textSize(12);
        p.fill(70);
        p.text(data.subtitle, x + 14, y + 30);

        p.textAlign(p.RIGHT, p.TOP);
        p.fill(70);
        p.textSize(12);
        p.text(data.right, x + w - 14, y + 14);

        p.pop();
      }

      function drawSidebar(p: any, x: number, y: number, w: number, h: number, active: PairKey) {
        p.push();
        drawCard(p, x, y, w, h);

        p.noStroke();
        p.fill(20);
        p.textAlign(p.LEFT, p.TOP);
        p.textSize(12);
        p.text("Pair", x + 12, y + 12);

        const btnX = x + 10;
        let btnY = y + 34;
        const btnW = w - 20;
        const btnH = 30;
        const gap = 10;

        const keys: PairKey[] = ["ab", "abp", "apb", "apbp"];
        keys.forEach((k, i) => {
          const isActive = k === active;
          p.stroke(isActive ? 20 : 220);
          p.fill(isActive ? 20 : 255);
          p.rect(btnX, btnY, btnW, btnH, 10);

          p.noStroke();
          p.fill(isActive ? 255 : 20);
          p.textAlign(p.LEFT, p.CENTER);
          p.textSize(12);
          p.text(`${i + 1}`, btnX + 10, btnY + btnH / 2);
          p.textAlign(p.CENTER, p.CENTER);
          p.text(labelShort(k), btnX + btnW / 2 + 4, btnY + btnH / 2);

          btnY += btnH + gap;
        });

        // reseed
        const isReseed = false;
        p.stroke(isReseed ? 20 : 220);
        p.fill(255);
        p.rect(btnX, btnY + 6, btnW, btnH, 10);
        p.noStroke();
        p.fill(20);
        p.textAlign(p.LEFT, p.CENTER);
        p.text("R", btnX + 10, btnY + 6 + btnH / 2);
        p.textAlign(p.CENTER, p.CENTER);
        p.text("reseed", btnX + btnW / 2 + 8, btnY + 6 + btnH / 2);

        p.pop();
      }

      function drawDialCard(p: any, x: number, y: number, w: number, h: number, title: string, angleDeg: number) {
        p.push();
        drawCard(p, x, y, w, h);

        p.noStroke();
        p.fill(20);
        p.textAlign(p.LEFT, p.TOP);
        p.textSize(13);
        p.text(title, x + 14, y + 12);

        // Dial area
        const cx = x + w / 2;
        const cy = y + h / 2 + 10;
        const r = Math.max(54, Math.min(92, Math.floor(Math.min(w, h) * 0.34)));

        // ring
        p.stroke(30);
        p.strokeWeight(1.5);
        p.noFill();
        p.ellipse(cx, cy, r * 2, r * 2);

        // ticks
        p.stroke(200);
        p.strokeWeight(1);
        for (let i = 0; i < 12; i++) {
          const a = (i * Math.PI * 2) / 12;
          const x1 = cx + Math.cos(a) * (r - 6);
          const y1 = cy + Math.sin(a) * (r - 6);
          const x2 = cx + Math.cos(a) * (r + 2);
          const y2 = cy + Math.sin(a) * (r + 2);
          p.line(x1, y1, x2, y2);
        }

        // axis line
        const ang = (angleDeg * Math.PI) / 180;
        const x1 = cx - Math.cos(ang) * (r - 2);
        const y1 = cy - Math.sin(ang) * (r - 2);
        const x2 = cx + Math.cos(ang) * (r - 2);
        const y2 = cy + Math.sin(ang) * (r - 2);

        p.stroke(20);
        p.strokeWeight(3);
        p.line(x1, y1, x2, y2);

        // center dot
        p.noStroke();
        p.fill(20);
        p.ellipse(cx, cy, 6, 6);

        // footer
        p.fill(70);
        p.textAlign(p.CENTER, p.TOP);
        p.textSize(12);
        p.text(`θ = ${angleDeg.toFixed(1)}°`, cx, y + h - 26);

        p.pop();
      }

      function drawCorrelationCard(
        p: any,
        x: number,
        y: number,
        w: number,
        h: number,
        data: { pairLabel: string; Ehat: number; E: number; n: number; speed: number }
      ) {
        p.push();
        drawCard(p, x, y, w, h);

        p.noStroke();
        p.fill(20);
        p.textAlign(p.LEFT, p.TOP);
        p.textSize(13);
        p.text("Correlation", x + 14, y + 12);

        p.fill(70);
        p.textSize(12);
        p.text(`${data.pairLabel}`, x + 14, y + 32);

        // bar
        const barX = x + 14;
        const barY = y + 62;
        const barW = w - 28;
        const barH = 18;

        drawCorrelationBar(p, barX, barY, barW, barH, data.Ehat);

        // stats
        const linesY = barY + barH + 24;
        p.fill(20);
        p.textSize(12);
        p.textAlign(p.LEFT, p.TOP);

        p.text(`Samples: ${data.n.toLocaleString()}`, x + 14, linesY);
        p.text(`Ê (running): ${data.Ehat.toFixed(4)}`, x + 14, linesY + 18);
        p.text(`E (theory):   ${data.E.toFixed(4)}`, x + 14, linesY + 36);

        p.fill(70);
        p.text(`Speed: ${data.speed}/frame`, x + 14, linesY + 58);

        p.pop();
      }

      function drawCorrelationBar(p: any, x: number, y: number, w: number, h: number, Ehat: number) {
        p.push();

        const clamped = Math.max(-1, Math.min(1, Ehat));
        const mid = x + w / 2;

        p.stroke(220);
        p.strokeWeight(1);
        p.noFill();
        p.rect(x, y, w, h, 10);

        // mid line
        p.stroke(230);
        p.line(mid, y, mid, y + h);

        // fill
        p.noStroke();
        p.fill(20);
        const px = clamped * (w / 2);
        if (px >= 0) p.rect(mid, y, px, h, 10);
        else p.rect(mid + px, y, -px, h, 10);

        // labels
        p.fill(70);
        p.textSize(11);
        p.textAlign(p.LEFT, p.TOP);
        p.text("-1", x, y + h + 6);
        p.textAlign(p.CENTER, p.TOP);
        p.text("0", mid, y + h + 6);
        p.textAlign(p.RIGHT, p.TOP);
        p.text("+1", x + w, y + h + 6);

        p.pop();
      }

      function drawStreamCard(
        p: any,
        x: number,
        y: number,
        w: number,
        h: number,
        events: Array<{ same: boolean }>
      ) {
        p.push();
        drawCard(p, x, y, w, h);

        p.noStroke();
        p.fill(20);
        p.textAlign(p.LEFT, p.TOP);
        p.textSize(13);
        p.text("Outcome stream", x + 14, y + 12);

        p.fill(70);
        p.textSize(12);
        p.text("● same   ○ different", x + 14, y + 32);

        // dots area
        const areaX = x + 14;
        const areaY = y + 56;
        const areaW = w - 28;
        const areaH = h - 70;

        const dx = 14;
        const dy = 14;

        const cols = Math.max(1, Math.floor(areaW / dx));
        const rows = Math.max(1, Math.floor(areaH / dy));
        const maxDots = cols * rows;

        const visible = events.slice(-maxDots);

        for (let i = 0; i < visible.length; i++) {
          const col = i % cols;
          const row = Math.floor(i / cols);

          const px = areaX + col * dx + 5;
          const py = areaY + row * dy + 6;

          p.stroke(30);
          if (visible[i].same) {
            p.fill(20);
            p.ellipse(px, py, 7, 7);
          } else {
            p.noFill();
            p.ellipse(px, py, 7, 7);
          }
        }

        p.pop();
      }

      if (destroyed) return;

      p5inst = new P5(sketch, hostRef.current);
      resetStream();
    }

    mount();

    return () => {
      destroyed = true;
      if (p5inst) {
        try {
          p5inst.remove();
        } catch {}
      }
    };
  }, [props.settingsDeg, props.noise, props.width, props.height]);

  return <div ref={hostRef} />;
}
