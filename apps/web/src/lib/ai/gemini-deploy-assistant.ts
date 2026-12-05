import { z } from 'zod';

export const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash-lite';

export const aiDiagnosisSchema = z.object({
  summary: z.string().min(1),
  rootCause: z.string().min(1),
  affectedFiles: z.array(z.string()).default([]),
  suggestedFixes: z.array(z.string()).min(1),
  preventionTip: z.string().optional(),
});

export type AiDeploymentDiagnosis = z.infer<typeof aiDiagnosisSchema>;

const SECRET_PATTERNS: Array<[RegExp, string]> = [
  [
    /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
    '[REDACTED_PRIVATE_KEY]',
  ],
  [/\bAIza[0-9A-Za-z_-]{20,}\b/g, '[REDACTED_FIREBASE_KEY]'],
  [/\b(ghp|gho|ghu|ghs|ghr)_[0-9A-Za-z]{20,}\b/g, '[REDACTED_GITHUB_TOKEN]'],
  [/\bgithub_pat_[0-9A-Za-z_]{20,}\b/g, '[REDACTED_GITHUB_TOKEN]'],
  [/\bAKIA[0-9A-Z]{16}\b/g, '[REDACTED_AWS_KEY]'],
  [/\b(sk|pk)_(live|test)_[0-9A-Za-z]{16,}\b/g, '[REDACTED_STRIPE_KEY]'],
  [/\brzp_(live|test)_[0-9A-Za-z]{10,}\b/g, '[REDACTED_RAZORPAY_KEY]'],
  [/\bBearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED_TOKEN]'],
  [/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, '[REDACTED_JWT]'],
  [
    /\b([A-Z0-9_]*(?:KEY|SECRET|TOKEN|PASSWORD|PASS|CREDENTIAL)[A-Z0-9_]*)\s*=\s*([^\s'"]+|'[^']*'|"[^"]*")/gi,
    '$1=[REDACTED]',
  ],
  [/[A-Za-z]:\\Users\\[^\s\\]+/g, '[USER_PATH]'],
  [/\/Users\/[^\s/]+/g, '[USER_PATH]'],
];

/** Redacts potential credentials, tokens, private keys, and local user paths before LLM calls. */
export function sanitizeLogTextForAi(rawText: string): string {
  let clean = rawText;
  for (const [pattern, replacement] of SECRET_PATTERNS) {
    clean = clean.replace(pattern, replacement);
  }
  return clean.slice(0, 6000);
}

export function buildDeploymentDiagnosisPrompt(params: {
  projectName: string;
  framework: string;
  sourceType: string;
  errorMessage: string | null;
  logs: Array<{ ts: string; level: string; message: string }>;
}): string {
  const sanitizedError = sanitizeLogTextForAi(params.errorMessage ?? 'Unknown error');
  const sanitizedLogs = params.logs
    .slice(-30)
    .map((entry) => `[${entry.level.toUpperCase()}] ${sanitizeLogTextForAi(entry.message)}`)
    .join('\n');

  return [
    'You are the CloudNest Deployment Assistant.',
    'Analyze this failed static-site deployment log and return ONLY JSON matching:',
    '{"summary": string, "rootCause": string, "affectedFiles": string[], "suggestedFixes": string[], "preventionTip": string}',
    '',
    `Project: ${sanitizeLogTextForAi(params.projectName)}`,
    `Framework: ${params.framework}`,
    `Source Type: ${params.sourceType}`,
    `Failure Message: ${sanitizedError}`,
    '',
    'Deployment Logs:',
    sanitizedLogs || '(No logs recorded)',
  ].join('\n');
}

export async function analyzeFailedDeploymentWithGemini(params: {
  apiKey: string;
  model?: string;
  projectName: string;
  framework: string;
  sourceType: string;
  errorMessage: string | null;
  logs: Array<{ ts: string; level: string; message: string }>;
}): Promise<{ model: string; diagnosis: AiDeploymentDiagnosis }> {
  const model = params.model?.trim() || DEFAULT_GEMINI_MODEL;
  const prompt = buildDeploymentDiagnosisPrompt(params);
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': params.apiKey,
    },
    body: JSON.stringify({
      contents: [
        {
          role: 'user',
          parts: [{ text: prompt }],
        },
      ],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 700,
        responseMimeType: 'application/json',
      },
    }),
    signal: AbortSignal.timeout(20_000),
  });

  const rawBody = (await response.json().catch(() => null)) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    error?: { message?: string };
  } | null;

  if (!response.ok) {
    const errMsg =
      rawBody?.error?.message ?? `Gemini API request failed (HTTP ${response.status}).`;
    throw new Error(errMsg);
  }

  const rawText = rawBody?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  if (!rawText) {
    throw new Error('Gemini API returned an empty diagnosis response.');
  }

  try {
    const cleanedJson = rawText
      .replace(/^```json\s*/i, '')
      .replace(/```$/i, '')
      .trim();
    const parsedJson = JSON.parse(cleanedJson) as unknown;
    const diagnosis = aiDiagnosisSchema.parse(parsedJson);
    return { model, diagnosis };
  } catch {
    return {
      model,
      diagnosis: {
        summary: 'AI analysis completed',
        rootCause: rawText.slice(0, 500),
        affectedFiles: [],
        suggestedFixes: [
          'Review the deployment log error above, fix the missing or invalid files, and click Redeploy.',
        ],
      },
    };
  }
}
