/**
 * OCR Worker — processes prescription scan jobs from the Bull queue.
 *
 * Pipeline:
 *   1. Download image from S3
 *   2. Run Tesseract (free, local) → escalate if confidence < 0.72
 *   3. Run Gemini Flash (cheap API) → escalate if confidence < 0.72
 *   4. Run GPT-4o Vision (best)
 *   5. Parse + normalise output via ocrParser.js
 *   6. Save to ai_results + update prescription status
 *   7. Notify patient
 */

import { ocrQueue }                  from '../shared/agentQueue.js';
import { withRetry }                 from '../shared/retryPolicy.js';
import { runWithEscalation }         from '../shared/modelRouter.js';
import { saveResult, updatePrescriptionStatus, notifyJobComplete } from '../shared/resultStore.js';
import { attachFallbackHandler }     from '../shared/fallbackHandler.js';
import { parseOcrOutput, extractMedicationsFromPlainText } from './ocrParser.js';
import { OCR_SYSTEM_PROMPT }         from './ocrPrompt.js';
import { runTesseract }              from './tesseractEngine.js';
import { downloadFromS3 }            from '../../storage/s3Client.js';
import { logger }                    from '../../utils/logger.js';
import { env }                       from '../../config/env.js';

function hasCloudVisionKey() {
  return Boolean((env.GEMINI_API_KEY ?? '').trim() || (env.OPENAI_API_KEY ?? '').trim());
}

async function runModel(tierId, imageBuffer, mimeType) {
  switch (tierId) {
    case 'tesseract': {
      const r = await runTesseract(imageBuffer, mimeType);
      if (!r) return null;
      const medications = extractMedicationsFromPlainText(r.rawText);
      const merged = { ...r, source: 'tesseract', medications };
      const substantial = (r.rawText?.length ?? 0) > 80;
      if (!medications.length && substantial && hasCloudVisionKey()) {
        return null;
      }
      return merged;
    }
    case 'gemini-flash': {
      const geminiKey = (env.GEMINI_API_KEY ?? '').trim();
      if (!geminiKey) return null;
      const { GoogleGenerativeAI } = await import('@google/generative-ai');
      const genAI  = new GoogleGenerativeAI(geminiKey);
      const model  = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });
      const start  = Date.now();
      const result = await model.generateContent([
        { inlineData: { data: imageBuffer.toString('base64'), mimeType } },
        OCR_SYSTEM_PROMPT,
      ]);
      return { ...parseOcrOutput(result.response.text(), 'gemini-flash'), latencyMs: Date.now() - start };
    }
    case 'gpt-4o-vision': {
      const openaiKey = (env.OPENAI_API_KEY ?? '').trim();
      if (!openaiKey) return null;
      const { default: OpenAI } = await import('openai');
      const openai = new OpenAI({ apiKey: openaiKey });
      const start  = Date.now();
      const resp   = await openai.chat.completions.create({
        model: 'gpt-4o', max_tokens: 1024,
        messages: [{ role: 'user', content: [
          { type: 'text',      text: OCR_SYSTEM_PROMPT },
          { type: 'image_url', image_url: { url: `data:${mimeType};base64,${imageBuffer.toString('base64')}`, detail: 'high' } },
        ]}],
      });
      const parsed = parseOcrOutput(resp.choices[0].message.content, 'gpt-4o-vision');
      return { ...parsed, latencyMs: Date.now() - start, promptTokens: resp.usage.prompt_tokens, completionTokens: resp.usage.completion_tokens };
    }
    default: return null;
  }
}

async function processOcrJob(job) {
  const { prescriptionId, s3Key, mimeType, patientId } = job.data;
  logger.info({ prescriptionId, attempt: job.attemptsMade + 1 }, 'OCR job started');

  const imageBuffer = await downloadFromS3(s3Key);

  const { result, tier, escalations } = await runWithEscalation(
    'ocr',
    (tierId) => runModel(tierId, imageBuffer, mimeType),
    (r) => r?.confidence ?? 0
  );

  logger.info({ prescriptionId, tier: tier.id, escalations, confidence: result.confidence }, 'OCR tier resolved');

  await saveResult({
    jobId: `ocr:${prescriptionId}`, resultType: 'ocr', prescriptionId,
    output: result, confidence: result.confidence, modelName: result.source,
    promptTokens: result.promptTokens ?? null, completionTokens: result.completionTokens ?? null,
    latencyMs: result.latencyMs ?? null, attemptNumber: job.attemptsMade + 1,
  });

  await updatePrescriptionStatus(prescriptionId, result.requiresManualReview ? 'failed' : 'complete');

  if (!result.requiresManualReview && (result.medications?.length ?? 0) > 0) {
    try {
      const { mergeOcrPrescriptionIntoRecord } = await import(
        '../../domains/records/records.service.js'
      );
      const newVer = await mergeOcrPrescriptionIntoRecord(patientId, prescriptionId, result);
      if (newVer?.record_id) {
        const { agentQueue } = await import('../shared/agentQueue.js');
        await agentQueue
          .addSummaryJob({
            recordId:      newVer.record_id,
            patientId,
            triggeredBy:   patientId,
            versionNumber: newVer.version_number,
          })
          .catch((err) =>
            logger.warn({ err }, 'Summary job after OCR timeline merge failed — non-fatal')
          );
      }
    } catch (err) {
      logger.warn({ err, prescriptionId }, 'Prescription could not be merged into medical record timeline');
    }
  }

  await notifyJobComplete(patientId, {
    type: 'ai_complete',
    title: result.requiresManualReview ? 'Prescription needs review' : 'Prescription scanned',
    body: result.requiresManualReview
      ? 'Please re-upload a clearer photo.'
      : `Found ${result.medications?.length ?? 0} medication(s).`,
    payload: { prescriptionId, confidence: result.confidence },
  });

  return { prescriptionId, tier: tier.id, medications: result.medications?.length ?? 0 };
}

ocrQueue.process('ocr', 2, withRetry(processOcrJob));
attachFallbackHandler(ocrQueue, 'ocr');
logger.info('OCR worker ready');
