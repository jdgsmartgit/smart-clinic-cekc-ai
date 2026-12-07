/**
 * Supabase browser client factory.
 * The SDK owns session persistence, refresh and PKCE callback handling.
 * Never place a service_role key in VITE_* variables.
 */
import { createClient } from "@supabase/supabase-js";

export function createSupabaseBrowserClient() {
  const url = import.meta.env.VITE_SUPABASE_URL?.replace(/\/$/, "");
  const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !publishableKey) throw new Error("SUPABASE_CLIENT_NOT_CONFIGURED");

  return createClient(url, publishableKey, {
    auth: {
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: true,
      flowType: "pkce",
    },
  });
}
