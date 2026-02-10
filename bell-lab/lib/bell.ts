export type NoiseModel =
  | { type: "none" }
  | { type: "depolarizing"; p: number }; // with prob p, Bob becomes random (kills correlation)

export type SettingsDeg = {
  a: number;
  ap: number;
  b: number;
  bp: number;
};

export type Counts = Record<"pp" | "pm" | "mp" | "mm", number>;
export type SettingKey = "ab" | "abp" | "apb" | "apbp";

export type RunResult = {
  seed: number;
  N: number;
  settingsDeg: SettingsDeg;
  noise: NoiseModel;
  counts: Record<SettingKey, Counts>;
  correlations: Record<SettingKey, number>;
  S: number;
  violationMargin: number; // S - 2
};

function mulberry32(seed: number) {
  let t = seed >>> 0;
  return function rand() {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function degToRad(d: number) {
  return (d * Math.PI) / 180;
}

/**
 * Quantum correlation for the singlet state for spin-1/2 measurements:
 *   E(a,b) = -cos(a - b)
 *
 * Use radians. This yields CHSH max ~ 2*sqrt(2) with standard angles.
 */
function quantumCorrelationRad(a: number, b: number) {
  return -Math.cos(a - b);
}

/**
 * Sample correlated ±1 outcomes with target expectation E = <A*B>.
 * For ±1 variables: P(same) = (1 + E)/2
 */
function sampleOutcomes(rand: () => number, E: number): { A: 1 | -1; B: 1 | -1 } {
  const A: 1 | -1 = rand() < 0.5 ? 1 : -1;
  const pSame = (1 + E) / 2;
  const same = rand() < pSame;
  const B: 1 | -1 = same ? A : ((-A) as 1 | -1);
  return { A, B };
}

function applyDepolarizingToBob(rand: () => number, B: 1 | -1, noise: NoiseModel): 1 | -1 {
  if (noise.type !== "depolarizing") return B;
  const p = Math.max(0, Math.min(1, noise.p));
  if (rand() < p) {
    // Bob becomes random (independent)
    return rand() < 0.5 ? 1 : -1;
  }
  return B;
}

function emptyCounts(): Counts {
  return { pp: 0, pm: 0, mp: 0, mm: 0 };
}

function addCount(c: Counts, A: 1 | -1, B: 1 | -1) {
  if (A === 1 && B === 1) c.pp++;
  else if (A === 1 && B === -1) c.pm++;
  else if (A === -1 && B === 1) c.mp++;
  else c.mm++;
}

function correlationFromCounts(c: Counts) {
  const N = c.pp + c.pm + c.mp + c.mm;
  if (N === 0) return 0;
  const same = c.pp + c.mm;
  const diff = c.pm + c.mp;
  return (same - diff) / N; // estimate of <A*B>
}

export function computeCHSH(corr: Record<SettingKey, number>) {
  // CHSH: S = |E(a,b) + E(a,b') + E(a',b) - E(a',b')|
  const S = Math.abs(corr.ab + corr.abp + corr.apb - corr.apbp);
  return S;
}

export function runBellCHSH(opts: {
  seed?: number;
  N: number;
  settingsDeg?: SettingsDeg;
  noise?: NoiseModel;
}): RunResult {
  const seed = opts.seed ?? Math.floor(Math.random() * 1e9);
  const N = Math.max(100, Math.floor(opts.N));

  // Standard near-max-violation angles for spin-1/2:
  // a=0, a'=90, b=45, b'=-45  (degrees)
  const settingsDeg: SettingsDeg = opts.settingsDeg ?? { a: 0, ap: 90, b: 45, bp: -45 };
  const noise: NoiseModel = opts.noise ?? { type: "none" };

  const rand = mulberry32(seed);

  const angles = {
    ab: [degToRad(settingsDeg.a), degToRad(settingsDeg.b)],
    abp: [degToRad(settingsDeg.a), degToRad(settingsDeg.bp)],
    apb: [degToRad(settingsDeg.ap), degToRad(settingsDeg.b)],
    apbp: [degToRad(settingsDeg.ap), degToRad(settingsDeg.bp)],
  } as const;

  const counts: Record<SettingKey, Counts> = {
    ab: emptyCounts(),
    abp: emptyCounts(),
    apb: emptyCounts(),
    apbp: emptyCounts(),
  };

  (Object.keys(angles) as SettingKey[]).forEach((key) => {
    const [a, b] = angles[key];
    const E = quantumCorrelationRad(a, b);
    for (let i = 0; i < N; i++) {
      const { A, B } = sampleOutcomes(rand, E);
      const B2 = applyDepolarizingToBob(rand, B, noise);
      addCount(counts[key], A, B2);
    }
  });

  const correlations: Record<SettingKey, number> = {
    ab: correlationFromCounts(counts.ab),
    abp: correlationFromCounts(counts.abp),
    apb: correlationFromCounts(counts.apb),
    apbp: correlationFromCounts(counts.apbp),
  };

  const S = computeCHSH(correlations);
  return {
    seed,
    N,
    settingsDeg,
    noise,
    counts,
    correlations,
    S,
    violationMargin: S - 2,
  };
}
