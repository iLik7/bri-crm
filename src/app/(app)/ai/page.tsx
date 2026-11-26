import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getProfile } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { AI_MODEL, aiConfigured } from "@/lib/ai";
import { KbForm, KbItem, type Kb } from "./parts";

const CATS = [
  ["info", "Info kantor", "Alamat, jam buka, kontak, legalitas. Dipakai AI saat jamaah tanya hal umum."],
  ["faq", "Tanya-jawab (FAQ)", "Pertanyaan yang sering muncul beserta jawaban resminya."],
  ["aturan", "Aturan untuk AI", "Gaya bahasa atau larangan khusus, misal: jangan sebut nama kompetitor."],
] as const;

export default async function AiPage() {
  const me = await getProfile();
  const isAdmin = me.role === "admin";
  const supabase = await createClient();
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString();
  const [{ data: kb }, { data: usage }] = await Promise.all([
    supabase.from("ai_knowledge").select("id, category, title, content, active").order("title"),
    isAdmin ? supabase.from("ai_usage").select("kind, input_tokens, output_tokens, cache_read_tokens").gte("created_at", monthStart) : Promise.resolve({ data: [] }),
  ]);
  const u = (usage ?? []) as { kind: string; input_tokens: number; output_tokens: number; cache_read_tokens: number }[];
  const inTok = u.reduce((s, r) => s + r.input_tokens, 0);
  const outTok = u.reduce((s, r) => s + r.output_tokens, 0);
  const cacheTok = u.reduce((s, r) => s + r.cache_read_tokens, 0);
  // Perkiraan biaya Claude Opus 5.5: $4/juta token input, $20/juta output, $0.20/juta cache read
  const usd = (inTok * 4 + outTok * 20 + cacheTok * 0.2) / 1_000_000;

  return (
    <>
      <PageHeader title="Asisten AI" subtitle="Bahan yang dipakai AI untuk menulis draf balasan. Data paket diambil otomatis dari menu Paket & Keberangkatan." />
      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <div className="card p-4">
          <p className="text-xs uppercase tracking-wide text-navy/60">Status</p>
          <p className={`mt-1 text-lg font-bold ${aiConfigured() ? "text-emerald-700" : "text-rose-700"}`}>{aiConfigured() ? "Aktif" : "Belum aktif"}</p>
          <p className="text-xs text-navy/50">Model: {AI_MODEL}</p>
        </div>
        {isAdmin && (
          <>
            <div className="card p-4">
              <p className="text-xs uppercase tracking-wide text-navy/60">Pemakaian bulan ini</p>
              <p className="mt-1 text-lg font-bold">{u.length}x</p>
              <p className="text-xs text-navy/50">{u.filter((r) => r.kind === "draft").length} draf, {u.filter((r) => r.kind === "analisis").length} analisis</p>
            </div>
            <div className="card p-4">
              <p className="text-xs uppercase tracking-wide text-navy/60">Perkiraan biaya bulan ini</p>
              <p className="mt-1 text-lg font-bold">${usd.toFixed(2)} <span className="text-sm font-normal text-navy/50">≈ Rp {new Intl.NumberFormat("id-ID").format(Math.round(usd * 16500))}</span></p>
              <p className="text-xs text-navy/50">Perkiraan kasar, cek tagihan asli di console Anthropic.</p>
            </div>
          </>
        )}
      </div>

      <div className="mb-6 rounded-xl bg-navy-50 p-4 text-sm text-navy/80">
        <b>Cara kerja:</b> AI cuma bikin <b>draf</b>, yang kirim tetap CS. AI dilarang menjanjikan diskon, refund, atau harga khusus, dan tidak boleh mengarang info yang tidak ada di sini atau di <Link href="/paket" className="underline">Paket</Link>.
      </div>

      {CATS.map(([key, label, help]) => {
        const items = ((kb ?? []) as Kb[]).filter((k) => k.category === key);
        return (
          <section key={key} className="card mb-4 p-5">
            <h2 className="text-lg font-bold">{label} <span className="text-sm font-normal text-navy/50">({items.length})</span></h2>
            <p className="mb-2 text-xs text-navy/50">{help}</p>
            <ul className="divide-y divide-navy/5">
              {items.map((k) => <KbItem key={k.id} kb={k} isAdmin={isAdmin} />)}
              {!items.length && <li className="py-3 text-sm text-navy/50">Belum ada.</li>}
            </ul>
          </section>
        );
      })}

      {isAdmin && (
        <section className="card p-5">
          <h2 className="mb-3 text-lg font-bold">Tambah pengetahuan</h2>
          <KbForm />
        </section>
      )}
    </>
  );
}
