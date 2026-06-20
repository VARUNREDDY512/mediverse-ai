import { transcriptQueue } from '../shared/agentQueue.js';
import { callLLM }         from '../shared/llmClient.js';
import { withRetry }       from '../shared/retryPolicy.js';
import { query }           from '../../db/pool.js';
import { logger }          from '../../utils/logger.js';
import { env }             from '../../config/env.js';

const TRANSCRIPT_SYSTEM = `You are a medical transcription specialist.
Convert the handwritten doctor notes or audio transcript into clean, structured text.
Return ONLY valid JSON:
{
  "transcript": string,
  "language": string,
  "structuredNotes": {
    "chiefComplaint": string | null,
    "findings": string | null,
    "plan": string | null
  },
  "confidence": number
}`;

async function processTranscriptJob(job) {
  const { prescriptionId, s3Key, mimeType } = job.data;
  logger.info({ prescriptionId }, 'Transcript job started');

  // Download image from S3
  let imageBase64 = null;
  try {
    const { S3Client, GetObjectCommand } = await import('@aws-sdk/client-s3');
    const client = new S3Client({ region: env.AWS_REGION });
    const resp   = await client.send(new GetObjectCommand({
      Bucket: env.S3_BUCKET_PRIMARY,
      Key:    s3Key,
    }));
    const chunks = [];
    for await (const chunk of resp.Body) chunks.push(chunk);
    imageBase64 = Buffer.concat(chunks).toString('base64');
  } catch (err) {
    logger.warn({ prescriptionId, err }, 'S3 download failed in transcript worker');
  }

  const result = await callLLM({
    provider:    'anthropic',
    model:       'claude-opus-4-5',
    system:      TRANSCRIPT_SYSTEM,
    user:        'Transcribe the handwritten notes in this image into structured text.',
    maxTokens:   1024,
    imageBase64: imageBase64 ?? undefined,
    mimeType,
  });

  let parsed;
  try {
    const clean = result.text.replace(/```json|```/g, '').trim();
    parsed = JSON.parse(clean);
  } catch {
    parsed = { transcript: result.text, language: 'en', structuredNotes: {}, confidence: 0.5 };
  }

  const jobId = `transcript:${prescriptionId}`;
  await query(
    `INSERT INTO ai_results
       (prescription_id, result_type, output, confidence_score,
        model_name, model_version, prompt_tokens, completion_tokens,
        latency_ms, job_id, attempt_number)
     VALUES ($1,'transcript',$2,$3,$4,'1.0',$5,$6,$7,$8,$9)
     ON CONFLICT (job_id) DO NOTHING`,
    [
      prescriptionId,
      JSON.stringify(parsed),
      parsed.confidence ?? 0.85,
      'claude-opus-4-5',
      result.promptTokens,
      result.completionTokens,
      result.latencyMs,
      jobId,
      job.attemptsMade + 1,
    ],
    { write: true }
  );

  logger.info({ prescriptionId }, 'Transcript job complete');
  return { prescriptionId };
}

transcriptQueue.process('transcript', 1, withRetry(processTranscriptJob));

transcriptQueue.on('failed', (job, err) => {
  logger.error({ prescriptionId: job.data.prescriptionId, err }, 'Transcript job failed');
});

logger.info('Transcript worker registered');
