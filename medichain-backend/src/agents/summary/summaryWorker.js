/**
 * Summary Worker — generates AI treatment summaries from record_versions.
 * Rewired to use summaryPrompt, chunkStrategy, flagExtractor, and resultStore.
 */

import { summaryQueue }           from '../shared/agentQueue.js';
import { withRetry }              from '../shared/retryPolicy.js';
import { saveResult, notifyJobComplete } from '../shared/resultStore.js';
import { attachFallbackHandler }  from '../shared/fallbackHandler.js';
import { buildSummaryPrompt, buildReducePrompt, SUMMARY_SYSTEM_PROMPT } from './summaryPrompt.js';
import { needsChunking, chunkVersions, estimateSummaryCost } from './chunkStrategy.js';
import { extractFlags }           from './flagExtractor.js';
import { query }                  from '../../db/pool.js';
import { logger }                 from '../../utils/logger.js';
import { env }                    from '../../config/env.js';

async function callSummaryModel(prompt) {
  if (env.OLLAMA_URL) {
    try {
      const resp = await fetch(`${env.OLLAMA_URL}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: env.OLLAMA_MODEL ?? 'llama3.1:8b', stream: false,
          messages: [{ role: 'system', content: SUMMARY_SYSTEM_PROMPT }, { role: 'user', content: prompt }],
          options: { temperature: 0.1 },
        }),
        signal: AbortSignal.timeout(25_000),
      });
      if (resp.ok) {
        const data = await resp.json();
        const clean = (data.message?.content ?? '').replace(/```json|```/g, '').trim();
        return { parsed: JSON.parse(clean), source: 'ollama-llama3' };
      }
    } catch (err) { logger.debug({ err: err.message }, 'Ollama unavailable'); }
  }

  if (env.GEMINI_API_KEY) {
    try {
      const { GoogleGenerativeAI } = await import('@google/generative-ai');
      const genAI  = new GoogleGenerativeAI(env.GEMINI_API_KEY);
      const model  = genAI.getGenerativeModel({ model: 'gemini-1.5-flash', generationConfig: { temperature: 0.1, maxOutputTokens: 1024 }, systemInstruction: SUMMARY_SYSTEM_PROMPT });
      const start  = Date.now();
      const result = await model.generateContent(prompt);
      const clean  = result.response.text().replace(/```json|```/g, '').trim();
      return { parsed: JSON.parse(clean), source: 'gemini-flash', latencyMs: Date.now() - start };
    } catch (err) { logger.warn({ err: err.message }, 'Gemini failed — escalating'); }
  }

  if (env.ANTHROPIC_API_KEY) {
    const { default: Anthropic } = await import('@anthropic-ai/sdk');
    const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
    const start  = Date.now();
    const msg    = await client.messages.create({
      model: 'claude-sonnet-4-6', max_tokens: 1024,
      system: SUMMARY_SYSTEM_PROMPT,
      messages: [{ role: 'user', content: prompt }],
    });
    const clean = msg.content[0].text.replace(/```json|```/g, '').trim();
    return { parsed: JSON.parse(clean), source: 'claude-sonnet', promptTokens: msg.usage.input_tokens, completionTokens: msg.usage.output_tokens, latencyMs: Date.now() - start };
  }

  throw new Error('No summary model available');
}

function mergeFlags(llmFlags = [], deterministicFlags = []) {
  const merged = [...deterministicFlags];
  for (const f of llmFlags) {
    if (!deterministicFlags.some((d) => d.type === f.type && d.description === f.description)) merged.push(f);
  }
  const order = { high: 0, medium: 1, low: 2 };
  return merged.sort((a, b) => (order[a.severity] ?? 3) - (order[b.severity] ?? 3));
}

async function processSummaryJob(job) {
  const { recordId, patientId, versionNumber } = job.data;
  logger.info({ recordId, versionNumber, attempt: job.attemptsMade + 1 }, 'Summary job started');

  const { rows: versions } = await query(
    `SELECT rv.id, rv.version_number, rv.visit_type, rv.data, rv.created_at
     FROM record_versions rv JOIN medical_records mr ON mr.id = rv.record_id
     WHERE mr.id = $1 AND rv.is_draft = FALSE ORDER BY rv.version_number ASC LIMIT 200`,
    [recordId]
  );

  if (!versions.length) { logger.warn({ recordId }, 'No versions — skipping'); return; }

  const deterministicFlags = extractFlags(versions);
  const start = Date.now();

  let llmResult;
  if (needsChunking(versions)) {
    const chunks = await chunkVersions(versions, 'temporal');
    logger.info({ chunks: chunks.length }, 'Using MapReduce for long history');
    const chunkSummaries = await Promise.all(chunks.map(async (c) => (await callSummaryModel(buildSummaryPrompt(c))).parsed));
    llmResult = await callSummaryModel(buildReducePrompt(chunkSummaries));
  } else {
    llmResult = await callSummaryModel(buildSummaryPrompt(versions));
  }

  llmResult.parsed.flags = mergeFlags(llmResult.parsed.flags, deterministicFlags);

  const estCost = estimateSummaryCost(versions, llmResult.source);
  logger.info({ recordId, source: llmResult.source, versions: versions.length, flags: llmResult.parsed.flags.length, estCost: `\$${estCost.toFixed(6)}` }, 'Summary complete');

  await saveResult({
    jobId: `summary:${recordId}:v${versionNumber}`, resultType: 'summary', recordId,
    output: llmResult.parsed, confidence: 0.88, modelName: llmResult.source,
    promptTokens: llmResult.promptTokens ?? null, completionTokens: llmResult.completionTokens ?? null,
    latencyMs: Date.now() - start, attemptNumber: job.attemptsMade + 1,
  });

  const highFlags = llmResult.parsed.flags.filter((f) => f.severity === 'high');
  await notifyJobComplete(patientId, {
    type: 'ai_complete',
    title: highFlags.length > 0 ? `Summary ready — ${highFlags.length} alert(s)` : 'Treatment summary updated',
    body: highFlags.length > 0 ? `${highFlags.length} high-priority flag(s) need attention.` : `Summary updated from ${versions.length} visits.`,
    payload: { recordId, flags: llmResult.parsed.flags.length, highFlags: highFlags.length },
  });

  return { recordId, source: llmResult.source, versions: versions.length, flags: llmResult.parsed.flags.length };
}

summaryQueue.process('summary', 1, withRetry(processSummaryJob));
attachFallbackHandler(summaryQueue, 'summary');
logger.info('Summary worker ready');
