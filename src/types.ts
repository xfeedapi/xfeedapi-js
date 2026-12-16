/** Header transport mode for API key authentication. */
export type AuthHeaderMode = 'bearer' | 'x-api-key';

/** Configuration options for {@link XFeedClient}. */
export type XFeedClientOptions = {
  /** XFeedAPI key (`xf_...`). Defaults to `process.env.XFEEDAPI_API_KEY` or `Deno.env.get('XFEEDAPI_API_KEY')`. */
  apiKey?: string;
  /** Override base URL (defaults to `https://api.xfeedapi.com`). */
  baseUrl?: string;
  /** Request timeout in milliseconds (defaults to `30000`). */
  timeoutMs?: number;
  /** Select `Authorization: Bearer` (default) or `X-API-Key`. */
  authHeader?: AuthHeaderMode;
  /** Default x402 `PAYMENT-SIGNATURE` header value. */
  paymentSignature?: string;
  /** Allow requests without an API key (e.g. for x402 HTTP 402 challenges). */
  allowUnauthenticated?: boolean;
  /** Additional default headers sent on every request. */
  headers?: Record<string, string>;
  /** Custom `fetch` implementation for testing or specialized runtimes. */
  fetch?: typeof globalThis.fetch;
};

/** Parsed gateway response headers from an XFeedAPI HTTP response. */
export type ResponseMeta = {
  requestId?: string;
  cacheStatus?: string;
  cacheAgeSeconds?: number;
  creditsUsed?: number;
  creditsRemaining?: number;
  retryAfter?: number;
  rateLimitLimit?: number;
  rateLimitRemaining?: number;
  rateLimitReset?: number;
  x402Settled: boolean;
  x402ChargedUsd?: string;
  x402TxHash?: string;
  paymentResponse?: string;
};

/** Per-request options supported by every endpoint method. */
export type CallOptions = {
  /** Set `true` to bypass the gateway cache (`fresh=true`). */
  fresh?: boolean;
  /** Per-request x402 `PAYMENT-SIGNATURE` header. */
  paymentSignature?: string;
  /** Extra request headers. */
  headers?: Record<string, string>;
};

export type UserIdentityOptions = CallOptions & {
  userName?: string;
  userId?: string;
};

export type UserTimelineOptions = UserIdentityOptions & {
  includeReplies?: boolean;
  sinceTime?: number;
  untilTime?: number;
  cursor?: string;
};

export type FollowersOptions = UserIdentityOptions & {
  pageSize?: number;
  cursor?: string;
};

export type UserMentionsOptions = CallOptions & {
  sinceTime?: number;
  untilTime?: number;
  cursor?: string;
};

export type SearchUsersOptions = CallOptions & {
  cursor?: string;
};

export type AdvancedSearchOptions = CallOptions & {
  queryType?: 'Latest' | 'Top' | string;
  sinceTime?: number;
  untilTime?: number;
  pageSize?: number;
  cursor?: string;
};

export type TweetRepliesOptions = CallOptions & {
  queryType?: 'Recency' | 'Relevance' | 'Latest' | 'Likes' | string;
  sinceTime?: number;
  untilTime?: number;
  cursor?: string;
};

export type TweetThreadContextOptions = CallOptions & {
  rankingMode?: 'Recency' | 'Relevance' | 'Likes' | string;
  cursor?: string;
};

export type TweetQuotesOptions = CallOptions & {
  includeReplies?: boolean;
  sinceTime?: number;
  untilTime?: number;
  cursor?: string;
};

export type TweetRetweetersOptions = CallOptions & {
  pageSize?: number;
  cursor?: string;
};

export type ListTweetsOptions = CallOptions & {
  includeReplies?: boolean;
  sinceTime?: number;
  untilTime?: number;
  cursor?: string;
};

export type CursorOptions = CallOptions & {
  cursor?: string;
};

export type CommunityTweetsOptions = CallOptions & {
  sinceTime?: number;
  untilTime?: number;
  cursor?: string;
};

export type TrendsOptions = CallOptions & {
  tab?: 'trending' | 'news' | 'sports' | 'entertainment' | string;
};

export type JsonRecord = Record<string, unknown>;
