import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { createSupabaseBrowserClient } from "@/lib/supabaseClient";
import { resolverContextoIdentidad } from "@/api/supabaseIdentityClient";

const SupabaseAuthContext = createContext(null);

const isParallelAuthEnabled =
  import.meta.env.VITE_SUPABASE_AUTH_PARALLEL_ENABLED === "true";

const getSupabaseConfig = () => ({
  url: import.meta.env.VITE_SUPABASE_URL?.replace(/\/$/, "") || "",
  publishableKey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || "",
});

export function SupabaseAuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [user, setUser] = useState(null);
  const [identityContext, setIdentityContext] = useState(null);
  const [isLoading, setIsLoading] = useState(isParallelAuthEnabled);
  const [isLoadingIdentity, setIsLoadingIdentity] = useState(false);
  const [error, setError] = useState(null);
  const [identityError, setIdentityError] = useState(null);

  const config = useMemo(getSupabaseConfig, []);
  const client = useMemo(() => {
    if (!isParallelAuthEnabled || !config.url || !config.publishableKey) return null;
    return createSupabaseBrowserClient();
  }, [config.publishableKey, config.url]);

  const loadIdentityContext = useCallback(async (accessToken) => {
    if (!accessToken) {
      setIdentityContext(null);
      setIdentityError(null);
      return null;
    }

    setIsLoadingIdentity(true);
    setIdentityError(null);
    try {
      const result = await resolverContextoIdentidad({ accessToken });
      setIdentityContext(result);
      return result;
    } catch (err) {
      setIdentityContext(null);
      setIdentityError(err);
      throw err;
    } finally {
      setIsLoadingIdentity(false);
    }
  }, []);

  const applySession = useCallback(async (nextSession) => {
    setSession(nextSession || null);
    setUser(nextSession?.user || null);
    if (nextSession?.access_token) {
      try {
        await loadIdentityContext(nextSession.access_token);
      } catch {
        // Preserve the authenticated session; operational access remains blocked
        // until the server-backed membership context can be resolved.
      }
    } else {
      setIdentityContext(null);
      setIdentityError(null);
    }
  }, [loadIdentityContext]);

  useEffect(() => {
    if (!isParallelAuthEnabled) {
      setIsLoading(false);
      return undefined;
    }

    if (!client) {
      setError(new Error("SUPABASE_AUTH_NOT_CONFIGURED"));
      setIsLoading(false);
      return undefined;
    }

    let mounted = true;
    const { data: listener } = client.auth.onAuthStateChange((event, nextSession) => {
      if (!mounted || event === "INITIAL_SESSION") return;
      setSession(nextSession || null);
      setUser(nextSession?.user || null);

      // Do not await network calls inside Supabase's auth-state callback.
      Promise.resolve().then(async () => {
        if (!mounted) return;
        if (nextSession?.access_token) {
          try {
            await loadIdentityContext(nextSession.access_token);
          } catch {
            // The identity error is exposed in context; no scope is auto-selected.
          }
        } else {
          setIdentityContext(null);
          setIdentityError(null);
        }
      });
    });

    client.auth.getSession()
      .then(async ({ data, error: sessionError }) => {
        if (!mounted) return;
        if (sessionError) throw sessionError;
        await applySession(data?.session || null);
      })
      .catch((err) => {
        if (mounted) setError(err);
      })
      .finally(() => {
        if (mounted) setIsLoading(false);
      });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, [applySession, client, loadIdentityContext]);

  const signInWithPassword = useCallback(async ({ email, password }) => {
    if (!isParallelAuthEnabled || !client) {
      throw new Error("SUPABASE_PARALLEL_AUTH_DISABLED_OR_NOT_CONFIGURED");
    }
    setError(null);
    const { data, error: signInError } = await client.auth.signInWithPassword({
      email: String(email || "").trim(),
      password,
    });
    if (signInError) {
      setError(signInError);
      throw signInError;
    }
    // The auth-state listener updates session and membership context.
    return data;
  }, [client]);

  const refreshSession = useCallback(async () => {
    if (!client) throw new Error("SUPABASE_PARALLEL_AUTH_DISABLED_OR_NOT_CONFIGURED");
    const { data, error: refreshError } = await client.auth.refreshSession();
    if (refreshError) {
      setError(refreshError);
      throw refreshError;
    }
    // TOKEN_REFRESHED is handled by the auth-state listener.
    return data.session;
  }, [client]);

  const signOut = useCallback(async () => {
    if (!client) throw new Error("SUPABASE_PARALLEL_AUTH_DISABLED_OR_NOT_CONFIGURED");
    const { error: signOutError } = await client.auth.signOut({ scope: "local" });
    if (signOutError) {
      setError(signOutError);
      throw signOutError;
    }
    setSession(null);
    setUser(null);
    setIdentityContext(null);
    setIdentityError(null);
  }, [client]);

  const value = useMemo(() => ({
    enabled: isParallelAuthEnabled,
    configured: Boolean(client),
    client,
    session,
    user,
    accessToken: session?.access_token || null,
    identityContext,
    isLoading,
    isLoadingIdentity,
    error,
    identityError,
    signInWithPassword,
    refreshSession,
    signOut,
    refreshIdentityContext: () => session?.access_token
      ? loadIdentityContext(session.access_token)
      : Promise.reject(new Error("SUPABASE_AUTH_SESSION_REQUIRED")),
  }), [
    client,
    error,
    identityContext,
    identityError,
    isLoading,
    isLoadingIdentity,
    loadIdentityContext,
    refreshSession,
    session,
    signInWithPassword,
    signOut,
    user,
  ]);

  return (
    <SupabaseAuthContext.Provider value={value}>
      {children}
    </SupabaseAuthContext.Provider>
  );
}

export function useSupabaseAuth() {
  const context = useContext(SupabaseAuthContext);
  if (!context) {
    throw new Error("useSupabaseAuth must be used within SupabaseAuthProvider");
  }
  return context;
}
