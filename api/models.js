const { timingSafeEqual } = require('node:crypto');
const { verifyDataraKey } = require('./datara');

const CACHE_MS = 5 * 60 * 1000;
const DATARA_BASE = (process.env.DATARA_BASE_URL || 'https://datara-xi.vercel.app/v1').replace(/\/+$/, '');
const RETIRED_NVIDIA_MODELS = new Set(['meta/llama-3.1-8b-instruct', 'meta/llama-3.1-70b-instruct', 'meta/llama-3.3-70b-instruct', 'nvidia/llama-3.3-nemotron-super-49b-v1.5', 'mistralai/mistral-large-2-instruct', 'qwen/qwen2.5-coder-32b-instruct', '01-ai/yi-large']);
const cache = new Map();

function hasValidAccess(req) {
  const expected = process.env.JARVIS_ACCESS_TOKEN;
  if (!expected) return false;
  const authorization = String(req.headers.authorization || '');
  const actual = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
  const left = Buffer.from(expected), right = Buffer.from(actual);
  return left.length === right.length && timingSafeEqual(left, right);
}

async function getModels(id, key, authorized, skipCache = false) {
  const cached = cache.get(id);
  if (!skipCache && cached && Date.now() - cached.at < CACHE_MS) return cached.models;
  if (id !== 'nvidia' && !authorized) return [];
  if (id === 'datara' && !await verifyDataraKey(key)) throw new Error('DATARA key is invalid.');

  const base = id === 'nvidia'
    ? (process.env.NVIDIA_BASE_URL || 'https://integrate.api.nvidia.com/v1').replace(/\/+$/, '')
    : id === 'openrouter' ? 'https://openrouter.ai/api/v1' : id === 'anthropic' ? 'https://api.anthropic.com' : DATARA_BASE;
  const url = id === 'anthropic' ? `${base}/v1/models?limit=1000` : `${base}/models`;
  const headers = id === 'anthropic'
    ? { 'x-api-key': key, 'anthropic-version': '2023-06-01' }
    : { Authorization: `Bearer ${key}` };
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(6500) });
  if (!response.ok) throw new Error(`model list returned ${response.status}`);
  const payload = await response.json();
  let models = Array.isArray(payload.data) ? payload.data.filter(model => model && typeof model === 'object') : [];
  if (id === 'openrouter') models = models.filter(model => {
    // OpenRouter's :batch catalog entries require the asynchronous /batches API, not this chat stream route.
    if (/:batch$/i.test(model.id)) return false;
    const inputs = model.architecture?.input_modalities, outputs = model.architecture?.output_modalities;
    return (!Array.isArray(inputs) || inputs.includes('text')) && (!Array.isArray(outputs) || outputs.includes('text'));
  });
  models = models.map(model => ({
    id: typeof model.id === 'string' ? model.id : '',
    name: (typeof model.name === 'string' ? model.name : typeof model.display_name === 'string' ? model.display_name : model.id || '').slice(0, 120),
    supportsImages: id === 'nvidia' ? /(vision|vl)/i.test(model.id || '') : id === 'anthropic' ? Boolean(model.capabilities?.image_input?.supported) : id === 'datara' ? false : Array.isArray(model.architecture?.input_modalities) && model.architecture.input_modalities.includes('image'),
  })).filter(model => model.id && model.id.length <= 200);
  if (id === 'nvidia') {
    models = models.filter(model => !RETIRED_NVIDIA_MODELS.has(model.id) && !/(embed|rerank|reward|guard|safety|parse|nv-)/i.test(model.id));
  }
  if (id === 'openrouter') models = models.slice(0, 300);
  if (id === 'anthropic') models = models.filter(model => /^claude-/i.test(model.id));
  const preferred = id === 'nvidia' ? 'nvidia/nemotron-3.5-bolt-e4b' : id === 'anthropic' ? 'haiku' : id === 'datara' ? 'datara-brain' : '';
  models.sort((a, b) => Number(b.id.toLowerCase().includes(preferred)) - Number(a.id.toLowerCase().includes(preferred)) || a.name.localeCompare(b.name));
  if (!skipCache) cache.set(id, { at: Date.now(), models });
  return models;
}

module.exports = async (req, res) => {
  if (req.method !== 'GET') return res.status(405).json({ error: 'GET only' });
  const providers = [
    { id: 'nvidia', name: 'NVIDIA', key: process.env.NVIDIA_API_KEY },
    { id: 'openrouter', name: 'OpenRouter', key: process.env.OPENROUTER_API_KEY },
    { id: 'anthropic', name: 'Anthropic', key: process.env.ANTHROPIC_API_KEY },
    { id: 'datara', name: 'DATARA Brain', key: process.env.DATARA_API_KEY },
  ];
  const clientProvider = String(req.headers['x-jarvis-provider'] || '');
  const clientKey = String(req.headers['x-jarvis-provider-key'] || '');
  const dataraKey = String(req.headers['x-jarvis-datara-key'] || '');
  const validDataraKey = /^(?:dtr|dta)_[A-Za-z0-9_-]{1,196}$/.test(dataraKey);
  const validClientKey = clientProvider === 'datara'
    ? /^(?:dtr|dta)_[A-Za-z0-9_-]{1,196}$/.test(clientKey)
    : ['nvidia', 'openrouter', 'anthropic'].includes(clientProvider) && /^[A-Za-z0-9._~+/=-]{16,1024}$/.test(clientKey);
  const needsGate = providers.some(provider => provider.id !== 'nvidia' && provider.key);
  const authorized = hasValidAccess(req);
  const results = await Promise.all(providers.map(async provider => {
    const ownKey = provider.id === 'datara' ? validDataraKey || validClientKey && clientProvider === provider.id : validClientKey && clientProvider === provider.id;
    const key = provider.id === 'datara' && validDataraKey ? dataraKey : ownKey ? clientKey : provider.key;
    if (!key) return { id: provider.id, name: provider.name, configured: false, locked: false, models: [] };
    const locked = !ownKey && provider.id !== 'nvidia' && (!process.env.JARVIS_ACCESS_TOKEN || !authorized);
    if (locked) return { id: provider.id, name: provider.name, configured: true, locked: true, models: [] };
    try {
      const models = await getModels(provider.id, key, authorized || ownKey, ownKey);
      return { id: provider.id, name: provider.name, configured: true, locked: false, models };
    } catch {
      return { id: provider.id, name: provider.name, configured: true, locked: false, models: [], error: 'Could not load models. Check the provider key.' };
    }
  }));
  res.setHeader('Cache-Control', 'private, no-store');
  return res.status(200).json({ providers: results, accessRequired: needsGate, accessConfigured: Boolean(process.env.JARVIS_ACCESS_TOKEN), accessGranted: !needsGate || authorized });
};
