import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getProfile } from "@/lib/auth";
import { getFormOptions } from "@/lib/options";
import ContactForm from "@/components/contact-form";
import { Initials, StageBadge } from "@/components/ui";
import { SOURCES, PAYMENT_TYPES, displayPhone, rupiah, tanggal, waktu } from "@/lib/labels";
import { updateContact } from "../actions";
import { AddTaskForm, TaskList } from "@/components/tasks";
import { TASK_SELECT, toTaskItems } from "@/lib/tasks";
import { StagePicker, DocChecklist, NoteForm, PaymentForm, IdentityPanel, DeleteButton, OpenChatButton } from "./parts";

function Section({ title, children, right }: { title: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <section className="card p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold">{title}</h2>
        {right}
      </div>
      {children}
    </section>
  );
}

export default async function ProfilJamaah({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ubah?: string }>;
}) {
  const { id } = await params;
  const { ubah } = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const me = await getProfile();
  const supabase = await createClient();

  const [{ data: c }, { data: docs }, { data: payments }, { data: notes }, { data: tasks }, opts] = await Promise.all([
    supabase
      .from("contacts")
      .select("*, packages(name, price, hotel_makkah, hotel_madinah, airline, duration_days), departures(name, departure_date, return_date), assignee:profiles!contacts_assigned_to_fkey(full_name)")
      .eq("id", id)
      .maybeSingle(),
    supabase.from("documents").select("doc_type, status").eq("contact_id", id),
    supabase.from("payments").select("id, kind, amount, paid_at, note").eq("contact_id", id).order("paid_at"),
    supabase
      .from("contact_notes")
      .select("id, body, created_at, author:profiles!contact_notes_author_id_fkey(full_name)")
      .eq("contact_id", id)
      .order("created_at", { ascending: false }),
    supabase.from("tasks").select(TASK_SELECT).eq("contact_id", id).order("done").order("due_date", { nullsFirst: false }).limit(50),
    getFormOptions(),
  ]);
  const { data: convRow } = await supabase.from("conversations").select("id").eq("contact_id", id).maybeSingle();
  const { data: recentMsgs } = convRow
    ? await supabase.from("messages").select("id, direction, body, kind, created_at").eq("conversation_id", convRow.id).order("created_at", { ascending: false }).limit(6)
    : { data: [] as { id: string; direction: string; body: string | null; kind: string; created_at: string }[] };
  if (!c) notFound();

  const pkg = c.packages as { name: string; price: number; hotel_makkah: string | null; hotel_madinah: string | null; airline: string | null; duration_days: number | null } | null;
  const dep = c.departures as { name: string; departure_date: string; return_date: string | null } | null;
  const assignee = c.assignee as { full_name: string } | null;
  const docMap = Object.fromEntries((docs ?? []).map((d) => [d.doc_type, d.status]));
  const paid = (payments ?? []).reduce((s, p) => s + Number(p.amount), 0);
  const price = pkg?.price ?? 0;
  const pct = price ? Math.min(100, Math.round((paid / price) * 100)) : 0;
  const editing = ubah === "1";
  const daysToGo = dep ? Math.ceil((new Date(dep.departure_date).getTime() - Date.now()) / 86400000) : null;
  const passportWarn =
    c.passport_expiry && dep
      ? new Date(c.passport_expiry).getTime() - new Date(dep.departure_date).getTime() < 180 * 86400000
      : false;

  return (
    <>
      <Link href="/kontak" className="mb-3 inline-block text-sm text-navy/60 hover:underline">← Kembali ke daftar</Link>

      {/* Header */}
      <div className="card mb-6 p-5">
        <div className="flex flex-wrap items-start gap-4">
          <Initials name={c.full_name} />
          <div className="min-w-0 flex-1 basis-56">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold">{c.full_name}</h1>
              <StageBadge stage={c.stage} />
            </div>
            <p className="mt-1 text-sm text-navy/60">
              {displayPhone(c.phone)} · {c.city ?? "Kota belum diisi"} · dari {SOURCES[c.source]} · CS: {assignee?.full_name ?? "-"}
            </p>
            {c.tags?.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1">
                {c.tags.map((t: string) => (
                  <span key={t} className="badge bg-cream text-navy/70 ring-navy/10">#{t}</span>
                ))}
              </div>
            )}
          </div>
          <div className="flex w-full gap-2 sm:w-auto">
            <a href={`https://wa.me/${c.phone}`} target="_blank" rel="noopener noreferrer" className="btn-success">Chat WA</a>
            <Link href={editing ? `/kontak/${id}` : `/kontak/${id}?ubah=1`} className="btn-ghost">{editing ? "Selesai ubah" : "Ubah data"}</Link>
          </div>
        </div>
        <div className="mt-5">
          <p className="label">Tahap pipeline (klik untuk pindah)</p>
          <StagePicker id={id} stage={c.stage} />
        </div>
      </div>

      {editing && (
        <div className="card mb-6 p-5">
          <h2 className="mb-4 text-lg font-bold">Ubah data kontak</h2>
          <ContactForm action={updateContact.bind(null, id)} values={c} {...opts} />
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Section title="Paket & keberangkatan">
            {pkg ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <p className="font-bold">{pkg.name}</p>
                  <p className="text-sm text-navy/60">{pkg.duration_days ? `${pkg.duration_days} hari · ` : ""}{pkg.airline ?? ""}</p>
                  <p className="mt-1 text-sm text-navy/60">Hotel: {pkg.hotel_makkah ?? "-"} / {pkg.hotel_madinah ?? "-"}</p>
                  <p className="mt-2 text-lg font-bold text-gold">{rupiah(pkg.price)}</p>
                </div>
                <div className="rounded-lg bg-cream p-3">
                  {dep ? (
                    <>
                      <Link href={`/keberangkatan/${c.departure_id}`} className="text-sm font-bold hover:underline">{dep.name}</Link>
                      <p className="text-sm text-navy/60">{tanggal(dep.departure_date)} s/d {tanggal(dep.return_date)}</p>
                      {daysToGo !== null && daysToGo >= 0 && (
                        <p className="mt-2 text-2xl font-bold">H-{daysToGo}</p>
                      )}
                    </>
                  ) : (
                    <p className="text-sm text-navy/60">Jadwal keberangkatan belum dipilih.</p>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-sm text-navy/60">Belum memilih paket. Klik &quot;Ubah data&quot; untuk memilih.</p>
            )}
          </Section>

          <Section title="Tugas & pengingat">
            <AddTaskForm contactId={id} staff={opts.staff} meId={me.id} />
            <div className="mt-3">
              <TaskList tasks={toTaskItems(tasks)} empty="Belum ada tugas untuk jamaah ini." />
            </div>
          </Section>

          <Section title="Pembayaran" right={<PaymentForm id={id} />}>
            <div className="mb-4">
              <div className="flex justify-between text-sm">
                <span>Terbayar <b>{rupiah(paid)}</b>{price ? ` dari ${rupiah(price)}` : ""}</span>
                {price > 0 && <span className="font-bold">{pct}%</span>}
              </div>
              {price > 0 && (
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-navy-50">
                  <div className={`h-full rounded-full ${pct >= 100 ? "bg-emerald-600" : "bg-gold"}`} style={{ width: `${pct}%` }} />
                </div>
              )}
              {price > paid && <p className="mt-1 text-xs text-navy/60">Sisa {rupiah(price - paid)}</p>}
            </div>
            {payments?.length ? (
              <table className="w-full text-sm">
                <tbody className="divide-y divide-navy/5">
                  {payments.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2 text-navy/60">{tanggal(p.paid_at)}</td>
                      <td className="py-2">{PAYMENT_TYPES[p.kind]}{p.note ? <span className="text-navy/50"> · {p.note}</span> : null}</td>
                      <td className="py-2 text-right font-bold tabular-nums">{rupiah(p.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="text-sm text-navy/60">Belum ada pembayaran.</p>
            )}
          </Section>

          <Section title="Catatan internal">
            <NoteForm id={id} />
            <ul className="mt-4 space-y-3">
              {(notes ?? []).map((n) => (
                <li key={n.id} className="rounded-lg bg-cream p-3">
                  <p className="whitespace-pre-wrap text-sm">{n.body}</p>
                  <p className="mt-1 text-xs text-navy/50">
                    {(n.author as unknown as { full_name: string } | null)?.full_name ?? "?"} · {waktu(n.created_at)}
                  </p>
                </li>
              ))}
            </ul>
          </Section>

          <Section title="Chat WhatsApp terakhir" right={<OpenChatButton contactId={id} />}>
            {recentMsgs?.length ? (
              <ul className="space-y-2">
                {[...recentMsgs].reverse().map((m) => (
                  <li key={m.id} className={`flex ${m.direction === "out" ? "justify-end" : ""}`}>
                    <span className={`max-w-[85%] rounded-lg px-3 py-1.5 text-sm ${m.direction === "out" ? "bg-[#d9fdd3]" : "bg-cream"}`}>
                      <span className="whitespace-pre-wrap">{m.body ?? `[${m.kind}]`}</span>
                      <span className="block text-right text-[10px] text-navy/40">{waktu(m.created_at)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-navy/60">Belum ada chat.</p>
            )}
          </Section>
        </div>

        <div className="space-y-6">
          <Section title="Dokumen">
            {passportWarn && (
              <p className="mb-3 rounded-lg bg-rose-50 p-2 text-xs text-rose-700">
                Paspor habis {tanggal(c.passport_expiry)}, kurang dari 6 bulan dari tanggal berangkat. Perlu perpanjang.
              </p>
            )}
            <DocChecklist id={id} docs={docMap} />
          </Section>
          <Section title="Identitas (rahasia)">
            <IdentityPanel id={id} isAdmin={me.role === "admin"} nikLast4={c.nik_last4} passportLast4={c.passport_last4} />
          </Section>
          <Section title="Info lain">
            <dl className="space-y-1.5 text-sm">
              {[
                ["Jenis kelamin", c.gender === "L" ? "Laki-laki" : c.gender === "P" ? "Perempuan" : "-"],
                ["Tgl lahir", tanggal(c.birth_date)],
                ["Email", c.email ?? "-"],
                ["Alamat", c.address ?? "-"],
                ["Paspor berlaku s/d", tanggal(c.passport_expiry)],
                ["Masuk sejak", tanggal(c.created_at)],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3">
                  <dt className="text-navy/60">{k}</dt>
                  <dd className="text-right">{v}</dd>
                </div>
              ))}
            </dl>
          </Section>
          {me.role === "admin" && (
            <div className="px-1"><DeleteButton id={id} name={c.full_name} /></div>
          )}
        </div>
      </div>
    </>
  );
}
