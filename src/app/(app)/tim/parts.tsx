"use client";

import ActionForm, { useResetKey } from "@/components/action-form";

import { useActionState, useState, useTransition } from "react";
import { addMember, updateMember, resetPassword } from "./actions";

export function AddMemberForm() {
  const [state, action, pending] = useActionState(addMember, undefined);
  const resetKey = useResetKey(state);
  return (
    <ActionForm action={action} className="grid gap-3 sm:grid-cols-2" autoComplete="off" key={resetKey}>
      <div>
        <label className="label">Nama</label>
        <input name="full_name" className="input" required />
      </div>
      <div>
        <label className="label">Email</label>
        <input name="email" type="email" className="input" required />
      </div>
      <div>
        <label className="label">Kata sandi awal</label>
        <input name="password" type="text" className="input" minLength={10} required placeholder="min. 10 karakter" />
      </div>
      <div>
        <label className="label">Peran</label>
        <select name="role" className="input" defaultValue="cs">
          <option value="cs">Customer Service</option>
          <option value="admin">Admin</option>
        </select>
      </div>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <button className="btn-primary" disabled={pending}>Tambah anggota</button>
        {state?.error && <span className="text-sm text-rose-700">{state.error}</span>}
        {state?.ok && <span className="text-sm text-emerald-700">{state.ok}</span>}
      </div>
    </ActionForm>
  );
}

export function MemberRow({
  m,
  isMe,
}: {
  m: { id: string; full_name: string; role: "admin" | "cs"; active: boolean; email?: string };
  isMe: boolean;
}) {
  const [pending, start] = useTransition();
  const [showReset, setShowReset] = useState(false);
  const [state, action] = useActionState(resetPassword.bind(null, m.id), undefined);
  const resetKey = useResetKey(state);
  return (
    <li className="py-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-bold">
            {m.full_name} {isMe && <span className="text-xs font-normal text-navy/50">(kamu)</span>}
          </p>
          <p className="text-xs text-navy/60">{m.email}</p>
        </div>
        <select
          className="input w-auto"
          value={m.role}
          disabled={isMe || pending}
          onChange={(e) => start(async () => void (await updateMember(m.id, { role: e.target.value as "admin" | "cs" })))}
        >
          <option value="cs">Customer Service</option>
          <option value="admin">Admin</option>
        </select>
        <button
          className={m.active ? "btn-ghost" : "btn-success"}
          disabled={isMe || pending}
          onClick={() => start(async () => void (await updateMember(m.id, { active: !m.active })))}
        >
          {m.active ? "Nonaktifkan" : "Aktifkan"}
        </button>
        <button className="btn-ghost" onClick={() => setShowReset((v) => !v)}>Reset sandi</button>
      </div>
      {!m.active && <p className="mt-1 text-xs text-rose-700">Nonaktif, tidak bisa login.</p>}
      {showReset && (
        <ActionForm action={action} className="mt-2 flex flex-wrap items-center gap-2" key={resetKey}>
          <input name="password" type="text" minLength={10} className="input w-auto" placeholder="Sandi baru (min. 10)" />
          <button className="btn-primary">Simpan</button>
          {state?.error && <span className="text-sm text-rose-700">{state.error}</span>}
          {state?.ok && <span className="text-sm text-emerald-700">{state.ok}</span>}
        </ActionForm>
      )}
    </li>
  );
}
