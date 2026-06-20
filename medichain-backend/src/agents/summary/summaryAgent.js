/**
 * Treatment Summary Generator Agent
 *
 * Builds an intelligent clinical summary from all record_versions for a patient.
 *
 * Model tier strategy:
 *   Tier 0 — Llama 3.1 8B (local via Ollama — completely FREE)
 *             Excellent for summarisation, handles clinical text well
 *             Setup: ollama pull llama3.1:8b  (4.7GB)
 *             API: http://localhost:11434 (OpenAI-compatible endpoint)
 *
 *   Tier 1 — Google Gemini 1.5 Flash (~$0.000075/1K tokens — ultra cheap)
 *             128K context window handles very long treatment histories
 *
 *   Tier 2 — Claude claude-sonnet-4-6 (~$0.003/1K tokens — clinical quality)
 *             Best at structured medical reasoning and flag extraction
 *
 * Long history strategy: MapReduce chunking
 *   If token count > MAX_TOKENS_PER_CALL:
 *   1. Split versions into time-window chunks (e.g. 6 months each)
 *   2. Summarise each chunk independently (map phase)
 *   3. Summarise the chunk summaries (reduce phase)
 *   This keeps cost linear rather than quadratic for long histories.
 *
 * Student project tip:
 *   Install Ollama (https://ollama.ai) and run Llama 3 locally.
 *   It's completely free and handles summaries very well.
 *   Only pay for API tiers when demo-ing to stakeholders.
 */

import { summaryQueue }  from '../shared/agentQueue.js';
import { withRetry }     from '../shared/retryPolicy.js';
import { query }         from '../../db/pool.js';
import { logger }        from '../../utils/logger.js';
import { env }           from '../../config/env.js';

// Token budget constants
const MAX_TOKENS_PER_CALL = 6000;   // ~24KB of text
const TOKENS_PER_VERSION  = 300;    // rough estimate per version
const MAX_VERSIONS_DIRECT = Math.floor(MAX_TOKENS_PER_CALL / TOKENS_PER_VERSION); // ~20

// ── Summary output schema ─────────────────────────────────────
const SUMMARY_SCHEMA = `{
  "summary":            string,
  "keyDiagnoses":       string[],
  "currentMedications": [{ "name": string, "dosage": string, "frequency": string }],
  "resolvedConditions": string[],
  "flags": [
    { "type": string, "description": string, "severity": "low"|"medium"|"high" }
  ],
  "allergyMentions":    string[],
  "lastVisitDate":      string|null,
  "totalVisits":        number,
  "treatmentDuration":  string|null,
  "recommendedFollowUp":string|null
}`;

const SUMMARY_SYSTEM = `You are a clinical documentation specialist summarising a patient's treatment history.
Create a concise, accurate medical summary for healthcare providers.
Return ONLY raw JSON — no markdown, no explanation:
${SUMMARY_SCHEMA}

Rules:
- summary: 2–4 sentences, clinical language, present tense for ongoing conditions
- keyDiagnoses: primary conditions only, most recent first
- currentMedications: only active prescriptions from the latest visit
- flags: include drug interactions, missed follow-ups, worsening trends, abnormal vitals
- allergyMentions: any allergy mentioned in any version
- treatmentDuration: e.g. "6 months", "2 years"
- Never invent information — if uncertain, omit the field`;

// ── Tier 0: Ollama (Llama 3.1 8B local) ──────────────────────
async function runOllamaLocal(prompt) {
  const ollamaUrl = env.OLLAMA_URL ?? 'http://localhost:11434';
  const start = Date.now();

  const resp = await fetch(`${ollamaUrl}/api/chat`, {
    method:  'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model:    'llama3.1:8b',
      stream:   false,
      messages: [
        { role: 'system',  content: SUMMARY_SYSTEM },
        { role: 'user',    content: prompt },
      ],
      options: { temperature: 0.1 }, // low temp for factual output
    }),
    signal: AbortSignal.timeout(25_000), // 25s local model timeout
  });

  if (!resp.ok) throw new Error(`Ollama HTTP ${resp.status}`);
  const data = await resp.json();
  const text = data.message?.content ?? '';
  const clean = text.replace(/```json|```/g, '').trim();

  return {
    source:   'ollama-llama3',
    parsed:   JSON.parse(clean),
    latencyMs: Date.now() - start,
  };
}

// ── Tier 1: Gemini 1.5 Flash (128K context) ──────────────────
async function runGeminiSummary(prompt) {
  if (!env.GEMINI_API_KEY) return null;

  const { GoogleGenerativeAI } = await import('@google/generative-ai');
  const genAI = new GoogleGenerativeAI(env.GEMINI_API_KEY);
  const model = genAI.getGenerativeModel({
    model: 'gemini-1.5-flash',
    generationConfig: { temperature: 0.1, maxOutputTokens: 1024 },
  });

  const start  = Date.now();
  const result = await model.generateContent(`${SUMMARY_SYSTEM}\n\n${prompt}`);
  const text   = result.response.text();
  const clean  = text.replace(/```json|```/g, '').trim();

  return {
    source:    'gemini-flash',
    parsed:    JSON.parse(clean),
    latencyMs: Date.now() - start,
  };
}

// ── Tier 2: Claude Sonnet ─────────────────────────────────────
async function runClaudeSummary(prompt) {
  if (!env.ANTHROPIC_API_KEY) return null;

  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });

  const start = Date.now();
  const msg   = await client.messages.create({
    model:      'claude-sonnet-4-6',
    max_tokens: 1024,
    system:     SUMMARY_SYSTEM,
    messages:   [{ role: 'user', content: prompt }],
  });

  const text  = msg.content[0].text;
  const clean = text.replace(/```json|```/g, '').trim();

  return {
    source:          'claude-sonnet',
    parsed:          JSON.parse(clean),
    promptTokens:    msg.usage.input_tokens,
    completionTokens:msg.usage.output_tokens,
    latencyMs:       Date.now() - start,
  };
}

// ── Call with tier fallback ───────────────────────────────────
async function callWithFallback(prompt) {
  // Tier 0: Ollama local
  try {
    return await runOllamaLocal(prompt);
  } catch (err) {
    logger.debug({ err: err.message }, 'Ollama unavailable — trying Gemini');
  }

  // Tier 1: Gemini Flash
  try {
    const r = await runGeminiSummary(prompt);
    if (r) return r;
  } catch (err) {
    logger.warn({ err: err.message }, 'Gemini failed — trying Claude');
  }

  // Tier 2: Claude Sonnet
  const r = await runClaudeSummary(prompt);
  if (r) return r;

  throw new Error('All summary model tiers failed');
}

// ── Build version history prompt ─────────────────────────────
function buildPrompt(versions) {
  const lines = versions.map((v, i) => {
    const date = new Date(v.created_at).toLocaleDateString('en-IN');
    const meds = (v.data?.medications ?? [])
      .map((m) => `${m.name} ${m.dosage} ${m.frequency}`)
      .join(', ');
    return [
      `--- Visit ${i + 1} [${v.visit_type ?? 'follow_up'}] on ${date} ---`,
      `Diagnosis: ${v.data?.diagnosis ?? 'not recorded'}`,
      `Symptoms:  ${(v.data?.symptoms ?? []).join(', ') || 'none'}`,
      `Meds:      ${meds || 'none'}`,
      `BP: ${v.data?.vitals?.bloodPressure ?? 'N/A'}  HR: ${v.data?.vitals?.heartRate ?? 'N/A'}`,
      `Notes: ${v.data?.notes ?? ''}`,
    ].join('\n');
  });
  return `Patient treatment history (${versions.length} visits):\n\n${lines.join('\n\n')}`;
}

// ── MapReduce for long histories ──────────────────────────────
async function mapReduceSummary(versions) {
  const CHUNK_SIZE = MAX_VERSIONS_DIRECT;
  const chunks = [];
  for (let i = 0; i < versions.length; i += CHUNK_SIZE) {
    chunks.push(versions.slice(i, i + CHUNK_SIZE));
  }

  logger.info({ chunks: chunks.length, totalVersions: versions.length }, 'Using MapReduce chunking');

  // Map: summarise each chunk
  const chunkSummaries = await Promise.all(
    chunks.map(async (chunk, i) => {
      const prompt = buildPrompt(chunk);
      const result = await callWithFallback(prompt);
      return `Period ${i + 1} (${chunk.length} visits):\n${result.parsed.summary}`;
    })
  );

  // Reduce: summarise the chunk summaries
  const reducePrompt = `Combine these period summaries into a single comprehensive patient summary:\n\n${chunkSummaries.join('\n\n---\n\n')}`;
  return callWithFallback(reducePrompt);
}

// ── Cost estimator ────────────────────────────────────────────
function estimateCost(versions, source) {
  const tokenCount  = versions.length * TOKENS_PER_VERSION;
  const costPer1k   = { 'ollama-llama3': 0, 'gemini-flash': 0.000075, 'claude-sonnet': 0.003 };
  const rate        = costPer1k[source] ?? 0.001;
  return (tokenCount / 1000) * rate;
}

// ── Main job processor ────────────────────────────────────────
async function processSummaryJob(job) {
  const { recordId, patientId, versionNumber } = job.data;
  logger.info({ recordId, versionNumber, attempt: job.attemptsMade + 1 }, 'Summary job started');

  // Load all committed versions oldest-first
  const { rows: versions } = await query(
    `SELECT rv.id, rv.version_number, rv.visit_type, rv.data, rv.created_at
     FROM   record_versions rv
     JOIN   medical_records mr ON mr.id = rv.record_id
     WHERE  mr.id       = $1
       AND  rv.is_draft = FALSE
     ORDER  BY rv.version_number ASC
     LIMIT  200`,
    [recordId]
  );

  if (!versions.length) {
    logger.warn({ recordId }, 'No versions found — skipping summary');
    return;
  }

  let result;
  const estimatedTokens = versions.length * TOKENS_PER_VERSION;

  if (estimatedTokens > MAX_TOKENS_PER_CALL) {
    result = await mapReduceSummary(versions);
  } else {
    result = await callWithFallback(buildPrompt(versions));
  }

  const estCost = estimateCost(versions, result.source);
  logger.info({ recordId, source: result.source, estCost: `$${estCost.toFixed(6)}` }, 'Summary generated');

  const jobId = `summary:${recordId}:v${versionNumber}`;
  await query(
    `INSERT INTO ai_results
       (record_id, result_type, output, confidence_score,
        model_name, model_version, prompt_tokens, completion_tokens,
        latency_ms, job_id, attempt_number)
     VALUES ($1,'summary',$2,0.88,$3,'1.0',$4,$5,$6,$7,$8)
     ON CONFLICT (job_id) DO UPDATE
       SET output    = EXCLUDED.output,
           model_name = EXCLUDED.model_name`,
    [
      recordId,
      JSON.stringify(result.parsed),
      result.source,
      result.promptTokens    ?? null,
      result.completionTokens ?? null,
      result.latencyMs        ?? null,
      jobId,
      job.attemptsMade + 1,
    ],
    { write: true }
  );

  // Notify patient their summary is ready
  const { notifyUser } = await import('../../domains/notifications/notifications.service.js');
  await notifyUser(patientId, {
    type:    'ai_complete',
    title:   'Treatment summary updated',
    body:    `Your treatment summary has been updated based on ${versions.length} visits.`,
    payload: { recordId, flags: result.parsed.flags?.length ?? 0 },
  });

  return {
    recordId,
    source:     result.source,
    versions:   versions.length,
    flags:      result.parsed.flags?.length ?? 0,
    estimatedCost: estCost,
  };
}

summaryQueue.process('summary', 1, withRetry(processSummaryJob));
summaryQueue.on('failed', (job, err) => {
  logger.error({ recordId: job.data.recordId, err }, 'Summary job failed after all retries');
});

logger.info('Summary worker registered (tiers: ollama-llama3 → gemini-flash → claude-sonnet, MapReduce for long histories)');
