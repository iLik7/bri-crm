"use client";

import ActionForm, { useResetKey } from "@/components/action-form";

import { useActionState, useState, useTransition } from "react";
import { STAGES, DOC_TYPES, DOC_STATUS, PAYMENT_TYPES } from "@/lib/labels";
import {
  setStage,
  setDocStatus,
  addNote,
  addPayment,
  saveIdentity,
  revealIdentity,
  deleteContact,
  type Identity,
} from "../actions";
import { openConversation } from "../../inbox/actions";

export function StagePicker({ id, stage }: { id: string; stage: string }) {
  const [pending, start] = useTransition();
  const idx = STAGES.findIndex((s) => s.key === stage);
  return (
    <div className="-mx-1 overflow-x-auto pb-1">
      <ol className="flex min-w-max gap-1 px-1">
        {STAGES.map((s, i) => {
          const done = i < idx;
          const current = i === idx;
          return (
            <li key={s.key}>
              <button
                disabled={pending || current}
                onClick={() => start(async () => void (await setStage(id, s.key)))}
                className={`rounded-lg px-3 py-2 text-xs font-bold transition ${
                  current
                    ? "bg-navy text-white"
                    : done
                      ? "bg-gold-50 text-gold hover:bg-gold/20"
                      : "bg-white text-navy/50 ring-1 ring-navy/10 hover:text-navy"
                }`}
                title={current ? "Tahap sekarang" : `Pindah ke ${s.label}`}
              >
                {i + 1}. {s.label}
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function DocChecklist({ id, docs }: { id: string; docs: Record<string, string> }) {
  const [pending, start] = useTransition();
  const done = DOC_TYPES.filter((d) => docs[d.key] === "terverifikasi").length;
  return (
    <>
      <p className="mb-3 text-sm text-navy/60">{done} dari {DOC_TYPES.length} dokumen terverifikasi</p>
      <ul className="divide-y divide-navy/5">
        {DOC_TYPES.map((d) => {
          const status = docs[d.key] ?? "belum";
          return (
            <li key={d.key} className="flex items-center justify-between gap-3 py-2">
              <span className="text-sm">{d.label}</span>
              <select
                value={status}
                disabled={pending}
                onChange={(e) => start(() => setDocStatus(id, d.key, e.target.value))}
                className={`badge cursor-pointer border-0 py-1 pr-7 ${DOC_STATUS[status].color}`}
                aria-label={`Status ${d.label}`}
              >
                {Object.entries(DOC_STATUS).map(([k, v]) => (
                  <option key={k} value={k}>{v.label}</option>
                ))}
              </select>
            </li>
          );
        })}
      </ul>
    </>
  );
}

export function NoteForm({ id }: { id: string }) {
  const [state, action, pending] = useActionState(addNote.bind(null, id), undefined);
  const resetKey = useResetKey(state);
  return (
    <ActionForm action={action} className="space-y-2" key={resetKey}>
      <textarea name="body" rows={2} className="input" placeholder="Tulis catatan internal (tidak terlihat jamaah)..." />
      <div className="flex items-center gap-3">
        <button className="btn-primary" disabled={pending}>Tambah catatan</button>
        {state?.error && <span className="text-sm text-rose-700">{state.error}</span>}
      </div>
    </ActionForm>
  );
}

export function PaymentForm({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(addPayment.bind(null, id), undefined);
  const resetKey = useResetKey(state);
  if (!open)
    return (
      <button onClick={() => setOpen(true)} className="btn-ghost">+ Catat pembayaran</button>
    );
  return (
    <ActionForm action={action} className="grid gap-3 rounded-lg bg-cream p-3 sm:grid-cols-2" key={resetKey}>
      <div>
        <label className="label">Jenis</label>
        <select name="kind" className="input">
          {Object.entries(PAYMENT_TYPES).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </select>
      </div>
      <div>
        <label className="label">Nominal (Rp)</label>
        <input name="amount" inputMode="numeric" className="input" placeholder="5.000.000" />
      </div>
      <div>
        <label className="label">Tanggal bayar</label>
        <input name="paid_at" type="date" className="input" defaultValue={new Date().toISOString().slice(0, 10)} />
      </div>
      <div>
        <label className="label">Keterangan</label>
        <input name="note" className="input" placeholder="Transfer BSI, dll" />
      </div>
      <div className="flex items-center gap-3 sm:col-span-2">
        <button className="btn-success" disabled={pending}>Simpan</button>
        <button type="button" onClick={() => setOpen(false)} className="btn-ghost">Tutup</button>
        {state?.error && <span className="text-sm text-rose-700">{state.error}</span>}
        {state?.ok && <span className="text-sm text-emerald-700">{state.ok}</span>}
      </div>
    </ActionForm>
  );
}

const mask = (l4: string | null) => (l4 ? `•••• •••• •••• ${l4}` : "Belum diisi");

export function IdentityPanel({
  id,
  isAdmin,
  nikLast4,
  passportLast4,
}: {
  id: string;
  isAdmin: boolean;
  nikLast4: string | null;
  passportLast4: string | null;
}) {
  const [data, setData] = useState<Identity | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [pending, start] = useTransition();
  const [state, action, saving] = useActionState(saveIdentity.bind(null, id), undefined);

  const rows: [string, string | null | undefined][] = data
    ? [
        ["NIK", data.nik],
        ["No. Paspor", data.passport_number],
        ["No. KK", data.kk_number],
        ["Nama ibu kandung", data.mother_name],
        ["Tempat lahir", data.birth_place],
      ]
    : [
        ["NIK", mask(nikLast4)],
        ["No. Paspor", passportLast4 ? `•••••${passportLast4}` : "Belum diisi"],
      ];

  return (
    <div>
      <div className="mb-3 flex items-start gap-2 rounded-lg bg-navy-50 p-3 text-xs text-navy/70">
        <svg className="mt-0.5 h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4" /></svg>
        <span>Data ini terenkripsi. CS hanya bisa mengisi, yang bisa membuka cuma admin, dan setiap kali dibuka tercatat.</span>
      </div>
      <dl className="mb-3 space-y-1.5 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-3">
            <dt className="text-navy/60">{k}</dt>
            <dd className="text-right font-bold tabular-nums">{v || "-"}</dd>
          </div>
        ))}
      </dl>
      {err && <p className="mb-2 text-sm text-rose-700">{err}</p>}
      <div className="flex flex-wrap gap-2">
        {isAdmin && !data && (
          <button
            className="btn-ghost"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await revealIdentity(id);
                if (r.error) setErr(r.error);
                else setData(r.data!);
              })
            }
          >
            {pending ? "Membuka..." : "Lihat lengkap"}
          </button>
        )}
        {data && <button className="btn-ghost" onClick={() => setData(null)}>Sembunyikan</button>}
        <button className="btn-ghost" onClick={() => setEditing((v) => !v)}>{editing ? "Batal" : "Isi / ubah data"}</button>
      </div>
      {editing && (
        <ActionForm action={action} className="mt-3 grid gap-3 rounded-lg bg-cream p-3" autoComplete="off">
          <p className="text-xs text-navy/60">Kosongkan kolom yang tidak ingin diubah.</p>
          <input name="nik" className="input" placeholder="NIK (16 digit)" inputMode="numeric" />
          <input name="passport_number" className="input" placeholder="No. paspor" />
          <input name="kk_number" className="input" placeholder="No. KK (16 digit)" inputMode="numeric" />
          <input name="mother_name" className="input" placeholder="Nama ibu kandung" />
          <input name="birth_place" className="input" placeholder="Tempat lahir" />
          <div className="flex items-center gap-3">
            <button className="btn-success" disabled={saving}>Simpan terenkripsi</button>
            {state?.error && <span className="text-sm text-rose-700">{state.error}</span>}
            {state?.ok && <span className="text-sm text-emerald-700">{state.ok}</span>}
          </div>
        </ActionForm>
      )}
    </div>
  );
}

export function DeleteButton({ id, name }: { id: string; name: string }) {
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useTransition();
  if (!confirm)
    return (
      <button onClick={() => setConfirm(true)} className="text-sm text-rose-700 hover:underline">Hapus kontak</button>
    );
  return (
    <span className="flex flex-wrap items-center gap-2 text-sm">
      Hapus <b>{name}</b> beserta semua datanya?
      <button disabled={pending} onClick={() => start(() => deleteContact(id))} className="btn bg-rose-700 text-white hover:bg-rose-800">Ya, hapus</button>
      <button onClick={() => setConfirm(false)} className="btn-ghost">Batal</button>
    </span>
  );
}

export function OpenChatButton({ contactId }: { contactId: string }) {
  const [pending, start] = useTransition();
  return (
    <button className="btn-ghost" disabled={pending} onClick={() => start(() => openConversation(contactId))}>
      {pending ? "Membuka..." : "Buka di Inbox"}
    </button>
  );
}
