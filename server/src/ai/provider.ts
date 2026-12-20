/**
 * The agent brain's LLM provider — deliberately vendor-neutral.
 *
 * Every provider we care about speaks the OpenAI chat-completions wire format, so the
 * choice of vendor is three environment variables, not a code change. The agents'
 * *behaviour* is the product; who serves the tokens is an implementation detail.
 *
 *   AI_BASE_URL   OpenAI-compatible endpoint. Omit for api.openai.com.
 *   AI_API_KEY    key for that endpoint
 *   AI_MODEL      model id
 *
 * Without a server-side key and model the client uses local banter.
 */
import OpenAI from 'openai';

const baseURL = process.env.AI_BASE_URL || undefined;
const apiKey = process.env.AI_API_KEY || '';

/** Chat model id. Required for live inference. */
export const AI_MODEL = process.env.AI_MODEL || '';

/** Whether a provider is configured. Requests can still fail or time out. */
export const aiEnabled = Boolean(apiKey && AI_MODEL);

const host = (() => {
  try {
    return baseURL ? new URL(baseURL).host : '';
  } catch {
    return '';
  }
})();

export const aiProviderName = process.env.AI_PROVIDER_NAME || (baseURL ? host || 'custom' : 'OpenAI');

let client: OpenAI | null = null;

/** Lazily-created singleton pointed at whichever provider is configured. */
export function getAiClient(): OpenAI | null {
  if (!aiEnabled) return null;
  if (!client) client = new OpenAI({ baseURL, apiKey });
  return client;
}

if (!aiEnabled) {
  console.log('[ai] Using local banter. Set AI_API_KEY and AI_MODEL to enable generated lines.');
} else {
  console.log(`[ai] Provider ready → ${aiProviderName} (model: ${AI_MODEL})`);
}
