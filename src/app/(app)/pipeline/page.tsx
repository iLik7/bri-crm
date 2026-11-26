import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getProfile } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import Board, { type Card } from "./board";

type Search = { cs?: string; paket?: string };

export default async function PipelinePage({ searchParams }: { searchParams: Promise<Search> }) {
  const { cs = "", paket = "" } = await searchParams;
  const me = await getProfile();
  const supabase = await createClient();

  let q = supabase
    .from("contacts")
    .select("id, full_name, city, stage, stage_changed_at, tags, packages(name), departures(departure_date), assignee:profiles!contacts_assigned_to_fkey(id, full_name)")
    .order("stage_changed_at", { ascending: true })
    .limit(1000);
  if (cs === "saya") q = q.eq("assigned_to", me.id);
  if (paket) q = q.eq("package_id", paket);

  const [{ data, error }, { data: packages }] = await Promise.all([
    q,
    supabase.from("packages").select("id, name").order("name"),
  ]);

  const cards: Card[] = (data ?? []).map((c) => ({
    id: c.id,
    name: c.full_name,
    city: c.city,
    stage: c.stage,
    since: c.stage_changed_at,
    tags: c.tags ?? [],
    pkg: (c.packages as unknown as { name: string } | null)?.name ?? null,
    depDate: (c.departures as unknown as { departure_date: string } | null)?.departure_date ?? null,
    cs: (c.assignee as unknown as { full_name: string } | null)?.full_name ?? null,
  }));

  const chip = (active: boolean) =>
    `shrink-0 rounded-full px-3 py-1.5 text-sm font-bold ${active ? "bg-navy text-white" : "bg-white text-navy ring-1 ring-navy/15 hover:bg-navy-50"}`;
  const qs = (o: Partial<Search>) => {
    const p = new URLSearchParams({ ...(cs && { cs }), ...(paket && { paket }), ...o } as Record<string, string>);
    for (const [k, v] of [...p]) if (!v) p.delete(k);
    const s = p.toString();
    return s ? `/pipeline?${s}` : "/pipeline";
  };

  return (
    <>
      <PageHeader title="Pipeline Jamaah" subtitle="Geser kartu ke kolom lain untuk pindah tahap. Kartu merah = kelamaan di tahap itu.">
        <Link href="/kontak/baru" className="btn-primary">+ Kontak Baru</Link>
      </PageHeader>
      <div className="-mx-4 mb-4 flex items-center gap-2 overflow-x-auto px-4 pb-1 whitespace-nowrap sm:mx-0 sm:flex-wrap sm:px-0">
        <Link href={qs({ cs: "" })} className={chip(cs !== "saya")}>Semua CS</Link>
        <Link href={qs({ cs: "saya" })} className={chip(cs === "saya")}>Pegangan saya</Link>
        <span className="mx-1 h-5 w-px bg-navy/15" />
        <Link href={qs({ paket: "" })} className={chip(!paket)}>Semua paket</Link>
        {(packages ?? []).map((p) => (
          <Link key={p.id} href={qs({ paket: p.id })} className={chip(paket === p.id)}>{p.name}</Link>
        ))}
      </div>
      {error && <p className="mb-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">Gagal memuat: {error.message}</p>}
      <Board initial={cards} />
    </>
  );
}
