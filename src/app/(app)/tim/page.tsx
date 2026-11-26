import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui";
import { waktu } from "@/lib/labels";
import { AddMemberForm, MemberRow } from "./parts";

export default async function TimPage() {
  const me = await requireAdmin();
  const supabase = await createClient();
  const [{ data: profiles }, { data: users }, { data: audit }] = await Promise.all([
    supabase.from("profiles").select("id, full_name, role, active").order("full_name"),
    createAdminClient().auth.admin.listUsers({ perPage: 200 }),
    supabase
      .from("audit_log")
      .select("id, action, created_at, actor:profiles(full_name), contact:contacts(full_name)")
      .order("created_at", { ascending: false })
      .limit(15),
  ]);
  const emails = Object.fromEntries((users?.users ?? []).map((u) => [u.id, u.email]));

  return (
    <>
      <PageHeader title="Tim" subtitle="Kelola akun admin & CS. Hanya admin yang bisa membuka halaman ini." />
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card p-5">
          <h2 className="mb-2 text-lg font-bold">Anggota</h2>
          <ul className="divide-y divide-navy/5">
            {(profiles ?? []).map((p) => (
              <MemberRow key={p.id} m={{ ...p, email: emails[p.id] }} isMe={p.id === me.id} />
            ))}
          </ul>
        </section>
        <div className="space-y-6">
          <section className="card p-5">
            <h2 className="mb-4 text-lg font-bold">Tambah anggota</h2>
            <AddMemberForm />
          </section>
          <section className="card p-5">
            <h2 className="mb-1 text-lg font-bold">Log akses data rahasia</h2>
            <p className="mb-3 text-xs text-navy/60">Siapa yang membuka / mengubah NIK & paspor jamaah.</p>
            <ul className="space-y-1.5 text-sm">
              {(audit ?? []).map((a) => (
                <li key={a.id} className="flex justify-between gap-3">
                  <span>
                    <b>{(a.actor as unknown as { full_name: string } | null)?.full_name ?? "?"}</b>{" "}
                    {a.action === "lihat_identitas" ? "melihat" : "mengubah"} data{" "}
                    {(a.contact as unknown as { full_name: string } | null)?.full_name ?? "-"}
                  </span>
                  <span className="shrink-0 text-xs text-navy/50">{waktu(a.created_at)}</span>
                </li>
              ))}
              {!audit?.length && <li className="text-navy/50">Belum ada.</li>}
            </ul>
          </section>
        </div>
      </div>
    </>
  );
}
