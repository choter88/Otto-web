// Strip token before sending an invitation object to any client.
// Centralizes the "never serialize tokens" rule for invitation list responses.
export function redactInvitation<T extends Record<string, any>>(
  invitation: T,
): Omit<T, "token"> {
  const { token, ...rest } = invitation;
  return rest;
}
