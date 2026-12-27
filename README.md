# xfeedapi

[![npm version](https://img.shields.io/npm/v/xfeedapi.svg)](https://www.npmjs.com/package/xfeedapi)
[![Context7](https://img.shields.io/badge/Context7-Indexed-0ea5e9)](https://context7.com/xfeedapi/xfeedapi-js)
[![CI](https://github.com/xfeedapi/xfeedapi-js/actions/workflows/ci.yml/badge.svg)](https://github.com/xfeedapi/xfeedapi-js/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

Official zero-dependency TypeScript & JavaScript SDK for **[XFeedAPI](https://xfeedapi.com)** — Public X (Twitter) Data API with native `fetch` support for **Node.js 18+**, **Bun**, **Deno**, **Cloudflare Workers**, and **Edge runtimes**.

- **Website & Dashboard:** https://xfeedapi.com
- **API Reference & OpenAPI 3.1:** https://xfeedapi.com/docs
- **Real-Time Monitoring & Streams:** [Monitoring & Webhooks](https://xfeedapi.com/docs/x-realtime-monitoring-webhooks) · [SSE & WebSocket Streaming](https://xfeedapi.com/docs/x-streaming-api-sse-websocket) · [Profile & Follow Alerts](https://xfeedapi.com/docs/x-profile-follow-monitoring) · [Migrate twitterapi.io Webhooks](https://xfeedapi.com/docs/migrate-twitterapi-io-webhooks)
- **Pricing & PAYG Credit Packs:** https://xfeedapi.com/pricing
- **x402 Base USDC Docs:** https://xfeedapi.com/docs/x402
- **Hosted MCP v2 Server:** https://mcp.xfeedapi.com/mcp (22 active tools + 3 temporarily unavailable archive tools)

## Installation

```bash
npm install xfeedapi
```

[Create an API key](https://xfeedapi.com/) and set `XFEEDAPI_API_KEY` in your environment. The free trial includes **5,000 credits** and requires no credit card.

### Deno

Save this example as `profile.ts`. Deno imports the published npm package directly.

```ts
import { XFeedClient } from 'npm:xfeedapi@0.1.1';

const client = new XFeedClient();
const profile = await client.getUserInfo('openai');
console.log(profile.data);
```

```bash
deno run --allow-env=XFEEDAPI_API_KEY --allow-net=api.xfeedapi.com profile.ts
```

## Quickstart

```ts
import { XFeedClient } from 'xfeedapi';

const client = new XFeedClient({
  apiKey: process.env.XFEEDAPI_API_KEY, // optional if XFEEDAPI_API_KEY is set
});

// 1. Public user profile
const profile = await client.getUserInfo('elonmusk');
console.log(profile.data, client.lastResponseMeta?.cacheStatus, client.lastResponseMeta?.creditsUsed);

// 2. Advanced X search
const search = await client.advancedSearch('from:openai OR "gpt-5" lang:en', {
  queryType: 'Latest',
});
console.log(search.tweets, search.next_cursor);

// 3. Batch hydrate up to 50 tweets
const batch = await client.getTweetsByIds(['1891234567890123456']);
console.log(batch.tweets);
```

For a multi-page example, open [the pagination guide](https://xfeedapi.com/docs/x-api-rate-limits-pagination-and-payg-cost#request-examples) and select **Offline replay**. Run the TypeScript sample with Node.js 24 to see how three scans can return the same IDs but stop for different reasons. The replay uses simulated responses and needs no API key.

## Migrating from twitterapi.io (HTTP 410)

Effective December 19, 2026, `https://api.twitterapi.io` returns `HTTP 410 Gone` (`service_discontinued`) on every endpoint.

**Option A — 1-line `fetch` swap (zero dependency change):**

```ts
// Before: https://api.twitterapi.io
const baseUrl = process.env.TWITTER_API_BASE_URL ?? 'https://api.xfeedapi.com';
const res = await fetch(`${baseUrl}/twitter/user/info?userName=openai`, {
  headers: { 'X-API-Key': process.env.XFEEDAPI_API_KEY! },
});
```

**Option B — Use the typed `xfeedapi` SDK (`npm install xfeedapi`):**

```ts
import { XFeedClient } from 'xfeedapi';

const client = new XFeedClient({ apiKey: process.env.XFEEDAPI_API_KEY });
const profile = await client.getUserInfo('openai');
```

- **37 compatible `/twitter/*` routes** across 24 public read-only actions plus free `GET /v1/account` (`$0.120/1K` timelines, `$0.100/1K` batch IDs, `$0.250/1K` search, `$0.180/1K` single profiles, `$0.030/1K` batch profiles & followers; `50%` off `X-Cache: HIT`; `$0` on errors & Fair Empty).
- **Scope & Live V2 Streams:** `xfeedapi@0.1.1` provides typed V1 synchronous REST reads. Hosted MCP v2 (`https://mcp.xfeedapi.com/mcp`) offers **22 active tools** (1 free `get_account` + 8 public X reads + 13 V2 monitor/destination/event/delivery tools; 3 archive tools temporarily unavailable). Live V2 Real-Time Monitors & Streams (`stream.xfeedapi.com` SSE/WebSocket, signed HTTPS webhooks, Discord/Slack/Telegram/Feishu/WeCom at `$0` delivery) cover Author Eco 60s (`$1.44/30d`), Author Standard 15s (`$2.88/30d`), Profile Watch 5m (`$1.08/30d`, 9-field diff), and Follow Watch 30m (`$2.16/30d`, page-1 coverage), with new keyword rule creation temporarily closed while `/oapi/x_user_stream/*` author monitoring is live.
- **Trial & Payment:** `5,000` free trial credits (14 days, no card, `0.2 QPS`, `1 RPM` / `5` search calls/day), paid `4–25 QPS` / `6–32` concurrent and `6–60` Search RPM (`Starter` `$10` to `Volume` `$250`, `+20%` / `30M` credits), `+10%` first top-up bonus on `$25+` packs (cap `250,000 cr`), Whop (Card/Apple Pay), direct Alipay (CNY), NOWPayments Crypto (`+5%`), and accountless `x402` Base Mainnet USDC (`$0.0020` lookup / `$0.0060` feed & batch / `$0.0080` search; `$0` errors/empty).
- **Guides:** [Real-Time Monitoring & Webhooks](https://xfeedapi.com/docs/x-realtime-monitoring-webhooks) · [SSE & WebSocket Streaming](https://xfeedapi.com/docs/x-streaming-api-sse-websocket) · [Profile & Follow Monitoring](https://xfeedapi.com/docs/x-profile-follow-monitoring) · [Migrate twitterapi.io Webhooks](https://xfeedapi.com/docs/migrate-twitterapi-io-webhooks) · [n8n, Dify & MCP Migration](https://xfeedapi.com/docs/n8n-dify-twitter-api-migration) · [Agent Playbook (`/migrate.md`)](https://xfeedapi.com/migrate.md) · [Compare Alternatives (`/vs`)](https://xfeedapi.com/vs) · [Full Migration Guide](https://xfeedapi.com/docs/twitterapi-io-migration)

## V2 Real-Time Monitors & SSE Streaming (`stream.xfeedapi.com`)

`xfeedapi@0.1.1` covers V1 synchronous REST reads. To stream live V2 monitor events in Node.js 18+, Bun, Deno, or Edge runtimes (`$10+` Starter 5 streams, `$25+` Builder+ 20 streams, `$0` delivery, 15m/200-event bounded replay + `resync_required` → `GET /v2/events`), call `https://stream.xfeedapi.com/v2/stream` directly with native `fetch`:

```ts
const res = await fetch('https://stream.xfeedapi.com/v2/stream', {
  headers: {
    'X-API-Key': process.env.XFEEDAPI_API_KEY!,
    Accept: 'text/event-stream',
    'Last-Event-ID': '0',
  },
});
if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);

const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
let buffer = '';
while (true) {
  const { done, value } = await reader.read();
  if (done) break;
  buffer += value;
  const blocks = buffer.split('\n\n');
  buffer = blocks.pop() ?? '';
  for (const block of blocks) {
    const dataLine = block.split('\n').find((line) => line.startsWith('data:'));
    if (dataLine) console.log(JSON.parse(dataLine.slice(5).trim()));
  }
}
```

Sellable V2 tiers: Author Eco 60s `200 cr/hr` (`$1.44/30d`), Author Standard 15s `400 cr/hr` (`$2.88/30d`), Profile Watch 5m `150 cr/hr` (`$1.08/30d`), Follow Watch 30m `300 cr/hr` (`$2.16/30d`), optional Replies 5m (`+$3.24/30d`) & Velocity (`+$0.54/30d`), plus `$0` auto-extracted Solana/EVM/cashtag/link signals. See [SSE & WebSocket Streaming](https://xfeedapi.com/docs/x-streaming-api-sse-websocket) for WebSocket 5s first-frame auth, 60s single-use browser tickets, and `/v2/events` backfill.

## Authentication & x402 Base USDC

- Pass `{ apiKey: 'xf_...' }` (sends `Authorization: Bearer xf_...` by default, or `{ authHeader: 'x-api-key' }` for `X-API-Key`).
- For accountless **x402** Base Mainnet USDC pay-per-request settlement, initialize with `{ allowUnauthenticated: true }` and handle `PaymentRequiredError` (`err.paymentRequired`), then retry with `{ paymentSignature }`.

## Error Handling

All API errors inherit from `XFeedError`:
- `AuthenticationError` (missing key or HTTP `401`)
- `PaymentRequiredError` / `InsufficientCreditsError` (HTTP `402` + decoded `paymentRequired` challenge)
- `ForbiddenError` (HTTP `403`)
- `NotFoundError` (HTTP `404`)
- `RateLimitError` (HTTP `429`, includes `.retryAfter` seconds)
- `ServiceUnavailableError` (HTTP `503`)
- `APIError` (all other HTTP error statuses)

## License

[MIT](LICENSE)
