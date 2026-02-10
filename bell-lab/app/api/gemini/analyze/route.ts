import { NextResponse } from "next/server";
import { z } from "zod";
import { GoogleGenAI } from "@google/genai";
import { computeCHSH } from "@/lib/bell";

const NoiseSchema = z.union([
  z.object({ type: z.literal("none") }),
  z.object({ type: z.literal("depolarizing"), p: z.number() }),
]);

const RunSchema = z.object({
  seed: z.number(),
  N: z.number(),
  settingsDeg: z.object({ a: z.number(), ap: z.number(), b: z.number(), bp: z.number() }),
  noise: NoiseSchema,
  correlations: z.object({
    ab: z.number(),
    abp: z.number(),
    apb: z.number(),
    apbp: z.number(),
  }),
  counts: z.any().optional(),
});

const InputSchema = z.object({
  beginnerMode: z.boolean(),
  run: RunSchema,
});

const OutputSchema = z.object({
  S: z.number(),
  violationMargin: z.number(),
  interpretation: z.string(),
  nextExperiment: z.object({
    N: z.number(),
    noise: NoiseSchema,
    note: z.string(),
  }),
  keyTakeaways: z.array(z.string()).min(2).max(6),
});

// JSON schema for the model (structured output)
const ResponseJsonSchema = {
  type: "object",
  properties: {
    S: { type: "number" },
    violationMargin: { type: "number" },
    interpretation: { type: "string" },
    nextExperiment: {
      type: "object",
      properties: {
        N: { type: "number" },
        noise: {
          oneOf: [
            { type: "object", properties: { type: { const: "none" } }, required: ["type"] },
            {
              type: "object",
              properties: { type: { const: "depolarizing" }, p: { type: "number" } },
              required: ["type", "p"],
            },
          ],
        },
        note: { type: "string" },
      },
      required: ["N", "noise", "note"],
    },
    keyTakeaways: { type: "array", items: { type: "string" }, minItems: 2, maxItems: 6 },
  },
  required: ["S", "violationMargin", "interpretation", "nextExperiment", "keyTakeaways"],
} as const;

export async function POST(req: Request) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return NextResponse.json({ error: "Missing GEMINI_API_KEY" }, { status: 500 });

  try {
    const json = await req.json();
    const parsed = InputSchema.safeParse(json);

    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid payload", details: parsed.error.flatten() }, { status: 400 });
    }

    const { beginnerMode, run } = parsed.data;

    const corr = run.correlations;
    const S = computeCHSH(corr);
    const violationMargin = S - 2;

    const ai = new GoogleGenAI({ apiKey });

    const modelId = "gemini-3-flash-preview";

    const tone = beginnerMode
      ? [
          "Audience: complete beginner.",
          "Use plain language. No jargon. No philosophy.",
          "Max 3 short sentences for interpretation.",
          "Avoid equations in the explanation.",
        ].join(" ")
      : [
          "Audience: advanced learner.",
          "Be precise but readable.",
          "Max 6 sentences for interpretation.",
          "You may mention 'Bell assumptions' briefly (locality + realism + freedom of settings).",
        ].join(" ");

    const prompt = `
You are an AI lab partner analyzing a Bell-CHSH experiment run.

${tone}

Compute:
S = |E(a,b) + E(a,b') + E(a',b) - E(a',b')| and margin (S - 2) from the measured correlations.

Explain what it means:
- If S > 2: the data violates the CHSH inequality and is inconsistent with *local hidden-variable models* under standard Bell assumptions.
- If S <= 2: no violation is observed (could be noise, finite statistics, or settings).

Then suggest ONE next experiment:
Choose N and a noise setting (none or depolarizing with p). Your suggestion should either:
(A) increase N to reduce statistical fluctuation, OR
(B) change noise to explore when the violation disappears.

Constraint: The suggested N must differ from the current N, OR the suggested noise must differ from the current noise.

Return ONLY JSON matching the schema.

Measured correlations:
Eab=${corr.ab}
Eabp=${corr.abp}
Eapb=${corr.apb}
Eapbp=${corr.apbp}

Metadata:
seed=${run.seed}
N=${run.N}
noise=${JSON.stringify(run.noise)}
settingsDeg=${JSON.stringify(run.settingsDeg)}
`.trim();

    const response = await ai.models.generateContent({
      model: modelId,
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: {
        responseMimeType: "application/json",
        responseJsonSchema: ResponseJsonSchema as any,
        //responseSchema: ResponseJsonSchema as any,
      } as any,
    });

    const responseText = response.text;
    if (!responseText) throw new Error("Empty response from Gemini");

    let modelJson: unknown;
    try {
      modelJson = JSON.parse(responseText);
    } catch {
      return NextResponse.json({ error: "Model did not return valid JSON", raw: responseText }, { status: 502 });
    }

    const out = OutputSchema.safeParse(modelJson);
    if (!out.success) {
      return NextResponse.json(
        { error: "Model JSON did not match schema", raw: modelJson, details: out.error.flatten() },
        { status: 502 }
      );
    }

    // Override numeric truth so your UI is always correct
    return NextResponse.json({
      ...out.data,
      S,
      violationMargin,
    });
  } catch (error: any) {
    console.error("Gemini API Error:", error);
    return NextResponse.json({ error: error?.message || "Unknown error processing request" }, { status: 500 });
  }
}
