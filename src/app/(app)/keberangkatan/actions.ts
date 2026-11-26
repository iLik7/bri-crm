"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type DepState = { error?: string; ok?: string } | undefined;

const s = (f: FormData, k: string) => {
  const v = String(f.get(k) ?? "").trim();
  return v === "" ? null : v;
};

export async function saveDeparture(id: string | null, _prev: DepState, f: FormData): Promise<DepState> {
  await requireAdmin();
  const row = {
    package_id: s(f, "package_id"),
    name: s(f, "name") ?? "",
    departure_date: s(f, "departure_date"),
    return_date: s(f, "return_date"),
    seat_quota: Number(s(f, "seat_quota") ?? 0),
    notes: s(f, "notes"),
  };
  if (!row.package_id) return { error: "Pilih paketnya dulu." };
  if (row.name.length < 3) return { error: "Nama jadwal wajib diisi." };
  if (!row.departure_date) return { error: "Tanggal berangkat wajib diisi." };
  if (row.return_date && row.return_date < row.departure_date) return { error: "Tanggal pulang sebelum tanggal berangkat." };
  if (!Number.isFinite(row.seat_quota) || row.seat_quota < 0) return { error: "Kuota seat tidak valid." };

  const supabase = await createClient();
  if (id) {
    const { error } = await supabase.from("departures").update(row).eq("id", id);
    if (error) return { error: error.message };
    revalidatePath(`/keberangkatan/${id}`);
    revalidatePath("/keberangkatan");
    return { ok: "Jadwal diperbarui." };
  }
  const { data, error } = await supabase.from("departures").insert(row).select("id").single();
  if (error) return { error: error.message };
  revalidatePath("/keberangkatan");
  redirect(`/keberangkatan/${data.id}`);
}
