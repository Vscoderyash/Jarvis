const DATARA_BASE = (process.env.DATARA_BASE_URL || 'https://datara-xi.vercel.app/v1').replace(/\/+$/, '');

function isValidDataraKey(value) {
  return typeof value === 'string' && /^dtr_[A-Za-z0-9_-]{1,196}$/.test(value);
}

async function fetchDataraKnowledge({ key, messages, signal, fetchImpl = fetch }) {
  if (!isValidDataraKey(key)) throw new Error('Enter a valid DATARA API key beginning with dtr_.');
  const response = await fetchImpl(`${DATARA_BASE}/chat/completions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'datara-brain',
      messages: messages.slice(-8).map(message => ({
        role: message.role,
        content: (typeof message.content === 'string' ? message.content : Array.isArray(message.content)
          ? message.content.filter(part => part?.type === 'text' && typeof part.text === 'string').map(part => part.text).join('\n') + '\n[Image content omitted by DATARA Brain retrieval.]'
          : '').slice(0, 8000),
      })),
      max_tokens: 128,
      stream: false,
    }),
    signal,
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = typeof payload.detail === 'string' ? payload.detail
      : typeof payload.error?.message === 'string' ? payload.error.message
        : typeof payload.message === 'string' ? payload.message : '';
    const safeDetail = detail.replace(/[\r\n\t]+/g, ' ').replace(/(?:dtr_[A-Za-z0-9_-]{12,}|Bearer\s+[^\s,]+)/gi, '[redacted]').slice(0, 180);
    throw new Error(`DATARA Brain returned ${response.status}${safeDetail ? `: ${safeDetail}` : ''}`);
  }
  const content = payload.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || !content.trim()) throw new Error('DATARA Brain returned no knowledge for this request.');
  return content.trim().slice(0, 8000);
}

module.exports = { DATARA_BASE, fetchDataraKnowledge, isValidDataraKey };
