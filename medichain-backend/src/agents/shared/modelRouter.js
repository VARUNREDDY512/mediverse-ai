/**
 * Model router — selects cheapest model tier for each agent type.
 * Escalates automatically when confidence < threshold.
 *
 * Tier strategy per agent:
 *   ocr:           tesseract (free) → gemini-flash ($0.000075/1K) → gpt-4o ($0.005/1K)
 *   handwriting:   trocr-hf (free)  → gemini-flash               → claude-sonnet ($0.003/1K)
 *   transcription: whisper-local(free) → whisper-api ($0.006/min) → sarvam-ai ($0.002/min)
 *   summary:       ollama-local(free)  → gemini-flash             → claude-sonnet
 */

export const AGENT_TIERS = {
  ocr: [
    { id: 'tesseract',      type: 'local', costPer1kTokens: 0,         minConfidence: 0.72 },
    { id: 'gemini-flash',   type: 'api',   costPer1kTokens: 0.000075,  minConfidence: 0.72 },
    { id: 'gpt-4o-vision',  type: 'api',   costPer1kTokens: 0.005,     minConfidence: 0 },
  ],
  handwriting: [
    { id: 'trocr-hf',       type: 'local', costPer1kTokens: 0,         minConfidence: 0.72 },
    { id: 'gemini-flash',   type: 'api',   costPer1kTokens: 0.000075,  minConfidence: 0.72 },
    { id: 'claude-sonnet',  type: 'api',   costPer1kTokens: 0.003,     minConfidence: 0 },
  ],
  transcription: [
    { id: 'whisper-local',  type: 'local', costPerMinute:   0,         minConfidence: 0.75 },
    { id: 'whisper-api',    type: 'api',   costPerMinute:   0.006,     minConfidence: 0.75 },
    { id: 'sarvam-ai',      type: 'api',   costPerMinute:   0.002,     minConfidence: 0 },
  ],
  summary: [
    { id: 'ollama-llama3',  type: 'local', costPer1kTokens: 0,         minConfidence: 0.70 },
    { id: 'gemini-flash',   type: 'api',   costPer1kTokens: 0.000075,  minConfidence: 0.70 },
    { id: 'claude-sonnet',  type: 'api',   costPer1kTokens: 0.003,     minConfidence: 0 },
  ],
};

/**
 * Run tiers in order until one succeeds above minConfidence.
 *
 * @param {string}   agentType   - 'ocr' | 'handwriting' | 'transcription' | 'summary'
 * @param {Function} runnerFn    - async (tierId) => result | null
 * @param {Function} getConf     - (result) => number  confidence extractor
 * @returns {Object} { result, tier, escalations }
 */
export async function runWithEscalation(agentType, runnerFn, getConf) {
  const tiers = AGENT_TIERS[agentType];
  if (!tiers) throw new Error(`Unknown agent type: ${agentType}`);

  let escalations = 0;
  for (let i = 0; i < tiers.length; i++) {
    const tier = tiers[i];
    try {
      const result = await runnerFn(tier.id);
      if (!result) continue;

      const confidence = getConf(result);
      if (confidence >= tier.minConfidence || i === tiers.length - 1) {
        return { result, tier, escalations };
      }

      // Below threshold — try next tier
      escalations++;
    } catch (err) {
      escalations++;
      if (i === tiers.length - 1) throw err; // last tier — propagate
    }
  }

  throw new Error(`All tiers exhausted for agent: ${agentType}`);
}

/**
 * Estimate cost for a completed call.
 */
export function estimateCost(tierId, tokens = 0, minutes = 0) {
  for (const tiers of Object.values(AGENT_TIERS)) {
    const tier = tiers.find((t) => t.id === tierId);
    if (tier) {
      return (tokens / 1000) * (tier.costPer1kTokens ?? 0)
           + minutes * (tier.costPerMinute ?? 0);
    }
  }
  return 0;
}
