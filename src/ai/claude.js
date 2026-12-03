// Conversation partner through the Claude API, called straight from the device with the learner's
// own API key. The key is kept only on this device, under a prefix the progress backup skips.

const KEY = 'kowairo-secret.anthropic-key';
const MODEL_KEY = 'kowairo-secret.anthropic-model';
export const DEFAULT_MODEL = 'claude-haiku-5-5';

const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch { /* private mode */ } };
export const getApiKey = () => read(KEY);
export const saveApiKey = (v) => write(KEY, v?.trim() || null);
export const getModel = () => read(MODEL_KEY) || DEFAULT_MODEL;
export const saveModel = (v) => write(MODEL_KEY, v?.trim() || null);

// messages: [{ role: 'user' | 'assistant', content: string }]. Returns the text of the reply.
export async function ask(system, messages, { maxTokens = 700, fetchImpl = globalThis.fetch } = {}) {
  const key = getApiKey();
  if (!key) throw new Error('Chưa có API key của Claude.');
  const res = await fetchImpl('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
    body: JSON.stringify({ model: getModel(), max_tokens: maxTokens, system, messages }),
  });
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try { msg = (await res.json()).error?.message || msg; } catch { /* keep status */ }
    throw new Error(res.status === 401 ? 'API key không hợp lệ.' : msg);
  }
  const data = await res.json();
  return data.content.filter((c) => c.type === 'text').map((c) => c.text).join('');
}

// Pulls the first JSON object out of a reply (the model is asked for JSON only, but may wrap it).
export function parseJson(text) {
  const a = text.indexOf('{'), b = text.lastIndexOf('}');
  if (a < 0 || b < a) throw new Error('Phản hồi không đúng định dạng.');
  return JSON.parse(text.slice(a, b + 1));
}
