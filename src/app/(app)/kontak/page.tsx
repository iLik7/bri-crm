import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { STAGES, SOURCES, displayPhone, tanggal } from "@/lib/labels";
import { PageHeader, StageBadge, Initials } from "@/components/ui";

type Search = { q?: string; tahap?: string; paket?: string };

export default async function KontakPage({ searchParams }: { searchParams: Promise<Search> }) {
  const { q = "", tahap = "", paket = "" } = await searchParams;
  const supabase = await createClient();

  let query = supabase
    .from("contacts")
    .select("id, full_name, phone, city, stage, source, created_at, packages(name), departures(name, departure_date), profiles!contacts_assigned_to_fkey(full_name)")
    .order("updated_at", { ascending: false })
    .limit(200);

  const term = q.trim().replace(/[%,()]/g, "");
  if (term) {
    const digits = term.replace(/[^0-9]/g, "");
    const phoneTerm = digits.startsWith("0") ? "62" + digits.slice(1) : digits;
    query = phoneTerm.length >= 4
      ? query.or(`full_name.ilike.%${term}%,phone.ilike.%${phoneTerm}%`)
      : query.or(`full_name.ilike.%${term}%,city.ilike.%${term}%`);
  }
  if (tahap) query = query.eq("stage", tahap);
  if (paket) query = query.eq("package_id", paket);

  const [{ data: contacts, error }, { data: packages }] = await Promise.all([
    query,
    supabase.from("packages").select("id, name").order("name"),
  ]);

  return (
    <>
      <PageHeader title="Kontak & Jamaah" subtitle={`${contacts?.length ?? 0} kontak ditemukan`}>
        <Link href="/kontak/baru" className="btn-primary">+ Kontak Baru</Link>
      </PageHeader>

      <form className="card mb-4 grid gap-3 p-4 sm:grid-cols-[1fr_200px_200px_auto]">
        <input name="q" defaultValue={q} placeholder="Cari nama, no. HP, atau kota..." className="input" />
        <select name="tahap" defaultValue={tahap} className="input">
          <option value="">Semua tahap</option>
          {STAGES.map((s) => (
            <option key={s.key} value={s.key}>{s.label}</option>
          ))}
        </select>
        <select name="paket" defaultValue={paket} className="input">
          <option value="">Semua paket</option>
          {(packages ?? []).map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
        <div className="flex gap-2">
          <button className="btn-primary flex-1">Cari</button>
          {(q || tahap || paket) && <Link href="/kontak" className="btn-ghost">Reset</Link>}
        </div>
      </form>

      {error && <p className="mb-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">Gagal memuat data: {error.message}</p>}

      {/* Tabel (desktop) */}
      <div className="card hidden overflow-hidden md:block">
        <table className="w-full text-sm">
          <thead className="bg-navy-50 text-left text-xs uppercase tracking-wide text-navy/70">
            <tr>
              <th className="px-4 py-3">Nama</th>
              <th className="px-4 py-3">No. HP</th>
              <th className="px-4 py-3">Paket / Keberangkatan</th>
              <th className="px-4 py-3">Tahap</th>
              <th className="px-4 py-3">CS</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-navy/5">
            {(contacts ?? []).map((c) => {
              const pk = c.packages as unknown as { name: string } | null;
              const dp = c.departures as unknown as { name: string; departure_date: string } | null;
              const cs = c.profiles as unknown as { full_name: string } | null;
              return (
                <tr key={c.id} className="hover:bg-cream">
                  <td className="px-4 py-3">
                    <Link href={`/kontak/${c.id}`} className="flex items-center gap-3">
                      <Initials name={c.full_name} />
                      <span>
                        <span className="block font-bold hover:underline">{c.full_name}</span>
                        <span className="text-xs text-navy/60">{c.city ?? "-"} · {SOURCES[c.source]}</span>
                      </span>
                    </Link>
                  </td>
                  <td className="px-4 py-3 tabular-nums">{displayPhone(c.phone)}</td>
                  <td className="px-4 py-3">
                    <span className="block">{pk?.name ?? <span className="text-navy/40">Belum pilih</span>}</span>
                    {dp && <span className="text-xs text-navy/60">{tanggal(dp.departure_date)}</span>}
                  </td>
                  <td className="px-4 py-3"><StageBadge stage={c.stage} /></td>
                  <td className="px-4 py-3 text-navy/70">{cs?.full_name ?? "-"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!contacts?.length && <p className="p-8 text-center text-sm text-navy/60">Tidak ada kontak yang cocok.</p>}
      </div>

      {/* Kartu (HP) */}
      <ul className="space-y-2 md:hidden">
        {(contacts ?? []).map((c) => {
          const pk = c.packages as unknown as { name: string } | null;
          return (
            <li key={c.id}>
              <Link href={`/kontak/${c.id}`} className="card flex items-center gap-3 p-3">
                <Initials name={c.full_name} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold">{c.full_name}</p>
                  <p className="truncate text-xs text-navy/60">{displayPhone(c.phone)} · {pk?.name ?? "Belum pilih paket"}</p>
                </div>
                <StageBadge stage={c.stage} />
              </Link>
            </li>
          );
        })}
        {!contacts?.length && <p className="p-8 text-center text-sm text-navy/60">Tidak ada kontak yang cocok.</p>}
      </ul>
    </>
  );
}
