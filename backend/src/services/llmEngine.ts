import { z } from 'zod';
import type { AppEnv } from '../config/env.js';
import { BANKING_SCHEMA_CATALOG } from '../db/schema.js';

const llmPlanSchema = z.object({
  valid: z.boolean(),
  rejectionMessage: z.string().nullish(),
  sql: z.string().nullish(),
  title: z.string().nullish(),
  summaryIntro: z.string().nullish(),
  chartType: z
    .enum(['bar', 'line', 'none'])
    .nullish()
    .transform((v) => v ?? 'bar'),
  xKey: z.string().nullish(),
  yKeys: z
    .array(z.string())
    .nullish()
    .transform((v) => v ?? []),
  valueFormat: z
    .enum(['number', 'currency', 'percent', 'text'])
    .nullish()
    .transform((v) => v ?? 'number'),
  followUpSuggestions: z
    .array(z.string())
    .max(4)
    .nullish()
    .transform((v) => v ?? [])
});

export type LlmQueryPlan = z.infer<typeof llmPlanSchema>;

function buildSystemPrompt(): string {
  const schemaSummary = BANKING_SCHEMA_CATALOG.map((table) => {
    const cols = table.columns
      .map((c) => {
        const examples = c.exampleValues ? ` (e.g. ${c.exampleValues.join(', ')})` : '';
        return `  - ${c.name} (${c.type}): ${c.description}${examples}`;
      })
      .join('\n');
    return `Table "${table.name}": ${table.description}\n${cols}`;
  }).join('\n\n');

  return `You are a senior banking data analyst converting natural-language business questions into safe, read-only ANSI SQL queries compatible with BOTH SQLite and PostgreSQL.

Available database schema:
${schemaSummary}

Strict rules:
1. Return ONLY a JSON object matching:
   {
     "valid": boolean,
     "rejectionMessage": string (only when valid is false),
     "sql": string (single read-only SELECT statement using ONLY the 4 tables above),
     "title": string (short analytical title),
     "summaryIntro": string (one concise sentence describing what the query measures),
     "chartType": "bar" | "line" | "none",
     "xKey": string (exact SELECT column alias for x-axis),
     "yKeys": string[] (1-4 exact SELECT numeric column aliases for chart series),
     "valueFormat": "number" | "currency" | "percent",
     "followUpSuggestions": string[] (2-3 relevant follow-up questions)
   }
2. NEVER generate INSERT, UPDATE, DELETE, DROP, ALTER, PRAGMA, comments, or multiple statements.
3. Use application_month / transaction_month (YYYY-MM strings) for monthly grouping so SQL works identically on SQLite and PostgreSQL.
4. For percentages, use ROUND(CAST(100.0 * numerator / NULLIF(denominator, 0) AS NUMERIC), 2).
5. If the user's question is unrelated to banking data or asks for destructive actions, set "valid": false and provide a helpful "rejectionMessage".`;
}

export function parseJsonResponse(content: string): LlmQueryPlan {
  const cleaned = content
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  const raw: unknown = JSON.parse(cleaned);
  return llmPlanSchema.parse(raw);
}

export async function generatePlanWithOpenAi(
  question: string,
  appEnv: AppEnv
): Promise<LlmQueryPlan> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);

  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${appEnv.OPENAI_API_KEY}`
      },
      body: JSON.stringify({
        model: appEnv.OPENAI_MODEL,
        temperature: 0,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: buildSystemPrompt() },
          { role: 'user', content: question }
        ]
      }),
      signal: controller.signal
    });

    if (!response.ok) {
      throw new Error(`OpenAI API returned HTTP ${response.status}`);
    }

    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = payload.choices?.[0]?.message?.content;
    if (!content) {
      throw new Error('OpenAI API returned empty content.');
    }

    return parseJsonResponse(content);
  } finally {
    clearTimeout(timer);
  }
}

export async function generatePlanWithGemini(
  question: string,
  appEnv: AppEnv
): Promise<LlmQueryPlan> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      appEnv.GEMINI_MODEL
    )}:generateContent?key=${encodeURIComponent(appEnv.GEMINI_API_KEY)}`;

    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: buildSystemPrompt() }]
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: question }]
          }
        ],
        generationConfig: {
          temperature: 0,
          responseMimeType: 'application/json'
        }
      }),
      signal: controller.signal
    });

    if (!response.ok) {
      const errSnippet = (await response.text().catch(() => '')).slice(0, 200);
      throw new Error(`Gemini API returned HTTP ${response.status}${errSnippet ? `: ${errSnippet}` : ''}`);
    }

    const payload = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const content = payload.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!content) {
      throw new Error('Gemini API returned empty content.');
    }

    return parseJsonResponse(content);
  } finally {
    clearTimeout(timer);
  }
}

export function resolveActiveAiProvider(
  appEnv: AppEnv
): 'openai' | 'gemini' | 'deterministic' {
  if (appEnv.AI_PROVIDER === 'deterministic') {
    return 'deterministic';
  }
  if (appEnv.AI_PROVIDER === 'openai' && appEnv.OPENAI_API_KEY) {
    return 'openai';
  }
  if (appEnv.AI_PROVIDER === 'gemini' && appEnv.GEMINI_API_KEY) {
    return 'gemini';
  }
  if (appEnv.AI_PROVIDER === 'auto') {
    if (appEnv.OPENAI_API_KEY) {
      return 'openai';
    }
    if (appEnv.GEMINI_API_KEY) {
      return 'gemini';
    }
  }
  return 'deterministic';
}
