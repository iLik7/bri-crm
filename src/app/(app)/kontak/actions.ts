"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { decrypt, encrypt, last4 } from "@/lib/crypto";
import { normalizePhone, STAGES, DOC_TYPES, DOC_STATUS, PAYMENT_TYPES, SOURCES } from "@/lib/labels";

export type FormState = { error?: string; ok?: string } | undefined;

const str = (f: FormData, k: string) => {
  const v = String(f.get(k) ?? "").trim();
  return v === "" ? null : v;
};

function contactFields(f: FormData) {
  const stage = str(f, "stage") ?? "lead";
  const source = str(f, "source") ?? "whatsapp";
  if (!STAGES.some((s) => s.key === stage)) throw new Error("Tahap tidak valid");
  if (!(source in SOURCES)) throw new Error("Sumber tidak valid");
  const gender = str(f, "gender");
  return {
    full_name: str(f, "full_name") ?? "",
    phone: normalizePhone(str(f, "phone") ?? ""),
    email: str(f, "email"),
    city: str(f, "city"),
    address: str(f, "address"),
    gender: gender === "L" || gender === "P" ? gender : null,
    birth_date: str(f, "birth_date"),
    source,
    stage,
    package_id: str(f, "package_id"),
    departure_id: str(f, "departure_id"),
    assigned_to: str(f, "assigned_to"),
    passport_expiry: str(f, "passport_expiry"),
    tags: (str(f, "tags") ?? "")
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean),
  };
}

function validate(c: ReturnType<typeof contactFields>): string | null {
  if (c.full_name.length < 2) return "Nama wajib diisi.";
  if (!/^62\d{8,13}$/.test(c.phone)) return "No. HP tidak valid. Contoh: 0812-3456-7890.";
  return null;
}

export async function createContact(_prev: FormState, f: FormData): Promise<FormState> {
  await getProfile();
  const supabase = await createClient();
  let c;
  try {
    c = contactFields(f);
  } catch (e) {
    return { error: (e as Error).message };
  }
  const err = validate(c);
  if (err) return { error: err };

  const { data, error } = await supabase.from("contacts").insert(c).select("id").single();
  if (error) {
    if (error.code === "23505") return { error: "No. HP ini sudah terdaftar sebagai kontak." };
    return { error: "Gagal menyimpan: " + error.message };
  }
  // Buat checklist dokumen kosong
  await supabase.from("documents").insert(DOC_TYPES.map((d) => ({ contact_id: data.id, doc_type: d.key })));
  revalidatePath("/kontak");
  redirect(`/kontak/${data.id}`);
}

export async function updateContact(id: string, _prev: FormState, f: FormData): Promise<FormState> {
  await getProfile();
  const supabase = await createClient();
  let c;
  try {
    c = contactFields(f);
  } catch (e) {
    return { error: (e as Error).message };
  }
  const err = validate(c);
  if (err) return { error: err };
  const { error } = await supabase.from("contacts").update(c).eq("id", id);
  if (error) {
    if (error.code === "23505") return { error: "No. HP ini sudah dipakai kontak lain." };
    return { error: "Gagal menyimpan: " + error.message };
  }
  revalidatePath(`/kontak/${id}`);
  return { ok: "Data tersimpan." };
}

export async function setStage(id: string, stage: string): Promise<{ error?: string }> {
  await getProfile();
  if (!STAGES.some((s) => s.key === stage)) return { error: "Tahap tidak valid" };
  const supabase = await createClient();
  const { error } = await supabase.from("contacts").update({ stage }).eq("id", id);
  if (error) return { error: error.message };
  revalidatePath(`/kontak/${id}`);
  revalidatePath("/pipeline");
  revalidatePath("/");
  return {};
}

export async function setDocStatus(contactId: string, docType: string, status: string) {
  await getProfile();
  if (!DOC_TYPES.some((d) => d.key === docType) || !(status in DOC_STATUS)) return;
  const supabase = await createClient();
  await supabase
    .from("documents")
    .upsert({ contact_id: contactId, doc_type: docType, status }, { onConflict: "contact_id,doc_type" });
  revalidatePath(`/kontak/${contactId}`);
}

export async function addNote(contactId: string, _prev: FormState, f: FormData): Promise<FormState> {
  const me = await getProfile();
  const body = str(f, "body");
  if (!body) return { error: "Catatan masih kosong." };
  const supabase = await createClient();
  const { error } = await supabase.from("contact_notes").insert({ contact_id: contactId, body, author_id: me.id });
  if (error) return { error: error.message };
  revalidatePath(`/kontak/${contactId}`);
  return { ok: "Catatan ditambahkan." };
}

export async function addPayment(contactId: string, _prev: FormState, f: FormData): Promise<FormState> {
  await getProfile();
  const kind = str(f, "kind") ?? "";
  const amount = Number(String(f.get("amount") ?? "").replace(/[^0-9]/g, ""));
  if (!(kind in PAYMENT_TYPES)) return { error: "Jenis pembayaran tidak valid." };
  if (!amount || amount <= 0) return { error: "Nominal wajib diisi." };
  const supabase = await createClient();
  const { error } = await supabase.from("payments").insert({
    contact_id: contactId,
    kind,
    amount,
    paid_at: str(f, "paid_at") ?? undefined,
    note: str(f, "note"),
  });
  if (error) return { error: error.message };
  revalidatePath(`/kontak/${contactId}`);
  return { ok: "Pembayaran dicatat." };
}

/** Simpan data identitas. Dienkripsi di server sebelum masuk database. Field kosong = tidak diubah. */
export async function saveIdentity(contactId: string, _prev: FormState, f: FormData): Promise<FormState> {
  await getProfile();
  const nik = str(f, "nik")?.replace(/\s+/g, "") ?? null;
  const passport = str(f, "passport_number")?.replace(/\s+/g, "").toUpperCase() ?? null;
  const kk = str(f, "kk_number")?.replace(/\s+/g, "") ?? null;
  const mother = str(f, "mother_name");
  const birthPlace = str(f, "birth_place");
  if (nik && !/^\d{16}$/.test(nik)) return { error: "NIK harus 16 digit angka." };
  if (kk && !/^\d{16}$/.test(kk)) return { error: "No. KK harus 16 digit angka." };
  if (passport && !/^[A-Z0-9]{6,9}$/.test(passport)) return { error: "No. paspor tidak valid." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("save_identity", {
    p_contact_id: contactId,
    p_nik_enc: nik ? encrypt(nik) : null,
    p_passport_number_enc: passport ? encrypt(passport) : null,
    p_kk_number_enc: kk ? encrypt(kk) : null,
    p_mother_name_enc: mother ? encrypt(mother) : null,
    p_birth_place: birthPlace,
  });
  if (error) return { error: error.message };
  const patch: Record<string, string> = {};
  if (nik) patch.nik_last4 = last4(nik);
  if (passport) patch.passport_last4 = last4(passport);
  if (Object.keys(patch).length) await supabase.from("contacts").update(patch).eq("id", contactId);
  revalidatePath(`/kontak/${contactId}`);
  return { ok: "Data identitas tersimpan (terenkripsi)." };
}

export type Identity = {
  nik: string | null;
  passport_number: string | null;
  kk_number: string | null;
  mother_name: string | null;
  birth_place: string | null;
};

/** Hanya admin. RLS menolak select kalau bukan admin. Setiap akses dicatat di audit_log. */
export async function revealIdentity(contactId: string): Promise<{ data?: Identity; error?: string }> {
  const me = await getProfile();
  if (me.role !== "admin") return { error: "Hanya admin yang boleh melihat data identitas lengkap." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("jamaah_identity")
    .select("nik_enc, passport_number_enc, kk_number_enc, mother_name_enc, birth_place")
    .eq("contact_id", contactId)
    .maybeSingle();
  if (error) return { error: error.message };
  await supabase.from("audit_log").insert({ actor_id: me.id, action: "lihat_identitas", contact_id: contactId });
  if (!data) return { data: { nik: null, passport_number: null, kk_number: null, mother_name: null, birth_place: null } };
  try {
    return {
      data: {
        nik: decrypt(data.nik_enc),
        passport_number: decrypt(data.passport_number_enc),
        kk_number: decrypt(data.kk_number_enc),
        mother_name: decrypt(data.mother_name_enc),
        birth_place: data.birth_place,
      },
    };
  } catch {
    return { error: "Gagal membuka enkripsi. Cek kunci enkripsi server." };
  }
}

export async function deleteContact(id: string) {
  const me = await getProfile();
  if (me.role !== "admin") return;
  const supabase = await createClient();
  await supabase.from("contacts").delete().eq("id", id);
  revalidatePath("/kontak");
  redirect("/kontak");
}
