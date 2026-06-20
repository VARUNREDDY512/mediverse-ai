/**
 * Prescription OCR Agent
 *
 * Model tier strategy (cheapest-first):
 *   Tier 0 — Tesseract.js (local, FREE, good for printed text)
 *   Tier 1 — Google Gemini 1.5 Flash (API, ~$0.000075/1K tokens, excellent vision)
 *   Tier 2 — GPT-4o Vision (API, ~$0.005/1K tokens, best for messy handwriting)
 *
 * Fallback: If all tiers fail → store raw image path + flag for manual review.
 *
 * For student project: Tier 0 handles 80% of printed prescriptions for free.
 * Only escalate to Tier 1/2 when confidence < 0.75.
 */

import Tesseract       from 'tesseract.js';
import { ocrQueue }    from '../shared/agentQueue.js';
import { withRetry }   from '../shared/retryPolicy.js';
import { query }       from '../../db/pool.js';
import { logger }      from '../../utils/logger.js';
import { env }         from '../../config/env.js';
import { downloadFromS3, uploadToS3 } from '../../storage/s3Client.js';

// ── Structured output schema ──────────────────────────────────
const OCR_SCHEMA = `{
  "medications": [
    { "name": string, "dosage": string, "frequency": string, "duration": string|null, "instructions": string|null }
  ],
  "doctorName":      string|null,
  "doctorLicense":   string|null,
  "patientName":     string|null,
  "prescriptionDate":string|null,
  "clinicName":      string|null,
  "rawText":         string,
  "confidence":      number  // 0.0–1.0 your own estimate of extraction quality
}`;

const OCR_SYSTEM = `You are a medical prescription OCR specialist for Indian healthcare.
Extract ALL information from this prescription image.
Return ONLY raw JSON matching this exact schema — no markdown, no explanation:
${OCR_SCHEMA}

Rules:
- Medication names: use generic name where possible (e.g. "Paracetamol" not "Dolo 650")
- Dosage: include unit (mg, ml, mcg)
- Frequency: standardise to OD/BD/TDS/QID/SOS/PRN
- If a field is unclear, set it to null rather than guessing
- confidence: 1.0 = perfectly clear printed text, 0.5 = barely legible handwriting`;

// ── Tier 0: Tesseract.js local OCR ───────────────────────────
async function runTesseract(imageBuffer) {
  const start = Date.now();
  const { data } = await Tesseract.recognize(imageBuffer, 'eng+hin', {
    logger: () => {}, // suppress progress logs
  });

  const rawText = data.text.trim();
  const confidence = data.confidence / 100; // Tesseract returns 0–100

  if (!rawText || confidence < 0.6) {
    return null; // not good enough — escalate
  }

  // Parse medication-like lines from raw text
  const medications = parseMedicationsFromText(rawText);

  return {
    source:    'tesseract',
    rawText,
    medications,
    confidence,
    latencyMs: Date.now() - start,
  };
}

// ── Tier 1: Gemini 1.5 Flash (cheap + good vision) ───────────
async function runGeminiFlash(imageBuffer, mimeType) {
  const { GoogleGenerativeAI } = await import('@google/generative-ai');
  const genAI = new GoogleGenerativeAI(env.GEMINI_API_KEY);
  const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });

  const start  = Date.now();
  const result = await model.generateContent([
    { inlineData: { data: imageBuffer.toString('base64'), mimeType } },
    OCR_SYSTEM,
  ]);

  const text  = result.response.text();
  const clean = text.replace(/```json|```/g, '').trim();
  const parsed = JSON.parse(clean);

  return {
    source:    'gemini-flash',
    ...parsed,
    latencyMs: Date.now() - start,
  };
}

// ── Tier 2: GPT-4o Vision (best quality, highest cost) ───────
async function runGPT4oVision(imageBuffer, mimeType) {
  const { default: OpenAI } = await import('openai');
  const openai = new OpenAI({ apiKey: env.OPENAI_API_KEY });

  const start  = Date.now();
  const resp   = await openai.chat.completions.create({
    model:      'gpt-4o',
    max_tokens: 1024,
    messages: [{
      role:    'user',
      content: [
        { type: 'text',      text: OCR_SYSTEM },
        { type: 'image_url', image_url: {
          url:    `data:${mimeType};base64,${imageBuffer.toString('base64')}`,
          detail: 'high',
        }},
      ],
    }],
  });

  const text   = resp.choices[0].message.content;
  const clean  = text.replace(/```json|```/g, '').trim();
  const parsed = JSON.parse(clean);

  return {
    source:          'gpt-4o',
    ...parsed,
    promptTokens:    resp.usage.prompt_tokens,
    completionTokens:resp.usage.completion_tokens,
    latencyMs:       Date.now() - start,
  };
}

// ── Fallback: store raw text for manual review ────────────────
function buildFallbackResult(rawText) {
  return {
    source:       'fallback',
    medications:  [],
    rawText:      rawText ?? '[OCR failed — manual review required]',
    confidence:   0.0,
    requiresManualReview: true,
  };
}

// ── Main job processor ────────────────────────────────────────
async function processOcrJob(job) {
  const { prescriptionId, s3Key, mimeType, patientId } = job.data;
  logger.info({ prescriptionId, attempt: job.attemptsMade + 1 }, 'OCR job started');

  // 1. Download from S3
  let imageBuffer;
  try {
    imageBuffer = await downloadFromS3(s3Key);
  } catch (err) {
    logger.warn({ err, s3Key }, 'S3 download failed — using empty buffer');
    imageBuffer = Buffer.alloc(0);
  }

  // 2. Try tiers in order
  let result = null;
  const CONFIDENCE_THRESHOLD = 0.72;

  // Tier 0 — only for non-PDF images (Tesseract handles PNG/JPEG well)
  if (imageBuffer.length > 0 && mimeType !== 'application/pdf') {
    try {
      result = await runTesseract(imageBuffer);
      if (result && result.confidence >= CONFIDENCE_THRESHOLD) {
        logger.info({ prescriptionId, confidence: result.confidence }, 'Tier 0 OCR succeeded');
      } else {
        logger.info({ prescriptionId }, 'Tier 0 confidence low — escalating to Tier 1');
        result = null;
      }
    } catch (err) {
      logger.warn({ err }, 'Tesseract failed — escalating');
    }
  }

  // Tier 1 — Gemini Flash
  if (!result && env.GEMINI_API_KEY) {
    try {
      result = await runGeminiFlash(imageBuffer, mimeType);
      if (result.confidence < CONFIDENCE_THRESHOLD) {
        logger.info({ prescriptionId, confidence: result.confidence }, 'Tier 1 confidence low — escalating to Tier 2');
        result = null;
      } else {
        logger.info({ prescriptionId }, 'Tier 1 OCR succeeded');
      }
    } catch (err) {
      logger.warn({ err }, 'Gemini Flash failed — escalating');
    }
  }

  // Tier 2 — GPT-4o Vision
  if (!result && env.OPENAI_API_KEY) {
    try {
      result = await runGPT4oVision(imageBuffer, mimeType);
      logger.info({ prescriptionId }, 'Tier 2 OCR succeeded');
    } catch (err) {
      logger.warn({ err }, 'GPT-4o Vision failed — using fallback');
    }
  }

  // Final fallback
  if (!result) {
    result = buildFallbackResult(null);
  }

  // 3. Persist result
  const jobId = `ocr:${prescriptionId}`;
  await query(
    `INSERT INTO ai_results
       (prescription_id, result_type, output, confidence_score,
        model_name, model_version, prompt_tokens, completion_tokens,
        latency_ms, job_id, attempt_number)
     VALUES ($1,'ocr',$2,$3,$4,'1.0',$5,$6,$7,$8,$9)
     ON CONFLICT (job_id) DO UPDATE
       SET output           = EXCLUDED.output,
           confidence_score = EXCLUDED.confidence_score,
           model_name       = EXCLUDED.model_name,
           attempt_number   = EXCLUDED.attempt_number`,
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

  // 4. Update prescription status
  const status = result.requiresManualReview ? 'failed' : 'complete';
  await query(
    `UPDATE prescriptions
     SET    scan_status = $1::scan_status, scan_completed_at = NOW()
     WHERE  id = $2`,
    [status, prescriptionId],
    { write: true }
  );

  // 5. Notify patient
  const { notifyUser } = await import('../../domains/notifications/notifications.service.js');
  await notifyUser(patientId, {
    type:    'ai_complete',
    title:   result.requiresManualReview ? 'Prescription scan needs review' : 'Prescription scanned',
    body:    result.requiresManualReview
      ? 'We could not read your prescription automatically. Please re-upload a clearer photo.'
      : `Found ${result.medications?.length ?? 0} medication(s) in your prescription.`,
    payload: { prescriptionId, confidence: result.confidence },
  });

  logger.info({
    prescriptionId,
    source:      result.source,
    medications: result.medications?.length,
    confidence:  result.confidence,
  }, 'OCR job complete');

  return { prescriptionId, source: result.source };
}

// ── Naive medication parser for Tesseract raw text ───────────
function parseMedicationsFromText(text) {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const meds  = [];

  // Heuristic: lines with dosage patterns (mg, ml, mcg, tablet, cap)
  const dosageRe = /\b(\d+\s*(?:mg|ml|mcg|g|iu|tablet|cap|drops?))\b/i;
  const freqRe   = /\b(OD|BD|TDS|QID|SOS|PRN|once|twice|thrice|daily|weekly)\b/i;

  for (const line of lines) {
    if (dosageRe.test(line)) {
      const dosageMatch = line.match(dosageRe);
      const freqMatch   = line.match(freqRe);
      meds.push({
        name:         line.split(/\d/)[0].trim(),
        dosage:       dosageMatch?.[1] ?? 'unknown',
        frequency:    freqMatch?.[1]   ?? 'unknown',
        duration:     null,
        instructions: null,
      });
    }
  }
  return meds;
}

// ── Register worker ───────────────────────────────────────────
ocrQueue.process('ocr', 2, withRetry(processOcrJob));

ocrQueue.on('failed', async (job, err) => {
  if (job.attemptsMade >= (job.opts.attempts ?? 3)) {
    await query(
      `UPDATE prescriptions SET scan_status = 'failed' WHERE id = $1`,
      [job.data.prescriptionId],
      { write: true }
    ).catch(() => {});
    logger.error({ prescriptionId: job.data.prescriptionId, err }, 'OCR exhausted all retries');
  }
});

logger.info('OCR worker registered (tiers: tesseract → gemini-flash → gpt-4o)');
