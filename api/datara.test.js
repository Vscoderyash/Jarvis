import { describe, expect, it, vi } from 'vitest';
import { fetchDataraKnowledge, isValidDataraKey } from './datara.js';

describe('DATARA Brain connection', () => {
  it('accepts DATARA keys and rejects other provider keys', () => {
    expect(isValidDataraKey('dtr_Abcdefghijklmnopqrstuvwxyz0123456789_-')).toBe(true);
    expect(isValidDataraKey('sk_openrouter_key_123456789')).toBe(false);
    expect(isValidDataraKey('dtr_')).toBe(false);
  });

  it('requests bounded retrieval context with DATARA authorization', async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: 'Retrieved facts' } }] }), { status: 200 }));
    const messages = [{ role: 'user', content: 'Who is Ada Lovelace?' }];
    await expect(fetchDataraKnowledge({ key: 'dtr_Abcdefghijklmnopqrstuvwxyz0123456789_-', messages, fetchImpl })).resolves.toBe('Retrieved facts');
    const [url, request] = fetchImpl.mock.calls[0];
    expect(url).toContain('/v1/chat/completions');
    expect(request.headers.Authorization).toBe('Bearer dtr_Abcdefghijklmnopqrstuvwxyz0123456789_-');
    expect(JSON.parse(request.body)).toMatchObject({ model: 'datara-brain', max_tokens: 128, stream: false });
  });

  it('reports rejected credentials without echoing the key', async () => {
    const key = 'dtr_Abcdefghijklmnopqrstuvwxyz0123456789_-';
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ detail: `Invalid key ${key}` }), { status: 401 }));
    await expect(fetchDataraKnowledge({ key, messages: [{ role: 'user', content: 'Hi' }], fetchImpl })).rejects.toThrow('DATARA Brain returned 401: Invalid key [redacted]');
  });
});
