/**
 * Chunk strategy for long treatment histories.
 *
 * When a patient's version history exceeds the model's token budget,
 * we split into time-window chunks, summarise each chunk (map phase),
 * then summarise the summaries (reduce phase).
 *
 * This keeps cost linear O(n) instead of quadratic O(n²) and avoids
 * context-window errors on long records.
 *
 * Chunk strategies:
 *   'fixed'    — fixed number of versions per chunk (simple, predictable)
 *   'temporal' — group by 6-month time windows (better clinical narrative)
 *   'token'    — split by estimated token count (most precise, uses tokenCounter)
 */

import { chunkByTokens, MAX_TOKENS_PER_CALL } from '../shared/tokenCounter.js';
import { buildSummaryPrompt }                 from './summaryPrompt.js';

const VERSIONS_PER_CHUNK = 15; // safe default for fixed strategy
const TOKENS_PER_VERSION = 350; // rough estimate

/**
 * Determine if a history needs chunking.
 */
export function needsChunking(versions) {
  return versions.length * TOKENS_PER_VERSION > MAX_TOKENS_PER_CALL;
}

/**
 * Split versions into chunks using the specified strategy.
 *
 * @param {Array}  versions - Sorted ASC by version_number
 * @param {string} strategy - 'fixed' | 'temporal' | 'token'
 * @returns {Array[]} Array of version-array chunks
 */
export async function chunkVersions(versions, strategy = 'temporal') {
  if (strategy === 'token') {
    return chunkByTokens(
      versions,
      (v) => buildSummaryPrompt([v]),
      MAX_TOKENS_PER_CALL
    );
  }

  if (strategy === 'temporal') {
    return chunkByTimeWindow(versions, 6); // 6-month windows
  }

  // Default: fixed chunks
  const chunks = [];
  for (let i = 0; i < versions.length; i += VERSIONS_PER_CHUNK) {
    chunks.push(versions.slice(i, i + VERSIONS_PER_CHUNK));
  }
  return chunks;
}

/**
 * Group versions into N-month time windows.
 */
function chunkByTimeWindow(versions, monthsPerWindow) {
  if (!versions.length) return [];

  const msPerWindow = monthsPerWindow * 30 * 24 * 60 * 60 * 1000;
  const chunks      = [];
  let   current     = [];
  let   windowStart = new Date(versions[0].created_at).getTime();

  for (const version of versions) {
    const ts = new Date(version.created_at).getTime();
    if (ts - windowStart > msPerWindow && current.length > 0) {
      chunks.push(current);
      current     = [version];
      windowStart = ts;
    } else {
      current.push(version);
    }
  }

  if (current.length > 0) chunks.push(current);
  return chunks;
}

/**
 * Estimate total prompt tokens for a version list.
 */
export function estimateTokens(versions) {
  return versions.length * TOKENS_PER_VERSION;
}

/**
 * Estimate API cost for a summary call.
 */
export function estimateSummaryCost(versions, modelId) {
  const tokens = estimateTokens(versions);
  const RATES  = { 'ollama-llama3': 0, 'gemini-flash': 0.000075, 'claude-sonnet': 0.003 };
  const rate   = RATES[modelId] ?? 0.003;
  return (tokens / 1000) * rate;
}
