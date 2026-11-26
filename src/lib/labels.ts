export const STAGES = [
  { key: "lead", label: "Lead Baru", color: "bg-slate-100 text-slate-700 ring-slate-300" },
  { key: "dikasih_paket", label: "Sudah Dikasih Paket", color: "bg-sky-50 text-sky-800 ring-sky-200" },
  { key: "follow_up", label: "Tertarik / Follow-up", color: "bg-indigo-50 text-indigo-800 ring-indigo-200" },
  { key: "dp", label: "DP", color: "bg-violet-50 text-violet-800 ring-violet-200" },
  { key: "cicilan", label: "Cicilan", color: "bg-fuchsia-50 text-fuchsia-800 ring-fuchsia-200" },
  { key: "pelunasan", label: "Lunas", color: "bg-emerald-50 text-emerald-800 ring-emerald-200" },
  { key: "dokumen_lengkap", label: "Dokumen Lengkap", color: "bg-teal-50 text-teal-800 ring-teal-200" },
  { key: "berangkat", label: "Berangkat", color: "bg-[#1f2437] text-white ring-[#1f2437]" },
  { key: "alumni", label: "Alumni", color: "bg-[#f3ead3] text-[#7a5d16] ring-[#e2cf9c]" },
] as const;

export type StageKey = (typeof STAGES)[number]["key"];

export const stageInfo = (key: string) => STAGES.find((s) => s.key === key) ?? STAGES[0];

export const SOURCES: Record<string, string> = {
  whatsapp: "WhatsApp",
  instagram: "Instagram",
  tiktok: "TikTok",
  website: "Website",
  pameran: "Pameran",
  referensi: "Referensi / Teman",
  walk_in: "Datang ke Kantor",
  lainnya: "Lainnya",
};

export const DOC_TYPES: { key: string; label: string }[] = [
  { key: "paspor", label: "Paspor" },
  { key: "ktp", label: "KTP" },
  { key: "kk", label: "Kartu Keluarga" },
  { key: "vaksin_meningitis", label: "Vaksin Meningitis" },
  { key: "pas_foto", label: "Pas Foto 4x6" },
  { key: "buku_nikah", label: "Buku Nikah" },
  { key: "akta_lahir", label: "Akta Lahir (anak)" },
];

export const DOC_STATUS: Record<string, { label: string; color: string }> = {
  belum: { label: "Belum", color: "bg-rose-50 text-rose-700 ring-rose-200" },
  diterima: { label: "Diterima", color: "bg-sky-50 text-sky-700 ring-sky-200" },
  terverifikasi: { label: "Terverifikasi", color: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
};

export const PAYMENT_TYPES: Record<string, string> = {
  dp: "DP",
  cicilan: "Cicilan",
  pelunasan: "Pelunasan",
  lainnya: "Lainnya",
};

export const rupiah = (n: number | null | undefined) =>
  "Rp " + new Intl.NumberFormat("id-ID").format(n ?? 0);

export const tanggal = (d: string | null | undefined) =>
  d
    ? new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric" }).format(new Date(d))
    : "-";

export const waktu = (d: string | null | undefined) =>
  d
    ? new Intl.DateTimeFormat("id-ID", {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Asia/Jakarta",
      }).format(new Date(d))
    : "-";

/** Normalisasi nomor HP Indonesia ke format 62xxxx (format WhatsApp). */
export function normalizePhone(input: string): string {
  let p = input.replace(/[^0-9]/g, "");
  if (p.startsWith("0")) p = "62" + p.slice(1);
  else if (p.startsWith("8")) p = "62" + p;
  return p;
}

export const displayPhone = (p: string) =>
  p.startsWith("62") ? "0" + p.slice(2).replace(/(\d{3})(\d{4})(\d+)/, "$1-$2-$3") : p;
