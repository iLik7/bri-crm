"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type PkgState = { error?: string; ok?: string } | undefined;

const s = (f: FormData, k: string) => {
  const v = String(f.get(k) ?? "").trim();
  return v === "" ? null : v;
};
const n = (f: FormData, k: string) => {
  const v = String(f.get(k) ?? "").replace(/[^0-9]/g, "");
  return v === "" ? null : Number(v);
};

export async function savePackage(id: string | null, _prev: PkgState, f: FormData): Promise<PkgState> {
  await requireAdmin();
  const kind = s(f, "kind") ?? "umroh";
  const row = {
    name: s(f, "name") ?? "",
    kind: ["umroh", "haji", "lainnya"].includes(kind) ? kind : "umroh",
    price: n(f, "price") ?? 0,
    duration_days: n(f, "duration_days"),
    hotel_makkah: s(f, "hotel_makkah"),
    hotel_madinah: s(f, "hotel_madinah"),
    airline: s(f, "airline"),
    description: s(f, "description"),
    active: f.get("active") === "on",
  };
  if (row.name.length < 3) return { error: "Nama paket wajib diisi." };
  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("packages").update(row).eq("id", id)
    : await supabase.from("packages").insert(row);
  if (error) return { error: error.message };
  revalidatePath("/paket");
  return { ok: id ? "Paket diperbarui." : "Paket ditambahkan." };
}
