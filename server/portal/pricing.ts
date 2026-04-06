/**
 * Centralized pricing logic for seat-based billing.
 *
 * Base: $40/mo — includes Host + 1 Client (2 workstations)
 * Additional Clients: $10/mo each
 * Tablets: $10/mo each
 *
 * Discount phases (applied as Stripe coupons at the subscription level):
 *   founding (first 25 offices): 30% off total, locked for life
 *   early (next 75 offices): 15% off total, locked for life
 *   standard (office 101+): full price
 */

const BASE_PRICE_CENTS = 4000; // $40.00
const SEAT_PRICE_CENTS = 1000; // $10.00
export const MAX_SEATS_PER_TYPE = 30; // Safety cap to protect against accidental over-charge

/**
 * Returns the discount percentage for a given pricing phase.
 */
export function getDiscountPercent(pricingPhase: string): number {
  switch (pricingPhase) {
    case "founding":
      return 30;
    case "early":
      return 15;
    default:
      return 0;
  }
}

/**
 * Returns the number of additional (paid) Client seats beyond the 1 included in base.
 */
export function getAdditionalClientCount(clientSlots: number): number {
  return Math.max(0, clientSlots - 1);
}

/**
 * Calculates the monthly price in cents after applying the phase discount.
 *
 * Formula: ($40 + $10 * additionalClients + $10 * tabletSlots) * (1 - discount%)
 */
export function calculateMonthlyPrice(
  clientSlots: number,
  tabletSlots: number,
  pricingPhase: string,
): number {
  const additionalClients = getAdditionalClientCount(clientSlots);
  const gross = BASE_PRICE_CENTS + additionalClients * SEAT_PRICE_CENTS + tabletSlots * SEAT_PRICE_CENTS;
  const discount = getDiscountPercent(pricingPhase);
  return Math.round(gross * (1 - discount / 100));
}

/**
 * Returns the per-seat price impact in cents (after discount) for adding/removing one seat.
 */
export function seatPriceImpact(pricingPhase: string): number {
  const discount = getDiscountPercent(pricingPhase);
  return Math.round(SEAT_PRICE_CENTS * (1 - discount / 100));
}

/**
 * Determines the pricing phase based on the current count of existing offices.
 * Call this when creating a new office to assign its phase.
 */
export function determinePricingPhase(existingOfficeCount: number): "founding" | "early" | "standard" {
  if (existingOfficeCount < 25) return "founding";
  if (existingOfficeCount < 100) return "early";
  return "standard";
}
