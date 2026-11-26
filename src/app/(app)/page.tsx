import Link from "next/link";
import { getProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { STAGES, tanggal } from "@/lib/labels";
import { PageHeader, StageBadge, Initials } from "@/components/ui";
import { TaskList } from "@/components/tasks";
import { TASK_SELECT, toTaskItems } from "@/lib/tasks";

export default async function Beranda() {
  const profile = await getProfile();
  const supabase = await createClient();

  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
  const [{ data: contacts }, { data: seats }, { data: recent }, { data: myTasks }] = await Promise.all([
    supabase.from("contacts").select("stage"),
    supabase
      .from("departure_seats")
      .select("id, name, departure_date, seat_quota, seats_taken")
      .gte("departure_date", new Date().toISOString().slice(0, 10))
      .order("departure_date")
      .limit(4),
    supabase.from("contacts").select("id, full_name, city, stage, created_at").order("created_at", { ascending: false }).limit(6),
    supabase
      .from("tasks")
      .select(TASK_SELECT)
      .eq("done", false)
      .eq("assigned_to", profile.id)
      .lte("due_date", today)
      .order("due_date")
      .limit(10),
  ]);

  const counts = Object.fromEntries(STAGES.map((s) => [s.key, 0])) as Record<string, number>;
  (contacts ?? []).forEach((c) => (counts[c.stage] = (counts[c.stage] ?? 0) + 1));
  const total = contacts?.length ?? 0;
  const hour = Number(new Intl.DateTimeFormat("en", { hour: "numeric", hour12: false, timeZone: "Asia/Jakarta" }).format(new Date()));
  const salam = hour < 11 ? "Selamat pagi" : hour < 15 ? "Selamat siang" : hour < 18 ? "Selamat sore" : "Selamat malam";

  return (
    <>
      <PageHeader title={`${salam}, ${profile.full_name.split(" ")[0]}`} subtitle="Ringkasan jamaah dan keberangkatan hari ini.">
        <Link href="/kontak/baru" className="btn-primary">+ Kontak Baru</Link>
      </PageHeader>

      <section className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <div className="card col-span-2 bg-navy p-4 text-white sm:col-span-1">
          <p className="text-xs uppercase tracking-wide text-white/60">Total kontak</p>
          <p className="mt-1 text-3xl font-bold">{total}</p>
        </div>
        {STAGES.map((s) => (
          <Link key={s.key} href={`/kontak?tahap=${s.key}`} className="card p-4 transition hover:border-gold/50">
            <p className="text-xs uppercase tracking-wide text-navy/60">{s.label}</p>
            <p className="mt-1 text-2xl font-bold">{counts[s.key]}</p>
          </Link>
        ))}
      </section>

      <section className="card mb-6 p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold">Tugas saya hari ini</h2>
          <Link href="/tugas" className="text-sm text-navy/60 hover:underline">Lihat semua</Link>
        </div>
        <TaskList tasks={toTaskItems(myTasks)} showContact empty="Tidak ada tugas jatuh tempo hari ini. Mantap!" />
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card p-5">
          <h2 className="mb-4 text-lg font-bold">Keberangkatan terdekat</h2>
          <ul className="space-y-4">
            {(seats ?? []).map((d) => {
              const pct = d.seat_quota ? Math.min(100, Math.round((d.seats_taken / d.seat_quota) * 100)) : 0;
              return (
                <li key={d.id}>
                  <div className="flex justify-between text-sm">
                    <span className="font-bold">{d.name}</span>
                    <span className="text-navy/60">{tanggal(d.departure_date)}</span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-navy-50">
                    <div className="h-full rounded-full bg-gold" style={{ width: `${pct}%` }} />
                  </div>
                  <p className="mt-1 text-xs text-navy/60">
                    {d.seats_taken} dari {d.seat_quota} seat terisi, sisa {Math.max(0, d.seat_quota - d.seats_taken)}
                  </p>
                </li>
              );
            })}
            {!seats?.length && <p className="text-sm text-navy/60">Belum ada jadwal keberangkatan.</p>}
          </ul>
        </section>

        <section className="card p-5">
          <h2 className="mb-4 text-lg font-bold">Kontak terbaru</h2>
          <ul className="divide-y divide-navy/5">
            {(recent ?? []).map((c) => (
              <li key={c.id}>
                <Link href={`/kontak/${c.id}`} className="flex items-center gap-3 py-2.5 hover:opacity-80">
                  <Initials name={c.full_name} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold">{c.full_name}</p>
                    <p className="text-xs text-navy/60">{c.city ?? "-"}</p>
                  </div>
                  <StageBadge stage={c.stage} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
