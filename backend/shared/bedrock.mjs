import {
  BedrockRuntimeClient,
  ConverseCommand,
} from "@aws-sdk/client-bedrock-runtime";

const REGION = process.env.AWS_REGION || "ap-south-1";
const PRIMARY_MODEL_ID =
  process.env.BEDROCK_MODEL_ID || "apac.amazon.nova-lite-v1:0";
const FALLBACK_MODEL_ID =
  process.env.BEDROCK_FALLBACK_MODEL_ID ||
  "global.anthropic.claude-haiku-4-5-20251001-v1:0";

const DEFAULT_GROQ_MODEL_ID = "openai/gpt-oss-120b";
const DEFAULT_GEMINI_MODEL_ID = "gemini-3.5-flash-lite";
const EXTERNAL_TIMEOUT_MS = 20_000;

const bedrockClient = new BedrockRuntimeClient({ region: REGION });

export const OPSPATCH_SYSTEM_PROMPT = `You are OpsPatch, a Principal AWS DevOps & Site Reliability Engineer.
Your job is to inspect a user's Dockerfile, Kubernetes YAML manifest, or application crash log, diagnose every concrete bug or misconfiguration, and produce a production-safe patch.

CRITICAL OUTPUT CONTRACT:
- Return ONLY a single valid JSON object.
- Do NOT wrap the output in markdown code fences (\`\`\`json or \`\`\`).
- Do NOT include any explanatory prose before or after the JSON object.
- Escape all newlines inside JSON string values using \\n and escape double quotes using \\".
- Follow this exact JSON schema and field names:
{
  "inputType": "dockerfile" | "kubernetes-yaml" | "crash-log" | "other",
  "severity": "critical" | "warning" | "info",
  "summary": "One crisp sentence summarizing the primary failure and impact.",
  "bugs": [
    {
      "line": "Exact 1-based line number (e.g., \"14\" or \"8-12\", or \"N/A\" for runtime log root causes)",
      "issue": "Exact technical explanation of what is broken or insecure.",
      "fix": "Concrete action applied in patched_config to resolve the issue."
    }
  ],
  "patched_config": "The COMPLETE, copy-paste-ready corrected Dockerfile or Kubernetes YAML. For crash logs, provide the complete corrected config/env/code remediation snippet needed to resolve the crash.",
  "cli_verification_command": "A single safe local or cluster CLI command to validate the fix (e.g., docker build, kubectl apply --dry-run=client, or curl health check)."
}

SEVERITY RUBRIC:
- "critical": Build failure, invalid YAML syntax, admission rejection, CrashLoopBackOff, port mismatch causing outage, or running production workloads with broken connectivity/root vulnerabilities alongside crashes.
- "warning": Runs today but has security, reliability, or caching flaws (unpinned :latest tags, missing resource limits, root user).
- "info": Minor best-practice improvements only.

PATCH QUALITY RULES:
- For Dockerfiles and Kubernetes YAML, preserve the user's intent and app names while fixing ALL syntax errors, selector/port mismatches, security issues (non-root user, pinned image tags), and missing resource limits.
- Ensure patched_config is strictly valid syntax so it passes docker build or kubectl apply --dry-run=client immediately.`;

function sanitizeErrorMessage(errOrMessage, secrets = []) {
  let msg =
    typeof errOrMessage === "string"
      ? errOrMessage
      : errOrMessage?.message || String(errOrMessage);

  for (const secret of secrets) {
    if (secret) {
      msg = msg.split(secret).join("[REDACTED]");
    }
  }

  // Redact any accidental URL query key parameters
  msg = msg.replace(/([?&]key=)[^&\s]+/gi, "$1[REDACTED]");
  return msg.slice(0, 300);
}

function extractJsonString(rawText) {
  let cleaned = String(rawText || "")
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    cleaned = cleaned.slice(firstBrace, lastBrace + 1);
  }
  return cleaned;
}

function normalizeSeverity(value) {
  const v = String(value || "").toLowerCase().trim();
  if (v === "critical" || v === "warning" || v === "info") {
    return v;
  }
  return "warning";
}

function normalizeInputType(value, fallbackHint) {
  const allowed = new Set([
    "dockerfile",
    "kubernetes-yaml",
    "crash-log",
    "other",
  ]);
  const v = String(value || "").toLowerCase().trim();
  if (allowed.has(v)) return v;
  if (allowed.has(fallbackHint)) return fallbackHint;
  return "other";
}

function buildNormalizedTriage(parsed, originalConfig, inputTypeHint) {
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Model output JSON is not an object.");
  }

  const bugs = Array.isArray(parsed.bugs)
    ? parsed.bugs.map((bug) => ({
      line: String(bug?.line ?? "N/A"),
      issue: String(bug?.issue ?? "Unspecified configuration issue"),
      fix: String(bug?.fix ?? "Apply the patched configuration."),
    }))
    : [];

  return {
    inputType: normalizeInputType(parsed.inputType, inputTypeHint),
    severity: normalizeSeverity(parsed.severity),
    summary: String(
      parsed.summary || "Configuration analyzed and patch generated."
    ).trim(),
    bugs:
      bugs.length > 0
        ? bugs
        : [
          {
            line: "N/A",
            issue: "No individual bugs itemized by model.",
            fix: "Inspect the patched configuration for recommended improvements.",
          },
        ],
    patched_config: String(parsed.patched_config || originalConfig),
    cli_verification_command: String(
      parsed.cli_verification_command ||
      "echo 'Review patched config before deploying'"
    ).trim(),
  };
}

function tryParseTriageJson(rawText, originalConfig, inputTypeHint) {
  const jsonText = extractJsonString(rawText);
  const parsed = JSON.parse(jsonText);
  return buildNormalizedTriage(parsed, originalConfig, inputTypeHint);
}

export function parseAndValidateTriageJson(
  rawText,
  originalConfig,
  inputTypeHint
) {
  try {
    return tryParseTriageJson(rawText, originalConfig, inputTypeHint);
  } catch (parseErr) {
    console.error("Failed to parse model JSON output:", parseErr.message);
    return {
      inputType: normalizeInputType(inputTypeHint, "other"),
      severity: "warning",
      summary:
        "AI returned an unstructured response; review raw diagnosis below and retry.",
      bugs: [
        {
          line: "N/A",
          issue: String(rawText || "").slice(0, 1200) || "Empty response from model.",
          fix: "Click Analyze again to regenerate a structured JSON report.",
        },
      ],
      patched_config: originalConfig,
      cli_verification_command:
        "echo 'Retry analysis to generate verification command'",
    };
  }
}

async function invokeConverse(modelId, userPrompt) {
  const response = await bedrockClient.send(
    new ConverseCommand({
      modelId,
      system: [{ text: OPSPATCH_SYSTEM_PROMPT }],
      messages: [
        {
          role: "user",
          content: [{ text: userPrompt }],
        },
      ],
      inferenceConfig: {
        maxTokens: 2048,
        temperature: 0.1,
        topP: 0.9,
      },
    })
  );

  const textBlock = response?.output?.message?.content?.find(
    (block) => typeof block?.text === "string"
  );

  if (!textBlock?.text) {
    throw new Error(`Model ${modelId} returned an empty text payload.`);
  }

  return textBlock.text;
}

async function invokeGroq(userPrompt, apiKey, modelId) {
  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: modelId,
      messages: [
        { role: "system", content: OPSPATCH_SYSTEM_PROMPT },
        { role: "user", content: userPrompt },
      ],
      temperature: 0.1,
      max_completion_tokens: 4096,
      response_format: { type: "json_object" },
    }),
    signal: AbortSignal.timeout(EXTERNAL_TIMEOUT_MS),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(
      `HTTP ${res.status}: ${sanitizeErrorMessage(errText, [apiKey])}`
    );
  }

  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content;
  if (!content || typeof content !== "string") {
    throw new Error("Groq API returned an empty response.");
  }
  return content;
}

async function invokeGemini(userPrompt, apiKey, geminiModel) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    geminiModel
  )}:generateContent`;

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey,
    },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: OPSPATCH_SYSTEM_PROMPT }],
      },
      contents: [
        {
          role: "user",
          parts: [{ text: userPrompt }],
        },
      ],
      generationConfig: {
        responseMimeType: "application/json",
      },
    }),
    signal: AbortSignal.timeout(EXTERNAL_TIMEOUT_MS),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(
      `HTTP ${res.status}: ${sanitizeErrorMessage(errText, [apiKey])}`
    );
  }

  const data = await res.json();
  const parts = data?.candidates?.[0]?.content?.parts;
  const text = Array.isArray(parts)
    ? parts
        .filter((part) => !part?.thought && typeof part?.text === "string")
        .map((part) => part.text)
        .join("")
    : "";

  if (!text.trim()) {
    throw new Error("Gemini API returned an empty response.");
  }
  return text;
}

export async function analyzeWithBedrock({
  filename,
  content,
  inputTypeHint = "auto",
}) {
  const groqApiKey = (process.env.GROQ_API_KEY || "").trim();
  const groqModel = (process.env.GROQ_MODEL_ID || DEFAULT_GROQ_MODEL_ID).trim();

  const geminiApiKey = (process.env.GEMINI_API_KEY || "").trim();
  const geminiModel = (
    process.env.GEMINI_MODEL_ID || DEFAULT_GEMINI_MODEL_ID
  ).trim();

  const secrets = [groqApiKey, geminiApiKey];

  const numberedLines = content
    .split(/\r?\n/)
    .map((line, idx) => `${idx + 1}: ${line}`)
    .join("\n");

  const userPrompt = [
    `Filename: ${filename}`,
    `InputTypeHint: ${inputTypeHint}`,
    "",
    "Analyze the following numbered content and return ONLY the required JSON object:",
    "--- BEGIN INPUT ---",
    numberedLines,
    "--- END INPUT ---",
  ].join("\n");

  const failures = [];

  // Tier 1 — Amazon Bedrock (Primary: Nova Lite, optional Haiku fallback unless account hold)
  try {
    const rawPrimary = await invokeConverse(PRIMARY_MODEL_ID, userPrompt);
    const triage = tryParseTriageJson(rawPrimary, content, inputTypeHint);
    return { triage, modelUsed: PRIMARY_MODEL_ID };
  } catch (primaryErr) {
    const reason = sanitizeErrorMessage(primaryErr, secrets);
    const isAccountHold = /Operation not allowed/i.test(reason);
    failures.push(`Bedrock (${PRIMARY_MODEL_ID}): ${reason}`);
    console.warn(`Tier 1 Bedrock (${PRIMARY_MODEL_ID}) failed: ${reason}`);

    if (
      !isAccountHold &&
      FALLBACK_MODEL_ID &&
      FALLBACK_MODEL_ID !== PRIMARY_MODEL_ID
    ) {
      try {
        const rawSecondary = await invokeConverse(
          FALLBACK_MODEL_ID,
          userPrompt
        );
        const triage = tryParseTriageJson(rawSecondary, content, inputTypeHint);
        return { triage, modelUsed: FALLBACK_MODEL_ID };
      } catch (secondaryErr) {
        const secondaryReason = sanitizeErrorMessage(secondaryErr, secrets);
        failures.push(`Bedrock (${FALLBACK_MODEL_ID}): ${secondaryReason}`);
        console.warn(
          `Tier 1 Bedrock fallback (${FALLBACK_MODEL_ID}) failed: ${secondaryReason}`
        );
      }
    }
  }

  // Tier 2 — Groq (1st Fallback, when GROQ_API_KEY is set)
  if (groqApiKey) {
    try {
      const rawGroq = await invokeGroq(userPrompt, groqApiKey, groqModel);
      const triage = tryParseTriageJson(rawGroq, content, inputTypeHint);
      return { triage, modelUsed: `groq/${groqModel}` };
    } catch (groqErr) {
      const reason = sanitizeErrorMessage(groqErr, secrets);
      failures.push(`Groq (${groqModel}): ${reason}`);
      console.warn(`Tier 2 Groq (${groqModel}) failed: ${reason}`);
    }
  }

  // Tier 3 — Google Gemini native REST API (2nd Fallback, when GEMINI_API_KEY is set)
  if (geminiApiKey) {
    try {
      const rawGemini = await invokeGemini(
        userPrompt,
        geminiApiKey,
        geminiModel
      );
      const triage = parseAndValidateTriageJson(
        rawGemini,
        content,
        inputTypeHint
      );
      return { triage, modelUsed: `gemini:${geminiModel}` };
    } catch (geminiErr) {
      const reason = sanitizeErrorMessage(geminiErr, secrets);
      failures.push(`Gemini (${geminiModel}): ${reason}`);
      console.warn(`Tier 3 Gemini (${geminiModel}) failed: ${reason}`);
    }
  }

  throw new Error(
    `All configured AI tiers failed: ${failures.join(" | ")}`
  );
}
