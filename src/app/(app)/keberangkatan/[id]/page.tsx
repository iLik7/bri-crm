import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getProfile } from "@/lib/auth";
import { StageBadge } from "@/components/ui";
import { DOC_TYPES, displayPhone, rupiah, stageInfo, tanggal } from "@/lib/labels";
import { DepartureForm, ExportCsv, PrintButton, Toggle } from "../parts";

const COMMITTED = ["dp", "cicilan", "pelunasan", "dokumen_lengkap", "berangkat", "alumni"];

export default async function ManifestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const me = await getProfile();
  const supabase = await createClient();

  const [{ data: dep }, { data: jamaah }, { data: packages }] = await Promise.all([
    supabase.from("departure_seats").select("*").eq("id", id).maybeSingle(),
    supabase
      .from("contacts")
      .select("id, full_name, gender, birth_date, phone, city, stage, passport_expiry, tags, assignee:profiles!contacts_assigned_to_fkey(full_name)")
      .eq("departure_id", id)
      .order("full_name"),
    supabase.from("packages").select("id, name, price").order("name"),
  ]);
  if (!dep) notFound();
  const ids = (jamaah ?? []).map((j) => j.id);
  const [{ data: docs }, { data: pays }] = ids.length
    ? await Promise.all([
        supabase.from("documents").select("contact_id, status").in("contact_id", ids),
        supabase.from("contact_payment_summary").select("contact_id, total_paid, package_price").in("contact_id", ids),
      ])
    : [{ data: [] }, { data: [] }];

  const docDone: Record<string, number> = {};
  (docs ?? []).forEach((d) => d.status === "terverifikasi" && (docDone[d.contact_id] = (docDone[d.contact_id] ?? 0) + 1));
  const payMap = Object.fromEntries((pays ?? []).map((p) => [p.contact_id, p]));
  const pkg = (packages ?? []).find((p) => p.id === dep.package_id);

  const committed = (jamaah ?? []).filter((j) => COMMITTED.includes(j.stage));
  const prospects = (jamaah ?? []).filter((j) => !COMMITTED.includes(j.stage));
  const depTime = new Date(dep.departure_date).getTime();
  const age = (b: string | null) => (b ? Math.floor((depTime - new Date(b).getTime()) / (365.25 * 86400000)) : null);
  const passportBad = (e: string | null) => !e || new Date(e).getTime() - depTime < 180 * 86400000;

  const lunas = committed.filter((j) => {
    const p = payMap[j.id];
    return p && p.package_price && p.total_paid >= p.package_price;
  }).length;
  const docsComplete = committed.filter((j) => (docDone[j.id] ?? 0) >= DOC_TYPES.length - 2).length; // buku nikah & akta lahir tidak wajib semua
  const passportIssues = committed.filter((j) => passportBad(j.passport_expiry)).length;
  const omzet = committed.reduce((s, j) => s + Number(payMap[j.id]?.total_paid ?? 0), 0);

  const csv: (string | number)[][] = [
    ["No", "Nama", "L/P", "Umur", "No HP", "Kota", "Tahap", "Dokumen terverifikasi", "Terbayar", "Harga", "Paspor berlaku s/d", "CS"],
    ...committed.map((j, i) => [
      i + 1,
      j.full_name,
      j.gender ?? "",
      age(j.birth_date) ?? "",
      displayPhone(j.phone),
      j.city ?? "",
      stageInfo(j.stage).label,
      `${docDone[j.id] ?? 0}/${DOC_TYPES.length}`,
      Number(payMap[j.id]?.total_paid ?? 0),
      Number(payMap[j.id]?.package_price ?? 0),
      j.passport_expiry ?? "",
      (j.assignee as unknown as { full_name: string } | null)?.full_name ?? "",
    ]),
  ];

  const Row = ({ j, i }: { j: NonNullable<typeof jamaah>[number]; i: number }) => {
    const p = payMap[j.id];
    const pct = p?.package_price ? Math.min(100, Math.round((p.total_paid / p.package_price) * 100)) : 0;
    const dd = docDone[j.id] ?? 0;
    return (
      <tr className="hover:bg-cream">
        <td className="px-3 py-2 text-navy/50">{i + 1}</td>
        <td className="px-3 py-2">
          <Link href={`/kontak/${j.id}`} className="font-bold hover:underline">{j.full_name}</Link>
          {j.tags?.length > 0 && <span className="block text-xs text-navy/50">{j.tags.map((t: string) => `#${t}`).join(" ")}</span>}
        </td>
        <td className="px-3 py-2">{j.gender ?? "-"}</td>
        <td className="px-3 py-2 tabular-nums">{age(j.birth_date) ?? "-"}</td>
        <td className="px-3 py-2 tabular-nums">{displayPhone(j.phone)}</td>
        <td className="px-3 py-2"><StageBadge stage={j.stage} /></td>
        <td className={`px-3 py-2 tabular-nums ${dd >= DOC_TYPES.length - 2 ? "text-emerald-700" : "text-rose-700"}`}>{dd}/{DOC_TYPES.length}</td>
        <td className={`px-3 py-2 tabular-nums ${pct >= 100 ? "font-bold text-emerald-700" : ""}`}>{pct}%</td>
        <td className={`px-3 py-2 tabular-nums ${passportBad(j.passport_expiry) ? "font-bold text-rose-700" : ""}`}>
          {j.passport_expiry ? tanggal(j.passport_expiry) : "Belum ada"}
        </td>
      </tr>
    );
  };

  const head = (
    <thead className="bg-navy-50 text-left text-xs uppercase tracking-wide text-navy/70">
      <tr>
        {["No", "Nama", "L/P", "Umur", "No. HP", "Tahap", "Dokumen", "Bayar", "Paspor s/d"].map((h) => (
          <th key={h} className="px-3 py-2.5">{h}</th>
        ))}
      </tr>
    </thead>
  );

  return (
    <>
      <Link href="/keberangkatan" className="mb-3 inline-block text-sm text-navy/60 hover:underline print:hidden">← Semua keberangkatan</Link>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-gold">{pkg?.name}</p>
          <h1 className="text-2xl font-bold sm:text-3xl">{dep.name}</h1>
          <p className="text-sm text-navy/60">
            {tanggal(dep.departure_date)} s/d {tanggal(dep.return_date)} · {pkg ? rupiah(pkg.price) : ""}
            {dep.notes ? ` · ${dep.notes}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <ExportCsv filename={`manifest-${dep.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.csv`} rows={csv} />
          <PrintButton />
        </div>
      </div>
      {me.role === "admin" && (
        <div className="mb-6 print:hidden">
          <Toggle label="Ubah jadwal">
            <DepartureForm dep={dep} packages={packages ?? []} />
          </Toggle>
        </div>
      )}

      <section className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[
          ["Seat terisi", `${dep.seats_taken}/${dep.seat_quota}`, ""],
          ["Sisa seat", String(Math.max(0, dep.seat_quota - dep.seats_taken)), ""],
          ["Sudah lunas", `${lunas}/${committed.length}`, ""],
          ["Dokumen lengkap", `${docsComplete}/${committed.length}`, ""],
          ["Masalah paspor", String(passportIssues), passportIssues ? "text-rose-700" : ""],
        ].map(([k, v, cls]) => (
          <div key={k} className="card p-4">
            <p className="text-xs uppercase tracking-wide text-navy/60">{k}</p>
            <p className={`mt-1 text-2xl font-bold ${cls}`}>{v}</p>
          </div>
        ))}
      </section>
      {me.role === "admin" && (
        <p className="mb-4 text-sm text-navy/60 print:hidden">Total uang masuk dari grup ini: <b className="text-navy">{rupiah(omzet)}</b></p>
      )}

      <section className="card mb-6 overflow-x-auto">
        <h2 className="px-4 pt-4 text-lg font-bold">Manifest jamaah ({committed.length})</h2>
        <p className="px-4 pb-3 text-xs text-navy/50">Jamaah yang sudah DP ke atas. Paspor merah = belum ada atau habis kurang dari 6 bulan dari tanggal berangkat.</p>
        <table className="w-full min-w-[760px] text-sm">
          {head}
          <tbody className="divide-y divide-navy/5">
            {committed.map((j, i) => <Row key={j.id} j={j} i={i} />)}
          </tbody>
        </table>
        {!committed.length && <p className="p-6 text-center text-sm text-navy/50">Belum ada jamaah yang DP untuk jadwal ini.</p>}
      </section>

      {prospects.length > 0 && (
        <section className="card overflow-x-auto print:hidden">
          <h2 className="px-4 pb-3 pt-4 text-lg font-bold">Calon jamaah ({prospects.length})</h2>
          <table className="w-full min-w-[760px] text-sm">
            {head}
            <tbody className="divide-y divide-navy/5">
              {prospects.map((j, i) => <Row key={j.id} j={j} i={i} />)}
            </tbody>
          </table>
        </section>
      )}
    </>
  );
}
