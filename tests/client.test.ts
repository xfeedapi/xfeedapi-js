import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AuthenticationError,
  InsufficientCreditsError,
  PaymentRequiredError,
  RateLimitError,
  XFeedClient,
} from '../src/index.ts';

test('constructor requires API key unless allowUnauthenticated is enabled', () => {
  const prev = process.env.XFEEDAPI_API_KEY;
  delete process.env.XFEEDAPI_API_KEY;
  try {
    assert.throws(() => new XFeedClient(), AuthenticationError);
    const client = new XFeedClient({ allowUnauthenticated: true });
    assert.equal(client.baseUrl, 'https://api.xfeedapi.com');
  } finally {
    if (prev !== undefined) process.env.XFEEDAPI_API_KEY = prev;
  }
});

test('getUserInfo, advancedSearch, and ResponseMeta parsing', async () => {
  const seen: Array<{ url: string; auth: string | null }> = [];
  const mockFetch: typeof globalThis.fetch = async (input, init) => {
    const url = String(input);
    const headers = new Headers(init?.headers);
    seen.push({ url, auth: headers.get('authorization') });

    if (url.includes('/twitter/user/info')) {
      return new Response(
        JSON.stringify({ status: 'success', msg: 'success', data: { userName: 'elonmusk' } }),
        {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            'X-Request-Id': 'req-js-1',
            'X-Cache': 'HIT',
            'X-Credits-Used': '5',
            'X-Credits-Remaining': '99995',
          },
        },
      );
    }

    return new Response(
      JSON.stringify({ status: 'success', msg: 'success', tweets: [{ id: '1', text: 'hello' }] }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  };

  const client = new XFeedClient({ apiKey: 'xf_test_js', fetch: mockFetch });
  const profile = await client.getUserInfo('@elonmusk');
  assert.equal((profile.data as Record<string, unknown>).userName, 'elonmusk');
  assert.equal(client.lastResponseMeta?.cacheStatus, 'HIT');
  assert.equal(client.lastResponseMeta?.creditsUsed, 5);

  const search = await client.advancedSearch('from:openai', {
    queryType: 'Latest',
    fresh: true,
  });
  assert.equal((search.tweets as unknown[]).length, 1);
  assert.match(seen[1]!.url, /fresh=true/);
  assert.equal(seen[0]!.auth, 'Bearer xf_test_js');
});

test('x402 402 PAYMENT-REQUIRED decoding and error classes', async () => {
  const challenge = Buffer.from(
    JSON.stringify({ x402Version: 2, network: 'eip155:8453', amount: '3000' }),
  ).toString('base64');

  const mockFetch: typeof globalThis.fetch = async (input, init) => {
    const url = String(input);
    const headers = new Headers(init?.headers);

    if (url.includes('/twitter/trends')) {
      if (headers.get('payment-signature') === 'sig_ok') {
        return new Response(JSON.stringify({ status: 'success', msg: 'success', trends: [] }), {
          status: 200,
          headers: { 'X-X402-Settled': 'true', 'X-X402-Charged-Usd': '0.0030' },
        });
      }
      return new Response(
        JSON.stringify({ status: 'error', code: 'payment_required', msg: 'Payment required' }),
        { status: 402, headers: { 'PAYMENT-REQUIRED': challenge } },
      );
    }

    if (url.includes('/twitter/user/info')) {
      return new Response(
        JSON.stringify({ status: 'error', code: 'insufficient_credits', msg: 'No credits' }),
        { status: 402 },
      );
    }

    return new Response(
      JSON.stringify({ status: 'error', code: 'rate_limit_exceeded', msg: 'Slow down' }),
      { status: 429, headers: { 'Retry-After': '11' } },
    );
  };

  const client = new XFeedClient({
    apiKey: 'xf_alt',
    authHeader: 'x-api-key',
    fetch: mockFetch,
  });

  await assert.rejects(() => client.getUserInfo('elonmusk'), InsufficientCreditsError);
  await assert.rejects(
    () => client.advancedSearch('ai'),
    (err: unknown) => err instanceof RateLimitError && err.retryAfter === 11,
  );

  const x402Client = new XFeedClient({ allowUnauthenticated: true, fetch: mockFetch });
  await assert.rejects(
    () => x402Client.getTrends(),
    (err: unknown) =>
      err instanceof PaymentRequiredError && err.paymentRequired?.network === 'eip155:8453',
  );

  const ok = await x402Client.getTrends({ paymentSignature: 'sig_ok' });
  assert.equal(ok.status, 'success');
  assert.equal(x402Client.lastResponseMeta?.x402Settled, true);
});
