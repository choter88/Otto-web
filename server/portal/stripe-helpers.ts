import Stripe from "stripe";
import type { Response } from "express";

/**
 * Retries a Stripe API call with exponential backoff.
 * Only retries on transient errors (429 rate limits, 5xx server errors).
 * Fails immediately on 4xx client errors.
 */
export async function retryStripeCall<T>(
  fn: () => Promise<T>,
  maxRetries = 3,
): Promise<T> {
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastError = err;

      if (attempt === maxRetries) break;

      if (err instanceof Stripe.errors.StripeError) {
        const status = err.statusCode ?? 0;
        // Only retry on rate limits (429) or server errors (5xx)
        if (status === 429 || status >= 500) {
          const delay = Math.min(1000 * 2 ** attempt, 8000);
          await new Promise((resolve) => setTimeout(resolve, delay));
          continue;
        }
      }

      // Non-retryable error — throw immediately
      break;
    }
  }

  throw lastError;
}

/**
 * Maps Stripe error types to appropriate HTTP responses.
 */
export function stripeErrorResponse(res: Response, err: unknown): void {
  if (err instanceof Stripe.errors.StripeError) {
    switch (err.type) {
      case "StripeCardError":
        // Sanitize: don't forward raw Stripe messages that may leak integration details (F-25)
        console.error("Stripe card error:", err.message);
        res.status(402).json({ error: "Your payment method was declined. Please try a different card.", code: "CARD_ERROR" });
        return;
      case "StripeRateLimitError":
        res.status(429).json({ error: "Payment service is busy. Please try again.", code: "RATE_LIMITED" });
        return;
      case "StripeInvalidRequestError":
        console.error("Stripe invalid request:", err.message);
        res.status(400).json({ error: "Payment request could not be processed. Please try again.", code: "INVALID_REQUEST" });
        return;
      case "StripeAuthenticationError":
        console.error("Stripe authentication error — check API keys");
        res.status(500).json({ error: "Payment service configuration error", code: "CONFIG_ERROR" });
        return;
      case "StripeConnectionError":
        res.status(502).json({ error: "Could not reach payment service. Please try again.", code: "CONNECTION_ERROR" });
        return;
      default:
        res.status(500).json({ error: "Payment service error", code: "STRIPE_ERROR" });
        return;
    }
  }

  // Non-Stripe error
  console.error("Unexpected billing error:", err);
  res.status(500).json({ error: "Internal server error", code: "INTERNAL_ERROR" });
}
