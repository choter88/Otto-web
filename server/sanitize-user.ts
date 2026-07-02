// Strip secrets before sending a user object to any client.
// Centralizes the "never serialize credentials" rule for all auth responses.
export function sanitizeUser<T extends Record<string, any>>(
  user: T,
): Omit<T, "password" | "pinHash"> {
  const { password, pinHash, ...rest } = user;
  return rest;
}
