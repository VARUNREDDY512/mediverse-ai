/**
 * Token counter and MapReduce chunker.
 *
 * Uses tiktoken (cl100k_base) as an approximation for all LLMs.
 * Actual token counts vary slightly by model, but this is close enough
 * for budget guarding purposes.
 *
 * Fallback: character-based estimate (4 chars ≈ 1 token) when tiktoken
 * is not available (lighter environments, CI, etc.)
 */

const CHARS_PER_TOKEN = 4; // conservative fallback estimate
const MAX_TOKENS_PER_CALL = 6000; // safe ceiling for all model tiers

let encoder = null;

async function getEncoder() {
  if (encoder) return encoder;
  try {
    const { encoding_for_model } = await import('tiktoken');
    encoder = encoding_for_model('gpt-4');
    return encoder;
  } catch {
    return null; // tiktoken not installed — use char estimate
  }
}

/**
 * Count tokens in a string.
 */
export async function countTokens(text) {
  if (!text) return 0;
  const enc = await getEncoder();
  if (enc) {
    return enc.encode(text).length;
  }
  return Math.ceil(text.length / CHARS_PER_TOKEN);
}

/**
 * Check if text fits within the token budget.
 */
export async function fitsInBudget(text, maxTokens = MAX_TOKENS_PER_CALL) {
  const count = await countTokens(text);
  return { fits: count <= maxTokens, count, maxTokens };
}

/**
 * Split an array of items into chunks where each chunk's
 * serialised text stays within maxTokensPerChunk.
 *
 * Used by the summary agent for long treatment histories.
 *
 * @param {Array}    items             - Array of objects to chunk
 * @param {Function} serialise         - (item) => string representation
 * @param {number}   maxTokensPerChunk - Default MAX_TOKENS_PER_CALL
 * @returns {Array[]} Array of chunks
 */
export async function chunkByTokens(items, serialise, maxTokensPerChunk = MAX_TOKENS_PER_CALL) {
  const chunks  = [];
  let current   = [];
  let currTokens = 0;

  for (const item of items) {
    const text   = serialise(item);
    const tokens = await countTokens(text);

    if (currTokens + tokens > maxTokensPerChunk && current.length > 0) {
      chunks.push(current);
      current    = [item];
      currTokens = tokens;
    } else {
      current.push(item);
      currTokens += tokens;
    }
  }

  if (current.length > 0) chunks.push(current);
  return chunks;
}

export { MAX_TOKENS_PER_CALL };
