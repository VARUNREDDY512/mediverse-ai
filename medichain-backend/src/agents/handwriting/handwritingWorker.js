/**
 * Handwriting Worker — converts doctor handwritten notes to structured text.
 *
 * Tier chain:
 *   0. TrOCR (HuggingFace, free) → good for legible handwriting
 *   1. Gemini 1.5 Flash (cheap)  → handles most handwriting styles
 *   2. Claude Sonnet (best)      → complex/messy scripts, mixed languages
 */

import Bull                       from 'bull';
import { redisQueue }             from '../../db/redis.js';
import { withRetry }              from '../shared/retryPolicy.js';
import { runWithEscalation }      from '../shared/modelRouter.js';
import { saveResult, updatePrescriptionStatus, notifyJobComplete } from '../shared/resultStore.js';
import { attachFallbackHandler }  from '../shared/fallbackHandler.js';
import { HANDWRITING_SYSTEM_PROMPT } from './handwritingPrompt.js';
import { parseSections, detectScript } from './sectionParser.js';
import { runTrOCR }               from './trOcrEngine.js';
import { downloadFromS3 }         from '../../storage/s3Client.js';
import { logger }                 from '../../utils/logger.js';
import { env }                    from '../../config/env.js';

export const handwritingQueue = new Bull('handwriting', { createClient: () => redisQueue });

function parseHandwritingOutput(rawText, source) {
  const clean  = rawText.replace(/```json|```/g, '').trim();
  try {
    const parsed = JSON.parse(clean);
    return {
      rawTranscript:   parsed.rawTranscript   ?? rawText,
      structuredNotes: parsed.structuredNotes ?? parseSections(rawText),
      language:        parsed.language        ?? 'en',
      confidence:      Math.min(1, Math.max(0, parseFloat(parsed.confidence) || 0.5)),
      source,
    };
  } catch {
    return {
      rawTranscript:   rawText,
      structuredNotes: parseSections(rawText),
      language:        detectScript(rawText),
      confidence:      0.45,
      source,
      parseError:      true,
    };
  }
}

async function runModel(tierId, imageBuffer, mimeType) {
  switch (tierId) {

    case 'trocr-hf': {
      const r = await runTrOCR(imageBuffer, mimeType);
      if (!r) return null;
      return {
        rawTranscript:   r.rawTranscript,
        structuredNotes: parseSections(r.rawTranscript),
        language:        detectScript(r.rawTranscript),
        confidence:      r.confidence,
        source:          'trocr-hf',
        latencyMs:       r.latencyMs,
      };
    }

    case 'gemini-flash': {
      if (!env.GEMINI_API_KEY) return null;
      const { GoogleGenerativeAI } = await import('@google/generative-ai');
      const genAI  = new GoogleGenerativeAI(env.GEMINI_API_KEY);
      const model  = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });
      const start  = Date.now();
      const result = await model.generateContent([
        { inlineData: { data: imageBuffer.toString('base64'), mimeType } },
        HANDWRITING_SYSTEM_PROMPT,
      ]);
      return {
        ...parseHandwritingOutput(result.response.text(), 'gemini-flash'),
        latencyMs: Date.now() - start,
      };
    }

    case 'claude-sonnet': {
      if (!env.ANTHROPIC_API_KEY) return null;
      const { default: Anthropic } = await import('@anthropic-ai/sdk');
      const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
      const start  = Date.now();
      const msg    = await client.messages.create({
        model: 'claude-sonnet-4-6', max_tokens: 1024,
        messages: [{ role: 'user', content: [
          { type: 'image', source: { type: 'base64', media_type: mimeType, data: imageBuffer.toString('base64') } },
          { type: 'text',  text: HANDWRITING_SYSTEM_PROMPT },
        ]}],
      });
      return {
        ...parseHandwritingOutput(msg.content[0].text, 'claude-sonnet'),
        promptTokens:     msg.usage.input_tokens,
        completionTokens: msg.usage.output_tokens,
        latencyMs:        Date.now() - start,
      };
    }

    default: return null;
  }
}

async function processHandwritingJob(job) {
  const { prescriptionId, s3Key, mimeType, patientId } = job.data;
  logger.info({ prescriptionId, attempt: job.attemptsMade + 1 }, 'Handwriting job started');

  const imageBuffer = await downloadFromS3(s3Key);

  const { result, tier, escalations } = await runWithEscalation(
    'handwriting',
    (tierId) => runModel(tierId, imageBuffer, mimeType),
    (r) => r?.confidence ?? 0
  );

  logger.info({ prescriptionId, tier: tier.id, escalations, confidence: result.confidence }, 'Handwriting tier resolved');

  await saveResult({
    jobId:           `handwriting:${prescriptionId}`,
    resultType:      'transcript',
    prescriptionId,
    output:          result,
    confidence:      result.confidence,
    modelName:       result.source,
    promptTokens:    result.promptTokens    ?? null,
    completionTokens:result.completionTokens ?? null,
    latencyMs:       result.latencyMs        ?? null,
    attemptNumber:   job.attemptsMade + 1,
  });

  await updatePrescriptionStatus(prescriptionId,
    result.confidence < 0.4 ? 'failed' : 'complete');

  await notifyJobComplete(patientId, {
    type:    'ai_complete',
    title:   'Doctor notes transcribed',
    body:    result.confidence < 0.4
      ? 'Notes were difficult to read. Doctor may need to review.'
      : 'Handwritten notes have been converted to text.',
    payload: { prescriptionId, confidence: result.confidence },
  });

  return { prescriptionId, tier: tier.id, confidence: result.confidence };
}

handwritingQueue.process('handwriting', 1, withRetry(processHandwritingJob));
attachFallbackHandler(handwritingQueue, 'handwriting');
logger.info('Handwriting worker ready');
