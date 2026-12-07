import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type AuthRole = "PATIENT" | "HOSPITAL" | "ADMIN";

export interface AuthenticatedUser {
  id: string;
  email: string;
  fullName: string;
  role: AuthRole;
  status: "ACTIVE" | "PENDING_APPROVAL" | "SUSPENDED" | "INVITED";
  country: string | null;
  phone: string | null;
  hospitalName: string | null;
  emailVerified: boolean;
  mfaEnabled: boolean;
  createdAt: string;
}

export interface LoginPayload {
  email: string;
  password: string;
  expectedRole: AuthRole;
  rememberMe: boolean;
  mfaCode?: string;
}

export type LoginResult =
  | { ok: true; user: AuthenticatedUser; redirectTo: string }
  | { ok: false; error: string; code?: string; mfaRequired?: boolean };

interface AuthContextValue {
  user: AuthenticatedUser | null;
  loading: boolean;
  refreshSession: () => Promise<AuthenticatedUser | null>;
  login: (payload: LoginPayload) => Promise<LoginResult>;
  logout: () => Promise<void>;
  setAuthenticatedUser: (user: AuthenticatedUser | null) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthenticatedUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshSession = useCallback(async (): Promise<AuthenticatedUser | null> => {
    try {
      const response = await fetch("/api/auth/me", {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!response.ok) {
        setUser(null);
        return null;
      }
      const data = (await response.json()) as { authenticated?: boolean; user?: AuthenticatedUser };
      if (data.authenticated && data.user) {
        setUser(data.user);
        return data.user;
      }
      setUser(null);
      return null;
    } catch {
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshSession();
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        void refreshSession();
      }
    };
    window.addEventListener("pageshow", handlePageShow);
    return () => {
      window.removeEventListener("pageshow", handlePageShow);
    };
  }, [refreshSession]);

  const login = useCallback(async (payload: LoginPayload): Promise<LoginResult> => {
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await response.json().catch(() => ({}))) as {
        authenticated?: boolean;
        user?: AuthenticatedUser;
        redirectTo?: string;
        error?: string;
        code?: string;
        mfaRequired?: boolean;
      };

      if (!response.ok || !data.authenticated || !data.user) {
        return {
          ok: false,
          error: data.error || "Sign in failed. Please check your credentials.",
          code: data.code,
          mfaRequired: Boolean(data.mfaRequired),
        };
      }

      setUser(data.user);
      return {
        ok: true,
        user: data.user,
        redirectTo:
          data.redirectTo ||
          (data.user.role === "PATIENT"
            ? "/patient/dashboard"
            : data.user.role === "HOSPITAL"
              ? "/hospital/dashboard"
              : "/admin/dashboard"),
      };
    } catch {
      return {
        ok: false,
        error: "Unable to reach the CareGo authentication service.",
        code: "network_error",
      };
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
      });
    } catch {
      // Ignore network errors while clearing local session state
    } finally {
      try {
        window.localStorage.removeItem("carego-demo-role");
      } catch {
        // Ignore storage errors
      }
      setUser(null);
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      refreshSession,
      login,
      logout,
      setAuthenticatedUser: setUser,
    }),
    [user, loading, refreshSession, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside <AuthProvider>");
  }
  return ctx;
}
