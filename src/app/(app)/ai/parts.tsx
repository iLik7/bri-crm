"use client";

import { useActionState, useState, useTransition } from "react";
import ActionForm, { useResetKey } from "@/components/action-form";
import { deleteKnowledge, saveKnowledge } from "./actions";

export type Kb = { id: string; category: string; title: string; content: string; active: boolean };

export function KbForm({ kb, onDone }: { kb?: Kb; onDone?: () => void }) {
  const [state, action, pending] = useActionState(saveKnowledge.bind(null, kb?.id ?? null), undefined);
  const resetKey = useResetKey(state);
  return (
    <ActionForm action={action} className="grid gap-3" key={kb ? "edit" : resetKey}>
      <div className="grid gap-3 sm:grid-cols-[180px_1fr]">
        <select name="category" defaultValue={kb?.category ?? "faq"} className="input" aria-label="Kategori">
          <option value="info">Info kantor</option>
          <option value="faq">Tanya-jawab (FAQ)</option>
          <option value="aturan">Aturan untuk AI</option>
        </select>
        <input name="title" defaultValue={kb?.title} className="input" placeholder="Judul, misal: Syarat dokumen umroh" required />
      </div>
      <textarea name="content" defaultValue={kb?.content} rows={5} className="input" placeholder="Tulis jawabannya selengkap mungkin, pakai bahasa sehari-hari." required />
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="active" defaultChecked={kb?.active ?? true} className="h-4 w-4 accent-emerald-700" /> Aktif dipakai AI
        </label>
        <button className="btn-primary" disabled={pending}>{pending ? "Menyimpan..." : "Simpan"}</button>
        {onDone && <button type="button" className="btn-ghost" onClick={onDone}>Tutup</button>}
        {state?.error && <span className="text-sm text-rose-700">{state.error}</span>}
        {state?.ok && <span className="text-sm text-emerald-700">{state.ok}</span>}
      </div>
    </ActionForm>
  );
}

export function KbItem({ kb, isAdmin }: { kb: Kb; isAdmin: boolean }) {
  const [edit, setEdit] = useState(false);
  const [pending, start] = useTransition();
  if (edit) return <li className="py-3"><KbForm kb={kb} onDone={() => setEdit(false)} /></li>;
  return (
    <li className={`py-3 ${kb.active ? "" : "opacity-50"}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-bold">{kb.title}{!kb.active && <span className="ml-2 text-xs font-normal">(nonaktif)</span>}</p>
          <p className="mt-1 whitespace-pre-wrap text-sm text-navy/70">{kb.content}</p>
        </div>
        {isAdmin && (
          <div className="flex shrink-0 gap-2 text-xs">
            <button className="text-navy/60 hover:underline" onClick={() => setEdit(true)}>Ubah</button>
            <button className="text-rose-700 hover:underline" disabled={pending} onClick={() => start(() => deleteKnowledge(kb.id))}>Hapus</button>
          </div>
        )}
      </div>
    </li>
  );
}
