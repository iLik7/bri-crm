import "server-only";
import { createClient } from "@/lib/supabase/server";

export async function getFormOptions() {
  const supabase = await createClient();
  const [{ data: packages }, { data: departures }, { data: staff }] = await Promise.all([
    supabase.from("packages").select("id, name").eq("active", true).order("name"),
    supabase.from("departures").select("id, name, package_id, departure_date").order("departure_date"),
    supabase.from("profiles").select("id, full_name").eq("active", true).order("full_name"),
  ]);
  return {
    packages: packages ?? [],
    departures: departures ?? [],
    staff: (staff ?? []).map((s) => ({ id: s.id, name: s.full_name })),
  };
}
