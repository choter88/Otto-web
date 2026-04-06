/**
 * Centralized pricing logic for seat-based billing.
 *
 * Base: $40/mo — includes Host + 1 Client (2 workstations)
 * Additional Clients: $10/mo each
 * Tablets: $10/mo each
 *
 * Discounts are handled entirely through Stripe promotion codes / coupons
 * applied by the user at checkout. No automatic discount logic in the app.
 */

const BASE_PRICE_CENTS = 4000; // $40.00
const SEAT_PRICE_CENTS = 1000; // $10.00
export const MAX_SEATS_PER_TYPE = 30; // Safety cap to protect against accidental over-charge

/**
 * Returns the number of additional (paid) Client seats beyond the 1 included in base.
 */
export function getAdditionalClientCount(clientSlots: number): number {
  return Math.max(0, clientSlots - 1);
}

/**
 * Calculates the monthly price in cents (before any Stripe-level discounts).
 *
 * Formula: $40 + $10 * additionalClients + $10 * tabletSlots
 */
export function calculateMonthlyPrice(
  clientSlots: number,
  tabletSlots: number,
): number {
  const additionalClients = getAdditionalClientCount(clientSlots);
  return BASE_PRICE_CENTS + additionalClients * SEAT_PRICE_CENTS + tabletSlots * SEAT_PRICE_CENTS;
}

/**
 * Returns the per-seat price in cents for adding/removing one seat.
 */
export function seatPriceImpact(): number {
  return SEAT_PRICE_CENTS;
}
