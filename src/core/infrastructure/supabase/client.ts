import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/core/database/database.types";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl) {
  throw new Error("Missing environment variable: VITE_SUPABASE_URL");
}

if (!supabaseAnonKey) {
  throw new Error("Missing environment variable: VITE_SUPABASE_ANON_KEY");
}

export const supabase = createClient<Database>(
  supabaseUrl,
  supabaseAnonKey,
  {
    auth: {
      storageKey: "ep-learning-auth-token",
      // Use the authorization-code flow with PKCE for browser-based sign-in.
      // An intercepted authorization code cannot be redeemed without the
      // verifier held by this browser session.
      flowType: "pkce",
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
    db: { schema: "public" },
    global: { headers: { "X-Client-Info": "ep-learning" } },
  },
);

export type SupabaseClient = typeof supabase;
