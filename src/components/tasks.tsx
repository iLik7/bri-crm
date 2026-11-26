"use client";

import ActionForm, { useResetKey } from "@/components/action-form";

import Link from "next/link";
import { useActionState, useOptimistic, useTransition } from "react";
import { addTask, toggleTask, deleteTask, type TaskState } from "@/app/(app)/tugas/actions";
import { tanggal } from "@/lib/labels";

export type TaskItem = {
  id: string;
  title: string;
  due_date: string | null;
  done: boolean;
  assignee: string | null;
  contact?: { id: string; full_name: string } | null;
};

const todayStr = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());

export function dueLabel(due: string | null) {
  if (!due) return { text: "Tanpa tenggat", cls: "text-navy/40" };
  const t = todayStr();
  if (due < t) return { text: `Terlambat · ${tanggal(due)}`, cls: "font-bold text-rose-700" };
  if (due === t) return { text: "Hari ini", cls: "font-bold text-gold" };
  return { text: tanggal(due), cls: "text-navy/60" };
}

export function TaskList({ tasks, showContact = false, empty = "Tidak ada tugas." }: { tasks: TaskItem[]; showContact?: boolean; empty?: string }) {
  const [optimistic, setDone] = useOptimistic(tasks, (state, { id, done }: { id: string; done: boolean }) =>
    state.map((t) => (t.id === id ? { ...t, done } : t)),
  );
  const [, start] = useTransition();
  if (!optimistic.length) return <p className="text-sm text-navy/50">{empty}</p>;
  return (
    <ul className="divide-y divide-navy/5">
      {optimistic.map((t) => {
        const due = dueLabel(t.due_date);
        return (
          <li key={t.id} className="group flex items-start gap-3 py-2">
            <input
              type="checkbox"
              checked={t.done}
              onChange={(e) => {
                const done = e.target.checked;
                start(async () => {
                  setDone({ id: t.id, done });
                  await toggleTask(t.id, done);
                });
              }}
              className="mt-1 h-4 w-4 accent-emerald-700"
              aria-label={`Tandai selesai: ${t.title}`}
            />
            <div className="min-w-0 flex-1">
              <p className={`text-sm ${t.done ? "text-navy/40 line-through" : ""}`}>{t.title}</p>
              <p className="text-xs">
                <span className={t.done ? "text-navy/40" : due.cls}>{due.text}</span>
                {t.assignee && <span className="text-navy/50"> · {t.assignee}</span>}
                {showContact && t.contact && (
                  <>
                    {" · "}
                    <Link href={`/kontak/${t.contact.id}`} className="text-navy/70 underline-offset-2 hover:underline">
                      {t.contact.full_name}
                    </Link>
                  </>
                )}
              </p>
            </div>
            <button
              onClick={() => start(async () => void (await deleteTask(t.id)))}
              className="text-xs text-navy/30 opacity-100 hover:text-rose-700 sm:opacity-0 sm:group-hover:opacity-100"
              aria-label="Hapus tugas"
            >
              Hapus
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function AddTaskForm({
  contactId = null,
  staff,
  meId,
}: {
  contactId?: string | null;
  staff: { id: string; name: string }[];
  meId: string;
}) {
  const [state, action, pending] = useActionState<TaskState, FormData>(addTask.bind(null, contactId), undefined);
  const resetKey = useResetKey(state);
  return (
    <ActionForm action={action} className="grid gap-2 sm:grid-cols-[1fr_150px_160px_auto]" key={resetKey}>
      <input name="title" className="input" placeholder="Misal: Tagih cicilan ke-2, minta foto paspor..." required />
      <input name="due_date" type="date" className="input" defaultValue={todayStr()} aria-label="Tenggat" />
      <select name="assigned_to" className="input" defaultValue={meId} aria-label="Untuk siapa">
        {staff.map((s) => (
          <option key={s.id} value={s.id}>{s.name}</option>
        ))}
      </select>
      <button className="btn-primary" disabled={pending}>Tambah</button>
      {state?.error && <p className="text-sm text-rose-700 sm:col-span-4">{state.error}</p>}
    </ActionForm>
  );
}
