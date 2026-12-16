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

Or in Deno / JSR:

```ts
import { XFeedClient } from 'jsr:@xfeedapi/xfeedapi';
```

Create an API key (`xf_...`) at https://xfeedapi.com (includes **5,000 free trial credits**, no credit card required).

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
