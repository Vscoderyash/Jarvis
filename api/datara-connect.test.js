import { afterEach, describe, expect, it, vi } from 'vitest';
import handler from './datara-connect.js';

function response() {
  return {
    statusCode: 0,
    headers: {},
    payload: null,
    status(code) { this.statusCode = code; return this; },
    setHeader(name, value) { this.headers[name] = value; },
    json(value) { this.payload = value; return this; },
  };
}

describe('DATARA one-time connection exchange', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('exchanges only a valid one-time code and returns a temporary token', async () => {
    const token = 'dta_Abcdefghijklmnopqrstuvwxyz0123456789_-';
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ access_token: token, expires_in: 28800, model: 'datara-coder-1m', max_tokens: 96, temperature: 0.2 }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const res = response();
    await handler({ method: 'POST', headers: {}, body: { code: 'jrc_' + 'a'.repeat(43) } }, res);
    expect(res.statusCode).toBe(200);
    expect(res.payload).toMatchObject({ access_token: token, expires_in: 28800, scope: 'jarvis-chat', model: 'datara-coder-1m', max_tokens: 96, temperature: 0.2 });
    expect(res.headers['Cache-Control']).toBe('private, no-store');
    expect(fetchMock.mock.calls[0][0]).toContain('/api/personal/jarvis/exchange');
  });

  it('rejects malformed codes without contacting DATARA', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const res = response();
    await handler({ method: 'POST', headers: {}, body: { code: 'bad-code' } }, res);
    expect(res.statusCode).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
