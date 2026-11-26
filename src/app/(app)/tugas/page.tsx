import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getProfile } from "@/lib/auth";
import { getFormOptions } from "@/lib/options";
import { PageHeader } from "@/components/ui";
import { AddTaskForm, TaskList, type TaskItem } from "@/components/tasks";
import { TASK_SELECT, toTaskItems } from "@/lib/tasks";

export default async function TugasPage({ searchParams }: { searchParams: Promise<{ siapa?: string }> }) {
  const { siapa = "saya" } = await searchParams;
  const me = await getProfile();
  const supabase = await createClient();
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());

  let q = supabase.from("tasks").select(TASK_SELECT).eq("done", false).order("due_date", { ascending: true, nullsFirst: false }).limit(300);
  if (siapa === "saya") q = q.eq("assigned_to", me.id);
  let doneQ = supabase.from("tasks").select(TASK_SELECT).eq("done", true).order("done_at", { ascending: false }).limit(10);
  if (siapa === "saya") doneQ = doneQ.eq("assigned_to", me.id);

  const [{ data: open }, { data: done }, opts] = await Promise.all([q, doneQ, getFormOptions()]);
  const items = toTaskItems(open);
  const late = items.filter((t) => t.due_date && t.due_date < today);
  const now = items.filter((t) => t.due_date === today);
  const later = items.filter((t) => !t.due_date || t.due_date > today);

  const chip = (active: boolean) =>
    `rounded-full px-3 py-1.5 text-sm font-bold ${active ? "bg-navy text-white" : "bg-white text-navy ring-1 ring-navy/15 hover:bg-navy-50"}`;

  return (
    <>
      <PageHeader title="Tugas" subtitle="Pengingat follow-up untuk tim. Tugas yang terkait jamaah juga muncul di profilnya." />
      <div className="mb-4 flex gap-2">
        <Link href="/tugas?siapa=saya" className={chip(siapa === "saya")}>Tugas saya</Link>
        <Link href="/tugas?siapa=semua" className={chip(siapa !== "saya")}>Semua tim</Link>
      </div>
      <section className="card mb-6 p-5">
        <h2 className="mb-3 text-lg font-bold">Tugas baru (umum)</h2>
        <AddTaskForm staff={opts.staff} meId={me.id} />
        <p className="mt-2 text-xs text-navy/50">Untuk tugas yang terkait satu jamaah, tambahkan dari halaman profilnya.</p>
      </section>
      <div className="grid gap-6 lg:grid-cols-3">
        {[
          ["Terlambat", late, "text-rose-700"],
          ["Hari ini", now, "text-gold"],
          ["Mendatang", later, "text-navy"],
        ].map(([title, list, cls]) => (
          <section key={title as string} className="card p-5">
            <h2 className={`mb-3 text-lg font-bold ${cls}`}>
              {title as string} <span className="text-sm text-navy/50">({(list as TaskItem[]).length})</span>
            </h2>
            <TaskList tasks={list as TaskItem[]} showContact empty="Aman, tidak ada." />
          </section>
        ))}
      </div>
      <section className="card mt-6 p-5">
        <h2 className="mb-3 text-lg font-bold">Baru selesai</h2>
        <TaskList tasks={toTaskItems(done)} showContact empty="Belum ada." />
      </section>
    </>
  );
}
