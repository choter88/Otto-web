/**
 * Split a user-entered second factor into the field the MFA API expects.
 * TOTP codes are 6 digits; recovery codes are XXXXX-XXXXX from a no-0/O/1/I
 * alphabet (see server/portal/mfa.ts). A6, 164.312(d).
 */
export function mfaChallengeBody(input: string): { token?: string; recoveryCode?: string } {
  const value = input.trim();
  if (!value) return {};
  const digits = value.replace(/\s/g, "");
  if (/^\d{6}$/.test(digits)) return { token: digits };
  return { recoveryCode: value.toUpperCase() };
}
