"use server";

import { revalidatePath } from "next/cache";
import { getProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type TaskState = { error?: string; ok?: string } | undefined;

function refresh(contactId?: string | null) {
  revalidatePath("/tugas");
  revalidatePath("/");
  if (contactId) revalidatePath(`/kontak/${contactId}`);
}

export async function addTask(contactId: string | null, _prev: TaskState, f: FormData): Promise<TaskState> {
  const me = await getProfile();
  const title = String(f.get("title") ?? "").trim();
  const due = String(f.get("due_date") ?? "").trim() || null;
  const assigned = String(f.get("assigned_to") ?? "").trim() || me.id;
  if (!title) return { error: "Tugas masih kosong." };
  if (title.length > 300) return { error: "Terlalu panjang (maks 300 huruf)." };
  const supabase = await createClient();
  const { error } = await supabase.from("tasks").insert({
    contact_id: contactId,
    title,
    due_date: due,
    assigned_to: assigned,
    created_by: me.id,
  });
  if (error) return { error: error.message };
  refresh(contactId);
  return { ok: "Tugas ditambahkan." };
}

export async function toggleTask(id: string, done: boolean): Promise<{ error?: string }> {
  await getProfile();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tasks")
    .update({ done, done_at: done ? new Date().toISOString() : null })
    .eq("id", id)
    .select("contact_id")
    .single();
  if (error) return { error: error.message };
  refresh(data?.contact_id);
  return {};
}

export async function deleteTask(id: string): Promise<{ error?: string }> {
  await getProfile();
  const supabase = await createClient();
  const { data, error } = await supabase.from("tasks").delete().eq("id", id).select("contact_id");
  if (error) return { error: error.message };
  if (!data?.length) return { error: "Hanya pembuat tugas atau admin yang bisa menghapus." };
  refresh(data[0].contact_id);
  return {};
}
