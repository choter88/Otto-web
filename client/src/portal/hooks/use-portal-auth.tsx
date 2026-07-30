import { createContext, useContext, ReactNode } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, getCsrfHeader } from "@/lib/queryClient";

type PortalUser = { id: string; email: string; canApproveAccess: boolean; emailVerified: boolean; isSuperAdmin?: boolean; mfaEnabled?: boolean } | null;
// mfaRequired: the password was correct but a second factor is still owed —
// no session is established until it clears (A6, 164.312(d)).
type PortalAuthResult = { pendingApproval?: boolean; message?: string; mfaRequired?: boolean; mfaEnrollmentRequired?: boolean };
type SecondFactor = { token?: string; recoveryCode?: string };

type PortalAuthError = Error & { code?: string };

type PortalAuthContextType = {
  user: PortalUser;
  isLoading: boolean;
  login: (email: string, password: string, secondFactor?: SecondFactor) => Promise<PortalAuthResult>;
  signup: (email: string, password: string) => Promise<PortalAuthResult>;
  logout: () => Promise<void>;
};

const PortalAuthContext = createContext<PortalAuthContextType | null>(null);

async function portalFetch(url: string, options?: RequestInit) {
  const method = (options?.method || "GET").toString().toUpperCase();
  const isMutating = method !== "GET" && method !== "HEAD";
  const res = await fetch(url, {
    ...options,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(isMutating ? getCsrfHeader(document.cookie) : {}),
      ...options?.headers,
    },
  });
  return res;
}

export function PortalAuthProvider({ children }: { children: ReactNode }) {
  const sessionQuery = useQuery<PortalUser>({
    queryKey: ["/portal/api/auth/session"],
    queryFn: async () => {
      const res = await portalFetch("/portal/api/auth/session");
      if (res.status === 401) return null;
      if (!res.ok) return null;
      return res.json();
    },
    staleTime: Infinity,
    retry: false,
  });

  const loginMutation = useMutation({
    mutationFn: async ({ email, password, secondFactor }: { email: string; password: string; secondFactor?: SecondFactor }) => {
      const res = await portalFetch("/portal/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password, ...secondFactor }),
      });
      if (!res.ok) {
        const data = await res.json();
        const error = new Error(data.error || "Login failed") as PortalAuthError;
        error.code = data.code;
        throw error;
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/portal/api/auth/session"] });
    },
  });

  const signupMutation = useMutation({
    mutationFn: async ({ email, password }: { email: string; password: string }) => {
      const res = await portalFetch("/portal/api/auth/signup", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      if (!res.ok) {
        const data = await res.json();
        const error = new Error(data.error || "Signup failed") as PortalAuthError;
        error.code = data.code;
        throw error;
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/portal/api/auth/session"] });
    },
  });

  const logoutMutation = useMutation({
    mutationFn: async () => {
      await portalFetch("/portal/api/auth/logout", { method: "POST" });
    },
    onSuccess: () => {
      // Clear ALL cached data (offices, billing, etc.) so the next login starts fresh
      queryClient.clear();
    },
  });

  const value: PortalAuthContextType = {
    user: sessionQuery.data ?? null,
    isLoading: sessionQuery.isLoading,
    login: async (email, password, secondFactor) => {
      return loginMutation.mutateAsync({ email, password, secondFactor });
    },
    signup: async (email, password) => {
      return signupMutation.mutateAsync({ email, password });
    },
    logout: async () => {
      await logoutMutation.mutateAsync();
    },
  };

  return (
    <PortalAuthContext.Provider value={value}>
      {children}
    </PortalAuthContext.Provider>
  );
}

export function usePortalAuth() {
  const ctx = useContext(PortalAuthContext);
  if (!ctx) throw new Error("usePortalAuth must be used within PortalAuthProvider");
  return ctx;
}
