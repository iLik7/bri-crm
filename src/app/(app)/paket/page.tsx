import { createClient } from "@/lib/supabase/server";
import { getProfile } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { rupiah } from "@/lib/labels";
import { EditPackage, PackageForm, type Pkg } from "./parts";

export default async function PaketPage() {
  const me = await getProfile();
  const isAdmin = me.role === "admin";
  const supabase = await createClient();
  const [{ data: packages }, { data: counts }] = await Promise.all([
    supabase.from("packages").select("*").order("active", { ascending: false }).order("name"),
    supabase.from("contacts").select("package_id"),
  ]);
  const interest: Record<string, number> = {};
  (counts ?? []).forEach((c) => c.package_id && (interest[c.package_id] = (interest[c.package_id] ?? 0) + 1));

  return (
    <>
      <PageHeader title="Paket" subtitle={isAdmin ? "Kelola daftar paket Umroh & Haji." : "Daftar paket. Hanya admin yang bisa mengubah."} />
      <div className="grid gap-4 lg:grid-cols-2">
        {((packages ?? []) as Pkg[]).map((p) => (
          <article key={p.id} className={`card p-5 ${p.active ? "" : "opacity-60"}`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-gold">{p.kind}{!p.active && " · tidak aktif"}</p>
                <h2 className="text-lg font-bold">{p.name}</h2>
                <p className="text-sm text-navy/60">
                  {p.duration_days ? `${p.duration_days} hari` : "-"} · {p.airline ?? "-"}
                </p>
              </div>
              <p className="text-xl font-bold">{rupiah(p.price)}</p>
            </div>
            <p className="mt-2 text-sm text-navy/70">Hotel: {p.hotel_makkah ?? "-"} / {p.hotel_madinah ?? "-"}</p>
            {p.description && <p className="mt-2 whitespace-pre-wrap text-sm text-navy/60">{p.description}</p>}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-navy/50">{interest[p.id] ?? 0} kontak memilih paket ini</span>
              {isAdmin && <EditPackage pkg={p} />}
            </div>
          </article>
        ))}
      </div>
      {isAdmin && (
        <section className="card mt-6 p-5">
          <h2 className="mb-4 text-lg font-bold">Tambah paket baru</h2>
          <PackageForm />
        </section>
      )}
    </>
  );
}
