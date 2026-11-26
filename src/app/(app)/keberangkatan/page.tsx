import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getProfile } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { tanggal } from "@/lib/labels";
import { DepartureForm, Toggle } from "./parts";

export default async function KeberangkatanPage({ searchParams }: { searchParams: Promise<{ lihat?: string }> }) {
  const { lihat } = await searchParams;
  const past = lihat === "lalu";
  const me = await getProfile();
  const supabase = await createClient();
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());

  let q = supabase.from("departure_seats").select("*");
  q = past ? q.lt("departure_date", today).order("departure_date", { ascending: false }) : q.gte("departure_date", today).order("departure_date");
  const [{ data: deps }, { data: packages }] = await Promise.all([q, supabase.from("packages").select("id, name").order("name")]);
  const pkgName = Object.fromEntries((packages ?? []).map((p) => [p.id, p.name]));

  const chip = (active: boolean) =>
    `rounded-full px-3 py-1.5 text-sm font-bold ${active ? "bg-navy text-white" : "bg-white text-navy ring-1 ring-navy/15 hover:bg-navy-50"}`;

  return (
    <>
      <PageHeader title="Keberangkatan" subtitle="Jadwal, kuota seat, dan manifest jamaah per grup." />
      {me.role === "admin" && (
        <div className="mb-4">
          <Toggle label="+ Jadwal Baru">
            <h2 className="mb-4 text-lg font-bold">Jadwal keberangkatan baru</h2>
            <DepartureForm packages={packages ?? []} />
          </Toggle>
        </div>
      )}
      <div className="mb-4 flex gap-2">
        <Link href="/keberangkatan" className={chip(!past)}>Akan datang</Link>
        <Link href="/keberangkatan?lihat=lalu" className={chip(past)}>Sudah lewat</Link>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {(deps ?? []).map((d) => {
          const left = Math.max(0, d.seat_quota - d.seats_taken);
          const pct = d.seat_quota ? Math.min(100, Math.round((d.seats_taken / d.seat_quota) * 100)) : 0;
          const days = Math.ceil((new Date(d.departure_date).getTime() - new Date(today).getTime()) / 86400000);
          return (
            <Link key={d.id} href={`/keberangkatan/${d.id}`} className="card block p-5 transition hover:border-gold/50">
              <div className="flex items-start justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wide text-gold">{pkgName[d.package_id] ?? "-"}</p>
                {!past && <span className="badge bg-navy text-white ring-navy">H-{days}</span>}
              </div>
              <h2 className="mt-1 text-lg font-bold leading-tight">{d.name}</h2>
              <p className="text-sm text-navy/60">{tanggal(d.departure_date)} s/d {tanggal(d.return_date)}</p>
              <div className="mt-4 h-2 overflow-hidden rounded-full bg-navy-50">
                <div className={`h-full rounded-full ${left === 0 ? "bg-emerald-600" : "bg-gold"}`} style={{ width: `${pct}%` }} />
              </div>
              <div className="mt-2 flex justify-between text-sm">
                <span><b>{d.seats_taken}</b>/{d.seat_quota} seat terisi</span>
                <span className={left === 0 ? "font-bold text-emerald-700" : left <= 5 ? "font-bold text-rose-700" : "text-navy/60"}>
                  {left === 0 ? "PENUH" : `sisa ${left}`}
                </span>
              </div>
              {d.prospects > 0 && <p className="mt-1 text-xs text-navy/50">+{d.prospects} calon jamaah masih follow-up</p>}
            </Link>
          );
        })}
        {!deps?.length && <p className="text-sm text-navy/60">Belum ada jadwal.</p>}
      </div>
    </>
  );
}
