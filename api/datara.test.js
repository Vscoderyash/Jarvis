import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_DATARA_CHAT_MODEL, buildDataraChatRequest, dataraChatText, fetchDataraKnowledge, isValidDataraKey, verifyDataraKey } from './datara.js';

describe('DATARA Brain connection', () => {
  it('defaults JARVIS chat to the conversational DATARA checkpoint', () => {
    expect(DEFAULT_DATARA_CHAT_MODEL).toBe('datara-coder-10m');
  });

  it('accepts DATARA keys and rejects other provider keys', () => {
    expect(isValidDataraKey('dtr_Abcdefghijklmnopqrstuvwxyz0123456789_-')).toBe(true);
    expect(isValidDataraKey('dta_Abcdefghijklmnopqrstuvwxyz0123456789_-')).toBe(true);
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

  it('extracts a regular DATARA JSON chat reply for JARVIS output', () => {
    expect(dataraChatText({ choices: [{ message: { content: 'Hello from DATARA.' } }] })).toBe('Hello from DATARA.');
    expect(dataraChatText({ choices: [] })).toBe('');
  });

  it('sends DATARA bounded, non-streaming chat requests', () => {
    const request = buildDataraChatRequest({ model: 'datara-coder-1m', messages: [{ role: 'user', content: 'x'.repeat(9000) }], maxTokens: 500, temperature: 4 });
    expect(request).toMatchObject({ model: 'datara-coder-1m', max_tokens: 128, temperature: 1.5, stream: false });
    expect(request.messages[0].content).toHaveLength(8000);
  });

  it('validates a key against DATARA personal account before connecting', async () => {
    const key = 'dtr_Abcdefghijklmnopqrstuvwxyz0123456789_-';
    const fetchImpl = vi.fn(async () => new Response('{}', { status: 200 }));
    await expect(verifyDataraKey(key, fetchImpl)).resolves.toBe(true);
    const [url, request] = fetchImpl.mock.calls[0];
    expect(url).toContain('/api/personal/me');
    expect(request.headers.Authorization).toBe(`Bearer ${key}`);
    await expect(verifyDataraKey('bad-key', fetchImpl)).resolves.toBe(false);
  });

  it('verifies temporary JARVIS tokens through the scoped DATARA endpoint', async () => {
    const token = 'dta_Abcdefghijklmnopqrstuvwxyz0123456789_-';
    const fetchImpl = vi.fn(async () => new Response('{}', { status: 200 }));
    await expect(verifyDataraKey(token, fetchImpl)).resolves.toBe(true);
    expect(fetchImpl.mock.calls[0][0]).toContain('/api/personal/jarvis/verify');
    expect(fetchImpl.mock.calls[0][1].method).toBe('POST');
  });
});
