/**
 * Doctor Handwriting to Text Agent
 *
 * Model tier strategy:
 *   Tier 0 — Microsoft TrOCR (HuggingFace Inference API, free tier available)
 *             Excellent for printed + semi-structured handwriting
 *   Tier 1 — Google Gemini 1.5 Flash (cheap, strong multilingual vision)
 *   Tier 2 — Claude claude-sonnet-4-6 (best structured clinical note extraction)
 *
 * Fallback: Return raw_text = "[Handwriting unclear — doctor review required]"
 *
 * Student project tip:
 *   HuggingFace free tier: 30,000 chars/month — enough for dev + demo.
 *   Sign up at huggingface.co/inference-api.
 *
 * Open-source alternatives (self-hosted, completely free):
 *   - microsoft/trocr-large-handwritten  (HuggingFace)
 *   - PaddleOCR (paddle-ocr npm)
 *   - EasyOCR (Python microservice)
 */

import Bull              from 'bull';
import { redisQueue }    from '../../db/redis.js';
import { withRetry }     from '../shared/retryPolicy.js';
import { query }         from '../../db/pool.js';
import { logger }        from '../../utils/logger.js';
import { env }           from '../../config/env.js';
import { downloadFromS3 } from '../../storage/s3Client.js';

export const handwritingQueue = new Bull('handwriting', { createClient: () => redisQueue });

const HW_SCHEMA = `{
  "rawTranscript":  string,
  "structuredNotes": {
    "chiefComplaint": string|null,
    "history":        string|null,
    "examination":    string|null,
    "diagnosis":      string|null,
    "plan":           string|null,
    "prescription":   string|null,
    "followUp":       string|null
  },
  "language":   string,
  "confidence": number
}`;

const HW_SYSTEM = `You are a specialist in reading Indian doctor handwriting.
Convert this handwritten doctor note into clean structured text.
Return ONLY raw JSON matching this schema — no markdown:
${HW_SCHEMA}

Rules:
- Preserve all medical abbreviations (c/o, h/o, k/c/o, O/E, Rx etc.)
- Identify sections even if not explicitly labelled
- language: ISO 639-1 code (en/hi/ta/te/kn/ml/mr/gu/bn/pa)
- confidence: 0.0–1.0 (1.0 = perfectly legible)`;

// ── Tier 0: HuggingFace TrOCR ────────────────────────────────
async function runTrOCR(imageBuffer, mimeType) {
  if (!env.HUGGINGFACE_API_KEY) return null;

  const start = Date.now();
  const resp  = await fetch(
    'https://api-inference.huggingface.co/models/microsoft/trocr-large-handwritten',
    {
      method:  'POST',
      headers: {
        Authorization:  `Bearer ${env.HUGGINGFACE_API_KEY}`,
        'Content-Type': mimeType,
      },
      body: imageBuffer,
    }
  );

  if (!resp.ok) throw new Error(`TrOCR HTTP ${resp.status}`);
  const data = await resp.json();

  // HuggingFace returns [{ generated_text: "..." }]
  const rawTranscript = Array.isArray(data)
    ? data[0]?.generated_text ?? ''
    : data?.generated_text ?? '';

  if (!rawTranscript || rawTranscript.length < 10) return null;

  // TrOCR gives us raw text — wrap in our schema
  return {
    source:          'trocr-hf',
    rawTranscript,
    structuredNotes: parseHandwrittenSections(rawTranscript),
    language:        'en',
    confidence:      0.70, // TrOCR does not return confidence — use conservative estimate
    latencyMs:       Date.now() - start,
  };
}

// ── Tier 1: Gemini 1.5 Flash ──────────────────────────────────
async function runGeminiHandwriting(imageBuffer, mimeType) {
  if (!env.GEMINI_API_KEY) return null;

  const { GoogleGenerativeAI } = await import('@google/generative-ai');
  const genAI = new GoogleGenerativeAI(env.GEMINI_API_KEY);
  const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });

  const start  = Date.now();
  const result = await model.generateContent([
    { inlineData: { data: imageBuffer.toString('base64'), mimeType } },
    HW_SYSTEM,
  ]);

  const text   = result.response.text();
  const clean  = text.replace(/```json|```/g, '').trim();
  const parsed = JSON.parse(clean);

  return { source: 'gemini-flash', ...parsed, latencyMs: Date.now() - start };
}

// ── Tier 2: Claude Sonnet ─────────────────────────────────────
async function runClaudeSonnet(imageBuffer, mimeType) {
  if (!env.ANTHROPIC_API_KEY) return null;

  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });

  const start = Date.now();
  const msg   = await client.messages.create({
    model:      'claude-sonnet-4-6',
    max_tokens: 1024,
    messages: [{
      role:    'user',
      content: [
        {
          type:   'image',
          source: { type: 'base64', media_type: mimeType, data: imageBuffer.toString('base64') },
        },
        { type: 'text', text: HW_SYSTEM },
      ],
    }],
  });

  const text   = msg.content[0].text;
  const clean  = text.replace(/```json|```/g, '').trim();
  const parsed = JSON.parse(clean);

  return {
    source:          'claude-sonnet',
    ...parsed,
    promptTokens:    msg.usage.input_tokens,
    completionTokens:msg.usage.output_tokens,
    latencyMs:       Date.now() - start,
  };
}

// ── Main job processor ────────────────────────────────────────
async function processHandwritingJob(job) {
  const { prescriptionId, s3Key, mimeType, patientId } = job.data;
  logger.info({ prescriptionId, attempt: job.attemptsMade + 1 }, 'Handwriting job started');

  let imageBuffer;
  try {
    imageBuffer = await downloadFromS3(s3Key);
  } catch {
    imageBuffer = Buffer.alloc(0);
  }

  let result = null;
  const THRESHOLD = 0.72;

  // Tier 0
  try {
    result = await runTrOCR(imageBuffer, mimeType);
    if (result && result.confidence < THRESHOLD) result = null;
  } catch (err) { logger.warn({ err }, 'TrOCR failed — escalating'); }

  // Tier 1
  if (!result) {
    try {
      result = await runGeminiHandwriting(imageBuffer, mimeType);
      if (result && result.confidence < THRESHOLD) result = null;
    } catch (err) { logger.warn({ err }, 'Gemini handwriting failed — escalating'); }
  }

  // Tier 2
  if (!result) {
    try {
      result = await runClaudeSonnet(imageBuffer, mimeType);
    } catch (err) { logger.warn({ err }, 'Claude Sonnet failed — using fallback'); }
  }

  // Fallback
  if (!result) {
    result = {
      source:         'fallback',
      rawTranscript:  '[Handwriting unclear — doctor review required]',
      structuredNotes:{},
      language:       'en',
      confidence:     0.0,
      requiresReview: true,
    };
  }

  const jobId = `handwriting:${prescriptionId}`;
  await query(
    `INSERT INTO ai_results
       (prescription_id, result_type, output, confidence_score,
        model_name, model_version, prompt_tokens, completion_tokens,
        latency_ms, job_id, attempt_number)
     VALUES ($1,'transcript',$2,$3,$4,'1.0',$5,$6,$7,$8,$9)
     ON CONFLICT (job_id) DO UPDATE
       SET output = EXCLUDED.output, model_name = EXCLUDED.model_name`,
    [
      prescriptionId,
      JSON.stringify(result),
      result.confidence,
      result.source,
      result.promptTokens    ?? null,
      result.completionTokens ?? null,
      result.latencyMs        ?? null,
      jobId,
      job.attemptsMade + 1,
    ],
    { write: true }
  );

  await query(
    `UPDATE prescriptions SET scan_status = $1::scan_status, scan_completed_at = NOW() WHERE id = $2`,
    [result.requiresReview ? 'failed' : 'complete', prescriptionId],
    { write: true }
  );

  logger.info({ prescriptionId, source: result.source, confidence: result.confidence }, 'Handwriting job complete');
  return { prescriptionId, source: result.source };
}

// ── Section parser for TrOCR raw output ──────────────────────
function parseHandwrittenSections(text) {
  const sections = {
    chiefComplaint: null, history: null, examination: null,
    diagnosis: null, plan: null, prescription: null, followUp: null,
  };

  const patterns = {
    chiefComplaint: /c\/o[:\s]+(.+?)(?=\n[A-Z]|h\/o|$)/i,
    history:        /h\/o[:\s]+(.+?)(?=\n[A-Z]|O\/E|$)/i,
    examination:    /O\/E[:\s]+(.+?)(?=\n[A-Z]|Dx|Rx|$)/i,
    diagnosis:      /(?:Dx|diagnosis)[:\s]+(.+?)(?=\n[A-Z]|Rx|plan|$)/i,
    prescription:   /Rx[:\s]+(.+?)(?=\n[A-Z]|follow|$)/is,
    followUp:       /follow.?up[:\s]+(.+?)(?=\n[A-Z]|$)/i,
  };

  for (const [key, re] of Object.entries(patterns)) {
    const match = text.match(re);
    if (match) sections[key] = match[1].trim();
  }

  return sections;
}

handwritingQueue.process('handwriting', 1, withRetry(processHandwritingJob));
handwritingQueue.on('failed', (job, err) => {
  logger.error({ prescriptionId: job.data.prescriptionId, err }, 'Handwriting job failed');
});

logger.info('Handwriting worker registered (tiers: trocr-hf → gemini-flash → claude-sonnet)');
