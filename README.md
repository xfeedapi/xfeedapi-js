# xfeedapi

[![npm version](https://img.shields.io/npm/v/xfeedapi.svg)](https://www.npmjs.com/package/xfeedapi)
[![Context7](https://img.shields.io/badge/Context7-Indexed-0ea5e9)](https://context7.com/xfeedapi/xfeedapi-js)
[![CI](https://github.com/xfeedapi/xfeedapi-js/actions/workflows/ci.yml/badge.svg)](https://github.com/xfeedapi/xfeedapi-js/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

Official zero-dependency TypeScript & JavaScript SDK for **[XFeedAPI](https://xfeedapi.com)** — Public X (Twitter) Data API with native `fetch` support for **Node.js 18+**, **Bun**, **Deno**, **Cloudflare Workers**, and **Edge runtimes**.

- **Website & Dashboard:** https://xfeedapi.com
- **API Reference & OpenAPI 3.1:** https://xfeedapi.com/docs
- **Pricing & PAYG Credit Packs:** https://xfeedapi.com/pricing
- **x402 Base USDC Docs:** https://xfeedapi.com/docs/x402
- **Hosted MCP Server:** https://mcp.xfeedapi.com/mcp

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

- **37 compatible `/twitter/*` routes** across 24 public read-only actions (`$0.120/1K` timelines, `$0.100/1K` batch IDs, `$0.250/1K` search, `$0.180/1K` single profiles, `$0.030/1K` batch profiles & followers; `50%` off `X-Cache: HIT`; `$0` on errors & Fair Empty).
- **Scope & roadmap:** 37 live compatible public read-only `/twitter/*` routes across 24 actions and Hosted MCP. Managed real-time Author & Keyword Webhooks and SSE/WebSocket streams are in active V2 development (cached REST polling is live today).
- **Trial & Payment:** `5,000` free trial credits (14 days, no card, `0.2 QPS`, `5` search calls/day), paid `4–20 QPS` (`Starter` `$10` to `Volume` `$250`, `+20%` / `30M` credits), `+10%` first top-up bonus on `$25+` packs (cap `250,000 cr`), Whop (Card/Apple Pay), direct Alipay (CNY), NOWPayments Crypto (`+5%`), x402 Base Mainnet USDC.
- **Guides:** [n8n, Dify & MCP Migration](https://xfeedapi.com/docs/n8n-dify-twitter-api-migration) · [Agent Playbook (`/migrate.md`)](https://xfeedapi.com/migrate.md) · [Compare Alternatives (`/vs`)](https://xfeedapi.com/vs) · [Full Migration Guide](https://xfeedapi.com/docs/twitterapi-io-migration)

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
