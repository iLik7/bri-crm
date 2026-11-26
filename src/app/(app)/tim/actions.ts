"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type TeamState = { error?: string; ok?: string } | undefined;

export async function addMember(_prev: TeamState, f: FormData): Promise<TeamState> {
  await requireAdmin();
  const email = String(f.get("email") ?? "").trim().toLowerCase();
  const full_name = String(f.get("full_name") ?? "").trim();
  const password = String(f.get("password") ?? "");
  const role = f.get("role") === "admin" ? "admin" : "cs";
  if (!email || !full_name) return { error: "Nama dan email wajib diisi." };
  if (password.length < 10) return { error: "Kata sandi minimal 10 karakter." };

  const admin = createAdminClient();
  const { error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name },
    app_metadata: { role },
  });
  if (error) return { error: error.message.includes("already") ? "Email ini sudah terdaftar." : error.message };
  revalidatePath("/tim");
  return { ok: `${full_name} ditambahkan. Kasih tahu email & kata sandinya secara langsung (jangan lewat grup).` };
}

export async function updateMember(id: string, patch: { role?: "admin" | "cs"; active?: boolean }) {
  const me = await requireAdmin();
  if (id === me.id) return { error: "Tidak bisa mengubah akun sendiri." };
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update(patch).eq("id", id);
  if (error) return { error: error.message };
  if (patch.active === false) {
    // Paksa keluar dari semua perangkat
    await createAdminClient().auth.admin.signOut(id).catch(() => {});
  }
  revalidatePath("/tim");
  return {};
}

export async function resetPassword(id: string, _prev: TeamState, f: FormData): Promise<TeamState> {
  await requireAdmin();
  const password = String(f.get("password") ?? "");
  if (password.length < 10) return { error: "Minimal 10 karakter." };
  const { error } = await createAdminClient().auth.admin.updateUserById(id, { password });
  if (error) return { error: error.message };
  return { ok: "Kata sandi diganti." };
}
