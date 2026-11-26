"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type KbState = { error?: string; ok?: string } | undefined;

export async function saveKnowledge(id: string | null, _prev: KbState, f: FormData): Promise<KbState> {
  await requireAdmin();
  const category = String(f.get("category") ?? "faq");
  const title = String(f.get("title") ?? "").trim();
  const content = String(f.get("content") ?? "").trim();
  if (!["info", "faq", "aturan"].includes(category)) return { error: "Kategori tidak valid." };
  if (!title || !content) return { error: "Judul dan isi wajib diisi." };
  if (content.length > 4000) return { error: "Isi terlalu panjang (maks 4000 huruf). Pecah jadi beberapa entri." };
  const row = { category, title, content, active: f.get("active") === "on" };
  const supabase = await createClient();
  const { error } = id ? await supabase.from("ai_knowledge").update(row).eq("id", id) : await supabase.from("ai_knowledge").insert(row);
  if (error) return { error: error.message };
  revalidatePath("/ai");
  return { ok: "Tersimpan." };
}

export async function deleteKnowledge(id: string) {
  await requireAdmin();
  const supabase = await createClient();
  await supabase.from("ai_knowledge").delete().eq("id", id);
  revalidatePath("/ai");
}
