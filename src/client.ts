import {
  APIError,
  AuthenticationError,
  ForbiddenError,
  InsufficientCreditsError,
  NotFoundError,
  PaymentRequiredError,
  RateLimitError,
  ServiceUnavailableError,
  type XFeedErrorOptions,
} from './errors.ts';
import type {
  AdvancedSearchOptions,
  AuthHeaderMode,
  CallOptions,
  CommunityTweetsOptions,
  CursorOptions,
  FollowersOptions,
  JsonRecord,
  ListTweetsOptions,
  ResponseMeta,
  SearchUsersOptions,
  TrendsOptions,
  TweetQuotesOptions,
  TweetRepliesOptions,
  TweetRetweetersOptions,
  TweetThreadContextOptions,
  UserMentionsOptions,
  UserTimelineOptions,
  XFeedClientOptions,
} from './types.ts';

/** Default production XFeedAPI gateway origin. */
export const DEFAULT_BASE_URL: string = 'https://api.xfeedapi.com';
/** Default request timeout in milliseconds. */
export const DEFAULT_TIMEOUT_MS: number = 30_000;
const SDK_USER_AGENT = 'xfeedapi-js/0.1.0';

function readEnvApiKey(): string | undefined {
  const g = globalThis as {
    process?: { env?: Record<string, string | undefined> };
    Deno?: { env?: { get(key: string): string | undefined } };
  };
  if (g.process?.env?.XFEEDAPI_API_KEY) {
    return g.process.env.XFEEDAPI_API_KEY;
  }
  try {
    return g.Deno?.env?.get('XFEEDAPI_API_KEY');
  } catch {
    return undefined;
  }
}

function parseIntHeader(headers: Headers, name: string): number | undefined {
  const raw = headers.get(name);
  if (!raw) return undefined;
  const parsed = Number.parseInt(raw.trim(), 10);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function parseResponseMeta(headers: Headers): ResponseMeta {
  const retryAfter = parseIntHeader(headers, 'retry-after');
  return {
    requestId: headers.get('x-request-id') ?? undefined,
    cacheStatus: headers.get('x-cache') ?? undefined,
    cacheAgeSeconds: parseIntHeader(headers, 'x-cache-age'),
    creditsUsed: parseIntHeader(headers, 'x-credits-used'),
    creditsRemaining: parseIntHeader(headers, 'x-credits-remaining'),
    retryAfter: retryAfter !== undefined && retryAfter >= 0 ? retryAfter : undefined,
    rateLimitLimit: parseIntHeader(headers, 'x-ratelimit-limit'),
    rateLimitRemaining: parseIntHeader(headers, 'x-ratelimit-remaining'),
    rateLimitReset: parseIntHeader(headers, 'x-ratelimit-reset'),
    x402Settled: (headers.get('x-x402-settled') ?? '').trim().toLowerCase() === 'true',
    x402ChargedUsd: headers.get('x-x402-charged-usd') ?? undefined,
    x402TxHash: headers.get('x-x402-tx-hash') ?? undefined,
    paymentResponse:
      headers.get('payment-response') ?? headers.get('x-payment-response') ?? undefined,
  };
}

/** Decode a base64 JSON x402 `PAYMENT-REQUIRED` response header. */
export function decodePaymentRequired(headerValue: string | null | undefined): JsonRecord | undefined {
  if (!headerValue || !headerValue.trim()) return undefined;
  const normalized = headerValue.trim().replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  try {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const text = new TextDecoder().decode(bytes);
    const parsed: unknown = JSON.parse(text);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as JsonRecord;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function requireNonEmpty(value: string, fieldName: string): string {
  if (typeof value !== 'string') {
    throw new TypeError(`${fieldName} must be a string.`);
  }
  const cleaned = value.trim();
  if (!cleaned) {
    throw new RangeError(`${fieldName} must not be empty.`);
  }
  return cleaned;
}

function cleanHandle(value: string, fieldName = 'userName'): string {
  return requireNonEmpty(value, fieldName).replace(/^@+/, '');
}

function normalizeIdList(values: string | readonly string[], fieldName: string): string {
  if (typeof values === 'string') {
    return requireNonEmpty(values, fieldName);
  }
  if (!Array.isArray(values)) {
    throw new TypeError(`${fieldName} must be a string or an array of IDs.`);
  }
  const cleaned = values.map((v) => String(v).trim()).filter(Boolean);
  if (cleaned.length === 0) {
    throw new RangeError(`${fieldName} must contain at least one ID.`);
  }
  return cleaned.join(',');
}

function addUserIdentity(
  params: Record<string, string | undefined>,
  userName?: string,
  userId?: string,
): void {
  const hasName = typeof userName === 'string' && userName.trim().length > 0;
  const hasId = typeof userId === 'string' && userId.trim().length > 0;
  if (!hasName && !hasId) {
    throw new RangeError('Provide either userName or userId.');
  }
  if (hasName && userName) {
    params.userName = cleanHandle(userName, 'userName');
  }
  if (hasId && userId) {
    params.userId = requireNonEmpty(userId, 'userId');
  }
}

async function decodeResponse(
  response: Response,
): Promise<{ data: JsonRecord; meta: ResponseMeta }> {
  const meta = parseResponseMeta(response.headers);
  let parsedBody: JsonRecord | undefined;
  let rawText = '';

  try {
    rawText = await response.text();
    if (rawText) {
      const json: unknown = JSON.parse(rawText);
      if (json && typeof json === 'object' && !Array.isArray(json)) {
        parsedBody = json as JsonRecord;
      }
    }
  } catch {
    parsedBody = undefined;
  }

  if (!response.ok) {
    const nestedError =
      parsedBody?.error && typeof parsedBody.error === 'object' && !Array.isArray(parsedBody.error)
        ? (parsedBody.error as JsonRecord)
        : undefined;

    const code =
      typeof parsedBody?.code === 'string'
        ? parsedBody.code
        : typeof nestedError?.code === 'string'
          ? nestedError.code
          : undefined;

    const rawMsg =
      typeof parsedBody?.msg === 'string' && parsedBody.msg
        ? parsedBody.msg
        : typeof parsedBody?.message === 'string' && parsedBody.message
          ? parsedBody.message
          : typeof nestedError?.message === 'string' && nestedError.message
            ? nestedError.message
            : undefined;

    const message =
      rawMsg ??
      (rawText.trim()
        ? `XFeedAPI returned HTTP ${response.status}: ${rawText.trim().slice(0, 200)}`
        : `XFeedAPI returned HTTP ${response.status}.`);

    const prHeader = response.headers.get('payment-required') ?? undefined;
    const opts: XFeedErrorOptions = {
      statusCode: response.status,
      code,
      requestId: meta.requestId,
      retryAfter: meta.retryAfter,
      creditsUsed: meta.creditsUsed,
      creditsRemaining: meta.creditsRemaining,
      paymentRequired: decodePaymentRequired(prHeader),
      paymentRequiredHeader: prHeader,
      responseBody: parsedBody,
    };

    if (response.status === 401) throw new AuthenticationError(message, opts);
    if (response.status === 402) {
      if (code === 'insufficient_credits' || code === 'credits_exhausted') {
        throw new InsufficientCreditsError(message, opts);
      }
      throw new PaymentRequiredError(message, opts);
    }
    if (response.status === 403) throw new ForbiddenError(message, opts);
    if (response.status === 404) throw new NotFoundError(message, opts);
    if (response.status === 429) throw new RateLimitError(message, opts);
    if (response.status === 503) throw new ServiceUnavailableError(message, opts);
    throw new APIError(message, opts);
  }

  if (!parsedBody) {
    throw new APIError(`XFeedAPI returned invalid or non-object JSON (HTTP ${response.status}).`, {
      statusCode: response.status,
      requestId: meta.requestId,
    });
  }

  return { data: parsedBody, meta };
}

/** Zero-dependency universal `fetch` client for XFeedAPI. */
export class XFeedClient {
  readonly baseUrl: string;
  private readonly apiKey?: string;
  private readonly authHeader: AuthHeaderMode;
  private readonly paymentSignature?: string;
  private readonly timeoutMs: number;
  private readonly defaultHeaders: Record<string, string>;
  private readonly fetchImpl: typeof globalThis.fetch;
  private _lastResponseMeta?: ResponseMeta;

  constructor(options: XFeedClientOptions = {}) {
    const resolvedKey = (options.apiKey ?? readEnvApiKey() ?? '').trim();
    const resolvedSig = options.paymentSignature?.trim();

    if (!resolvedKey && !resolvedSig && !options.allowUnauthenticated) {
      throw new AuthenticationError(
        'Missing XFeedAPI key. Pass { apiKey } or set XFEEDAPI_API_KEY (or set { allowUnauthenticated: true } for x402 probes).',
      );
    }

    const base = (options.baseUrl ?? DEFAULT_BASE_URL).trim().replace(/\/+$/u, '');
    if (!base) {
      throw new RangeError('baseUrl must not be empty.');
    }

    const fetchFn = options.fetch ?? globalThis.fetch;
    if (typeof fetchFn !== 'function') {
      throw new TypeError('No global fetch implementation available; pass options.fetch.');
    }

    this.apiKey = resolvedKey || undefined;
    this.authHeader = options.authHeader ?? 'bearer';
    this.paymentSignature = resolvedSig || undefined;
    this.baseUrl = base;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.fetchImpl = fetchFn;

    const defaultHeaders: Record<string, string> = {
      Accept: 'application/json',
      'User-Agent': SDK_USER_AGENT,
    };
    if (this.apiKey) {
      if (this.authHeader === 'x-api-key') {
        defaultHeaders['X-API-Key'] = this.apiKey;
      } else {
        defaultHeaders.Authorization = `Bearer ${this.apiKey}`;
      }
    }
    if (this.paymentSignature) {
      defaultHeaders['PAYMENT-SIGNATURE'] = this.paymentSignature;
    }
    if (options.headers) {
      Object.assign(defaultHeaders, options.headers);
    }
    this.defaultHeaders = defaultHeaders;
  }

  /** Response headers parsed from the most recent HTTP call. */
  get lastResponseMeta(): ResponseMeta | undefined {
    return this._lastResponseMeta;
  }

  /** Execute a GET request against any `/twitter/*` or `/v1/*` XFeedAPI path. */
  async request(
    path: string,
    options: {
      params?: Record<string, string | undefined>;
      fresh?: boolean;
      paymentSignature?: string;
      headers?: Record<string, string>;
    } = {},
  ): Promise<JsonRecord> {
    const cleanPath = '/' + path.trim().replace(/^\/+/u, '');
    const url = new URL(`${this.baseUrl}${cleanPath}`);

    if (options.params) {
      for (const [k, v] of Object.entries(options.params)) {
        if (v !== undefined && v.trim()) {
          url.searchParams.set(k, v.trim());
        }
      }
    }
    if (options.fresh) {
      url.searchParams.set('fresh', 'true');
    }

    const headers: Record<string, string> = {
      ...this.defaultHeaders,
      ...options.headers,
    };
    if (options.paymentSignature?.trim()) {
      headers['PAYMENT-SIGNATURE'] = options.paymentSignature.trim();
    }

    const controller = new AbortController();
    const timer =
      this.timeoutMs > 0
        ? setTimeout(() => controller.abort(new Error('Request timed out')), this.timeoutMs)
        : undefined;

    try {
      const response = await this.fetchImpl(url.toString(), {
        method: 'GET',
        headers,
        signal: controller.signal,
      });
      this._lastResponseMeta = parseResponseMeta(response.headers);
      const decoded = await decodeResponse(response);
      this._lastResponseMeta = decoded.meta;
      return decoded.data;
    } finally {
      if (timer !== undefined) clearTimeout(timer);
    }
  }

  // --- Users ---

  /** Fetch public X profile metadata by handle (`/twitter/user/info`). */
  async getUserInfo(userName: string, options: CallOptions = {}): Promise<JsonRecord> {
    return this.request('/twitter/user/info', {
      params: { userName: cleanHandle(userName) },
      fresh: options.fresh,
      paymentSignature: options.paymentSignature,
      headers: options.headers,
    });
  }

  /** Fetch public X profile metadata by numeric user ID (`/twitter/user/info_by_id`). */
  async getUserInfoById(userId: string, options: CallOptions = {}): Promise<JsonRecord> {
    return this.request('/twitter/user/info_by_id', {
      params: { userId: requireNonEmpty(userId, 'userId') },
      fresh: options.fresh,
      paymentSignature: options.paymentSignature,
      headers: options.headers,
    });
  }

  /** Batch fetch up to 100 user profiles by ID (`/twitter/user/batch_info_by_ids`). */
  async getUsersByIds(
    userIds: string | readonly string[],
    options: CallOptions = {},
  ): Promise<JsonRecord> {
    return this.request('/twitter/user/batch_info_by_ids', {
      params: { userIds: normalizeIdList(userIds, 'userIds') },
      fresh: options.fresh,
      paymentSignature: options.paymentSignature,
      headers: options.headers,
    });
  }

  /** Retrieve extended account provenance metadata (`/twitter/user_about`). */
  async getUserAbout(userName: string, options: CallOptions = {}): Promise<JsonRecord> {
    return this.request('/twitter/user_about', {
      params: { userName: cleanHandle(userName) },
      fresh: options.fresh,
      paymentSignature: options.paymentSignature,
      headers: options.headers,
    });
  }

  /** Return pinned tweet and recent posts for a user (`/twitter/user/last_tweets`). */
  async getUserLastTweets(options: UserTimelineOptions): Promise<JsonRecord> {
    const params: Record<string, string | undefined> = {};
    addUserIdentity(params, options.userName, options.userId);
    if (options.includeReplies !== undefined) {
      params.includeReplies = String(options.includeReplies);
    }
    if (options.sinceTime !== undefined) params.sinceTime = String(options.sinceTime);
    if (options.untilTime !== undefined) params.untilTime = String(options.untilTime);
    params.cursor = options.cursor;
    return this.request('/twitter/user/last_tweets', {
      params,
      fresh: options.fresh,
      paymentSignature: options.paymentSignature,
      headers: options.headers,
    });
  }

  /** Return a flat tweets array for a user timeline (`/twitter/user/tweet_timeline`). */
  async getUserTimeline(options: UserTimelineOptions): Promise<JsonRecord> {
    const params: Record<string, string | undefined> = {};
    addUserIdentity(params, options.userName, options.userId);
    if (options.includeReplies !== undefined) {
      params.includeReplies = String(options.includeReplies);
    }
    if (options.sinceTime !== undefined) params.sinceTime = String(options.sinceTime);
    if (options.untilTime !== undefined) params.untilTime = String(options.untilTime);
    params.cursor = options.cursor;
    return this.request('/twitter/user/tweet_timeline', {
      params,
      fresh: options.fresh,
      paymentSignature: options.paymentSignature,
      headers: options.headers,
    });
  }

  /** Fetch chronological user posts excluding replies (`/twitter/user/tweets`). */
  async getUserTweets(options: UserTimelineOptions): Promise<JsonRecord> {
    const params: Record<string, string | undefined> = {};
    addUserIdentity(params, options.userName, options.userId);
    if (options.sinceTime !== undefined) params.sinceTime = String(options.sinceTime);
    if (options.untilTime !== undefined) params.untilTime = String(options.untilTime);
    params.cursor = options.cursor;
    return this.request('/twitter/user/tweets', {
      params,
      fresh: options.fresh,
      paymentSignature: options.paymentSignature,
      headers: options.headers,
    });
  }

  /** Fetch posts and replies authored by a user (`/twitter/user/tweets_and_replies`). */
  async getUserTweetsAndReplies(options: UserTimelineOptions): Promise<JsonRecord> {
    const params: Record<string, string | undefined> = {};
    addUserIdentity(params, options.userName, options.userId);
    if (options.sinceTime !== undefined) params.sinceTime = String(options.sinceTime);
    if (options.untilTime !== undefined) params.untilTime = String(options.untilTime);
    params.cursor = options.cursor;
    return this.request('/twitter/user/tweets_and_replies', {
      params,
      fresh: options.fresh,
      paymentSignature: options.paymentSignature,
      headers: options.headers,
    });
  }

  /** Fetch media posts from a user timeline (`/twitter/user/media`). */
  async getUserMedia(options: UserTimelineOptions): Promise<JsonRecord> {
    const params: Record<string, string | undefined> = {};
    addUserIdentity(params, options.userName, options.userId);
    if (options.sinceTime !== undefined) params.sinceTime = String(options.sinceTime);
    if (options.untilTime !== undefined) params.untilTime = String(options.untilTime);
    params.cursor = options.cursor;
    return this.request('/twitter/user/media', {
      params,
      fresh: options.fresh,
      paymentSignature: options.paymentSignature,
      headers: options.headers,
    });
  }

  /** Fetch curated highlighted posts (`/twitter/user/highlights`). */
  async getUserHighlights(options: UserTimelineOptions): Promise<JsonRecord> {
    const params: Record<string, string | undefined> = {};
    addUserIdentity(params, options.userName, options.userId);
    if (options.sinceTime !== undefined) params.sinceTime = String(options.sinceTime);
    if (options.untilTime !== undefined) params.untilTime = String(options.untilTime);
    params.cursor = options.cursor;
    return this.request('/twitter/user/highlights', {
      params,
      fresh: options.fresh,
      paymentSignature: options.paymentSignature,
      headers: options.headers,
    });
  }

  /** List accounts following the target user (`/twitter/user/followers`). */
  async getUserFollowers(options: FollowersOptions): Promise<JsonRecord> {
    const params: Record<string, string | undefined> = {};
    addUserIdentity(params, options.userName, options.userId);
    if (options.pageSize !== undefined) params.pageSize = String(options.pageSize);
    params.cursor = options.cursor;
    return this.request('/twitter/user/followers', {
      params,
      fresh: options.fresh,
      paymentSignature: options.paymentSignature,
      headers: options.headers,
    });
  }

  /** List accounts followed by the target user (`/twitter/user/followings`). */
  async getUserFollowings(options: FollowersOptions): Promise<JsonRecord> {
    const params: Record<string, string | undefined> = {};
    addUserIdentity(params, options.userName, options.userId);
    if (options.pageSize !== undefined) params.pageSize = String(options.pageSize);
    params.cursor = options.cursor;
    return this.request('/twitter/user/followings', {
      params,
      fresh: options.fresh,
      paymentSignature: options.paymentSignature,
      headers: options.headers,
    });
  }

  /** List Blue-verified followers (`/twitter/user/verifiedFollowers`). */
  async getVerifiedFollowers(options: FollowersOptions): Promise<JsonRecord> {
    const params: Record<string, string | undefined> = {};
    addUserIdentity(params, options.userName, options.userId);
    if (options.pageSize !== undefined) params.pageSize = String(options.pageSize);
    params.cursor = options.cursor;
    return this.request('/twitter/user/verifiedFollowers', {
      params,
      fresh: options.fresh,
      paymentSignature: options.paymentSignature,
      headers: options.headers,
    });
  }

  /** Search recent posts mentioning a handle (`/twitter/user/mentions`). */
  async getUserMentions(
    userName: string,
    options: UserMentionsOptions = {},
  ): Promise<JsonRecord> {
    const params: Record<string, string | undefined> = {
      userName: cleanHandle(userName),
      cursor: options.cursor,
    };
    if (options.sinceTime !== undefined) params.sinceTime = String(options.sinceTime);
    if (options.untilTime !== undefined) params.untilTime = String(options.untilTime);
    return this.request('/twitter/user/mentions', {
      params,
      fresh: options.fresh,
      paymentSignature: options.paymentSignature,
      headers: options.headers,
    });
  }

  /** Search public X accounts by keyword (`/twitter/user/search`). */
  async searchUsers(query: string, options: SearchUsersOptions = {}): Promise<JsonRecord> {
    return this.request('/twitter/user/search', {
      params: { query: requireNonEmpty(query, 'query'), cursor: options.cursor },
      fresh: options.fresh,
      paymentSignature: options.paymentSignature,
      headers: options.headers,
    });
  }

  // --- Tweets & Search ---

  /** Batch hydrate up to 50 tweets by ID (`/twitter/tweets`). */
  async getTweetsByIds(
    tweetIds: string | readonly string[],
    options: CallOptions = {},
  ): Promise<JsonRecord> {
    return this.request('/twitter/tweets', {
      params: { tweet_ids: normalizeIdList(tweetIds, 'tweetIds') },
      fresh: options.fresh,
      paymentSignature: options.paymentSignature,
      headers: options.headers,
    });
  }

  /** Retrieve full engagement counts and author object for one tweet (`/twitter/tweet/detail`). */
  async getTweetDetail(tweetId: string, options: CallOptions = {}): Promise<JsonRecord> {
    return this.request('/twitter/tweet/detail', {
      params: { id: requireNonEmpty(tweetId, 'tweetId') },
      fresh: options.fresh,
      paymentSignature: options.paymentSignature,
      headers: options.headers,
    });
  }

  /** Execute X advanced search syntax queries (`/twitter/tweet/advanced_search`). */
  async advancedSearch(query: string, options: AdvancedSearchOptions = {}): Promise<JsonRecord> {
    const params: Record<string, string | undefined> = {
      query: requireNonEmpty(query, 'query'),
      queryType: options.queryType,
      cursor: options.cursor,
    };
    if (options.sinceTime !== undefined) params.sinceTime = String(options.sinceTime);
    if (options.untilTime !== undefined) params.untilTime = String(options.untilTime);
    if (options.pageSize !== undefined) params.pageSize = String(options.pageSize);
    return this.request('/twitter/tweet/advanced_search', {
      params,
      fresh: options.fresh,
      paymentSignature: options.paymentSignature,
      headers: options.headers,
    });
  }

  /** Fetch direct replies to a focal tweet (`/twitter/tweet/replies`). */
  async getTweetReplies(tweetId: string, options: TweetRepliesOptions = {}): Promise<JsonRecord> {
    const params: Record<string, string | undefined> = {
      tweetId: requireNonEmpty(tweetId, 'tweetId'),
      queryType: options.queryType,
      cursor: options.cursor,
    };
    if (options.sinceTime !== undefined) params.sinceTime = String(options.sinceTime);
    if (options.untilTime !== undefined) params.untilTime = String(options.untilTime);
    return this.request('/twitter/tweet/replies', {
      params,
      fresh: options.fresh,
      paymentSignature: options.paymentSignature,
      headers: options.headers,
    });
  }

  /** Fetch surrounding conversation thread context (`/twitter/tweet/thread_context`). */
  async getTweetThreadContext(
    tweetId: string,
    options: TweetThreadContextOptions = {},
  ): Promise<JsonRecord> {
    return this.request('/twitter/tweet/thread_context', {
      params: {
        tweetId: requireNonEmpty(tweetId, 'tweetId'),
        rankingMode: options.rankingMode,
        cursor: options.cursor,
      },
      fresh: options.fresh,
      paymentSignature: options.paymentSignature,
      headers: options.headers,
    });
  }

  /** Search public quote tweets referencing a target tweet ID (`/twitter/tweet/quotes`). */
  async getTweetQuotes(tweetId: string, options: TweetQuotesOptions = {}): Promise<JsonRecord> {
    const params: Record<string, string | undefined> = {
      tweetId: requireNonEmpty(tweetId, 'tweetId'),
      cursor: options.cursor,
    };
    if (options.includeReplies !== undefined) {
      params.includeReplies = String(options.includeReplies);
    }
    if (options.sinceTime !== undefined) params.sinceTime = String(options.sinceTime);
    if (options.untilTime !== undefined) params.untilTime = String(options.untilTime);
    return this.request('/twitter/tweet/quotes', {
      params,
      fresh: options.fresh,
      paymentSignature: options.paymentSignature,
      headers: options.headers,
    });
  }

  /** List public accounts that reposted a given tweet (`/twitter/tweet/retweeters`). */
  async getTweetRetweeters(
    tweetId: string,
    options: TweetRetweetersOptions = {},
  ): Promise<JsonRecord> {
    const params: Record<string, string | undefined> = {
      tweetId: requireNonEmpty(tweetId, 'tweetId'),
      cursor: options.cursor,
    };
    if (options.pageSize !== undefined) params.pageSize = String(options.pageSize);
    return this.request('/twitter/tweet/retweeters', {
      params,
      fresh: options.fresh,
      paymentSignature: options.paymentSignature,
      headers: options.headers,
    });
  }

  // --- Lists, Communities, Trends, Spaces ---

  /** Retrieve public X List metadata (`/twitter/list/info`). */
  async getListInfo(listId: string, options: CallOptions = {}): Promise<JsonRecord> {
    return this.request('/twitter/list/info', {
      params: { listId: requireNonEmpty(listId, 'listId') },
      fresh: options.fresh,
      paymentSignature: options.paymentSignature,
      headers: options.headers,
    });
  }

  /** Fetch recent posts from members of an X List (`/twitter/list/tweets`). */
  async getListTweets(listId: string, options: ListTweetsOptions = {}): Promise<JsonRecord> {
    const params: Record<string, string | undefined> = {
      listId: requireNonEmpty(listId, 'listId'),
      cursor: options.cursor,
    };
    if (options.includeReplies !== undefined) {
      params.includeReplies = String(options.includeReplies);
    }
    if (options.sinceTime !== undefined) params.sinceTime = String(options.sinceTime);
    if (options.untilTime !== undefined) params.untilTime = String(options.untilTime);
    return this.request('/twitter/list/tweets', {
      params,
      fresh: options.fresh,
      paymentSignature: options.paymentSignature,
      headers: options.headers,
    });
  }

  /** List accounts included in an X List (`/twitter/list/members`). */
  async getListMembers(listId: string, options: CursorOptions = {}): Promise<JsonRecord> {
    return this.request('/twitter/list/members', {
      params: { listId: requireNonEmpty(listId, 'listId'), cursor: options.cursor },
      fresh: options.fresh,
      paymentSignature: options.paymentSignature,
      headers: options.headers,
    });
  }

  /** List accounts subscribed to an X List (`/twitter/list/followers`). */
  async getListFollowers(listId: string, options: CursorOptions = {}): Promise<JsonRecord> {
    return this.request('/twitter/list/followers', {
      params: { listId: requireNonEmpty(listId, 'listId'), cursor: options.cursor },
      fresh: options.fresh,
      paymentSignature: options.paymentSignature,
      headers: options.headers,
    });
  }

  /** Fetch public X Community metadata (`/twitter/community/info`). */
  async getCommunityInfo(communityId: string, options: CallOptions = {}): Promise<JsonRecord> {
    return this.request('/twitter/community/info', {
      params: { community_id: requireNonEmpty(communityId, 'communityId') },
      fresh: options.fresh,
      paymentSignature: options.paymentSignature,
      headers: options.headers,
    });
  }

  /** Fetch recent posts published inside an X Community (`/twitter/community/tweets`). */
  async getCommunityTweets(
    communityId: string,
    options: CommunityTweetsOptions = {},
  ): Promise<JsonRecord> {
    const params: Record<string, string | undefined> = {
      community_id: requireNonEmpty(communityId, 'communityId'),
      cursor: options.cursor,
    };
    if (options.sinceTime !== undefined) params.sinceTime = String(options.sinceTime);
    if (options.untilTime !== undefined) params.untilTime = String(options.untilTime);
    return this.request('/twitter/community/tweets', {
      params,
      fresh: options.fresh,
      paymentSignature: options.paymentSignature,
      headers: options.headers,
    });
  }

  /** List public members of an X Community (`/twitter/community/members`). */
  async getCommunityMembers(communityId: string, options: CursorOptions = {}): Promise<JsonRecord> {
    return this.request('/twitter/community/members', {
      params: { community_id: requireNonEmpty(communityId, 'communityId'), cursor: options.cursor },
      fresh: options.fresh,
      paymentSignature: options.paymentSignature,
      headers: options.headers,
    });
  }

  /** Fetch current trending topics (`/twitter/trends`). */
  async getTrends(options: TrendsOptions = {}): Promise<JsonRecord> {
    return this.request('/twitter/trends', {
      params: { tab: options.tab },
      fresh: options.fresh,
      paymentSignature: options.paymentSignature,
      headers: options.headers,
    });
  }

  /** Retrieve X audio Space metadata (`/twitter/spaces/detail`). */
  async getSpaceDetail(spaceId: string, options: CallOptions = {}): Promise<JsonRecord> {
    return this.request('/twitter/spaces/detail', {
      params: { space_id: requireNonEmpty(spaceId, 'spaceId') },
      fresh: options.fresh,
      paymentSignature: options.paymentSignature,
      headers: options.headers,
    });
  }
}
