import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export type Profile = { id: string; full_name: string; role: "admin" | "cs"; active: boolean };

export const getProfile = cache(async (): Promise<Profile> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data } = await supabase
    .from("profiles")
    .select("id, full_name, role, active")
    .eq("id", user.id)
    .single();
  if (!data || !data.active) redirect("/logout?nonaktif=1");
  return data as Profile;
});

export async function requireAdmin(): Promise<Profile> {
  const p = await getProfile();
  if (p.role !== "admin") redirect("/?akses=ditolak");
  return p;
}
