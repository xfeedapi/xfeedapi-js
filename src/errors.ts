/** Options passed when constructing an {@link XFeedError}. */
export type XFeedErrorOptions = {
  statusCode?: number;
  code?: string;
  requestId?: string;
  retryAfter?: number;
  creditsUsed?: number;
  creditsRemaining?: number;
  paymentRequired?: Record<string, unknown>;
  paymentRequiredHeader?: string;
  responseBody?: Record<string, unknown>;
};

/** Base error class for all errors raised by the XFeedAPI SDK. */
export class XFeedError extends Error {
  readonly statusCode?: number;
  readonly code?: string;
  readonly requestId?: string;
  readonly retryAfter?: number;
  readonly creditsUsed?: number;
  readonly creditsRemaining?: number;
  readonly paymentRequired?: Record<string, unknown>;
  readonly paymentRequiredHeader?: string;
  readonly responseBody?: Record<string, unknown>;

  constructor(message: string, options: XFeedErrorOptions = {}) {
    super(message);
    this.name = new.target.name;
    this.statusCode = options.statusCode;
    this.code = options.code;
    this.requestId = options.requestId;
    this.retryAfter = options.retryAfter;
    this.creditsUsed = options.creditsUsed;
    this.creditsRemaining = options.creditsRemaining;
    this.paymentRequired = options.paymentRequired;
    this.paymentRequiredHeader = options.paymentRequiredHeader;
    this.responseBody = options.responseBody;
  }
}

/** Raised when XFeedAPI returns an HTTP 4xx/5xx error response. */
export class APIError extends XFeedError {}

/** Raised when the API key is missing or invalid (HTTP 401). */
export class AuthenticationError extends APIError {}

/** Raised on HTTP 402 (insufficient credits or x402 PAYMENT-REQUIRED challenge). */
export class PaymentRequiredError extends APIError {}

/** Raised when account credits are exhausted (HTTP 402). */
export class InsufficientCreditsError extends PaymentRequiredError {}

/** Raised when account or trial access is restricted (HTTP 403). */
export class ForbiddenError extends APIError {}

/** Raised when an endpoint or resource is not found (HTTP 404). */
export class NotFoundError extends APIError {}

/** Raised when QPS or concurrency limits are exceeded (HTTP 429). */
export class RateLimitError extends APIError {}

/** Raised when the upstream data service is temporarily unavailable (HTTP 503). */
export class ServiceUnavailableError extends APIError {}
