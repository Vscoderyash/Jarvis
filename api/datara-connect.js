const { DATARA_BASE } = require('./datara');

const attempts = new Map();

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  res.setHeader('Cache-Control', 'private, no-store');
  const ip = String(req.headers['x-forwarded-for'] || 'x').split(',')[0].trim();
  const now = Date.now();
  const recent = (attempts.get(ip) || []).filter(timestamp => now - timestamp < 60_000);
  if (recent.length >= 12) return res.status(429).json({ error: 'Too many DATARA connection attempts. Try again shortly.' });
  attempts.set(ip, [...recent, now]);

  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { body = {}; }
  }
  const code = typeof body?.code === 'string' ? body.code : '';
  if (!/^jrc_[A-Za-z0-9_-]{32,100}$/.test(code)) return res.status(400).json({ error: 'DATARA sent an invalid connection code.' });

  try {
    const origin = new URL(DATARA_BASE).origin;
    const upstream = await fetch(`${origin}/api/personal/jarvis/exchange`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ authorization_code: code }),
      signal: AbortSignal.timeout(7000),
    });
    const payload = await upstream.json().catch(() => ({}));
    if (!upstream.ok) return res.status(upstream.status === 429 ? 429 : upstream.status >= 500 ? 502 : 401).json({ error: upstream.status >= 500 ? 'DATARA connection service is unavailable.' : 'DATARA rejected the one-time connection code. Start a new connection from DATARA.' });
    if (typeof payload.access_token !== 'string' || !/^dta_[A-Za-z0-9_-]{1,196}$/.test(payload.access_token)) {
      return res.status(502).json({ error: 'DATARA returned an invalid connection token.' });
    }
    if (typeof payload.model !== 'string' || !/^datara-(?:brain|100k|500k|1m|coder-(?:1m|5m|10m)|phase2)$/.test(payload.model)
      || !Number.isInteger(payload.max_tokens) || payload.max_tokens < 1 || payload.max_tokens > 128
      || !Number.isFinite(payload.temperature) || payload.temperature < 0 || payload.temperature > 1.5) {
      return res.status(502).json({ error: 'DATARA returned invalid model settings.' });
    }
    return res.status(200).json({ access_token: payload.access_token, expires_at: payload.expires_at, expires_in: payload.expires_in, scope: 'jarvis-chat', model: payload.model, max_tokens: payload.max_tokens, temperature: payload.temperature });
  } catch {
    return res.status(502).json({ error: 'Could not reach DATARA to complete this connection.' });
  }
};
