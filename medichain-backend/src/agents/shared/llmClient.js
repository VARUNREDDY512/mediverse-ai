import { env }    from '../../config/env.js';
import { logger } from '../../utils/logger.js';

/**
 * Unified LLM wrapper supporting Anthropic and OpenAI.
 * Lazy-loads SDKs so the app boots without crashing when API keys are absent.
 */
export async function callLLM({
  provider    = 'anthropic',
  model,
  system,
  user,
  maxTokens   = 1024,
  imageBase64 = null,
  mimeType    = null,
}) {
  const start = Date.now();

  try {
    if (provider === 'anthropic') {
      const { default: Anthropic } = await import('@anthropic-ai/sdk');
      const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });

      const content = imageBase64
        ? [
            { type: 'image', source: { type: 'base64', media_type: mimeType, data: imageBase64 } },
            { type: 'text',  text: user },
          ]
        : user;

      const msg = await client.messages.create({
        model,
        max_tokens: maxTokens,
        system,
        messages: [{ role: 'user', content }],
      });

      return {
        text:             msg.content[0].text,
        promptTokens:     msg.usage.input_tokens,
        completionTokens: msg.usage.output_tokens,
        latencyMs:        Date.now() - start,
      };
    }

    if (provider === 'openai') {
      const { default: OpenAI } = await import('openai');
      const client  = new OpenAI({ apiKey: env.OPENAI_API_KEY });
      const content = imageBase64
        ? [
            { type: 'text',      text: user },
            { type: 'image_url', image_url: { url: `data:${mimeType};base64,${imageBase64}` } },
          ]
        : user;

      const resp = await client.chat.completions.create({
        model,
        max_tokens: maxTokens,
        messages: [
          { role: 'system', content: system },
          { role: 'user',   content },
        ],
      });

      return {
        text:             resp.choices[0].message.content,
        promptTokens:     resp.usage.prompt_tokens,
        completionTokens: resp.usage.completion_tokens,
        latencyMs:        Date.now() - start,
      };
    }

    throw new Error(`Unknown LLM provider: ${provider}`);
  } catch (err) {
    logger.error({ provider, model, latencyMs: Date.now() - start, err }, 'LLM call failed');
    throw err;
  }
}
