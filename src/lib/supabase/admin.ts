import "server-only";
import { createClient } from "@supabase/supabase-js";

/** Client dengan service role. HANYA dipakai di server untuk tugas admin (buat user). */
export function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
}
