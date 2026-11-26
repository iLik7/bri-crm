"use client";

import ActionForm from "@/components/action-form";

import { useActionState, useState } from "react";
import { saveDeparture } from "./actions";

export type Dep = {
  id: string;
  name: string;
  package_id: string;
  departure_date: string;
  return_date: string | null;
  seat_quota: number;
  notes: string | null;
};

export function DepartureForm({ dep, packages, onDone }: { dep?: Dep; packages: { id: string; name: string }[]; onDone?: () => void }) {
  const [state, action, pending] = useActionState(saveDeparture.bind(null, dep?.id ?? null), undefined);
  return (
    <ActionForm action={action} className="grid gap-3 sm:grid-cols-2">
      <div>
        <label className="label">Paket *</label>
        <select name="package_id" defaultValue={dep?.package_id ?? ""} className="input" required>
          <option value="">Pilih paket</option>
          {packages.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
      </div>
      <div>
        <label className="label">Nama jadwal *</label>
        <input name="name" defaultValue={dep?.name} className="input" placeholder="Reguler Maret 2027 - Grup A" required />
      </div>
      <div>
        <label className="label">Tanggal berangkat *</label>
        <input name="departure_date" type="date" defaultValue={dep?.departure_date} className="input" required />
      </div>
      <div>
        <label className="label">Tanggal pulang</label>
        <input name="return_date" type="date" defaultValue={dep?.return_date ?? ""} className="input" />
      </div>
      <div>
        <label className="label">Kuota seat</label>
        <input name="seat_quota" type="number" min={0} defaultValue={dep?.seat_quota ?? 45} className="input" />
      </div>
      <div>
        <label className="label">Catatan</label>
        <input name="notes" defaultValue={dep?.notes ?? ""} className="input" placeholder="Muthawif, tour leader, dll" />
      </div>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <button className="btn-primary" disabled={pending}>{pending ? "Menyimpan..." : "Simpan jadwal"}</button>
        {onDone && <button type="button" className="btn-ghost" onClick={onDone}>Tutup</button>}
        {state?.error && <span className="text-sm text-rose-700">{state.error}</span>}
        {state?.ok && <span className="text-sm text-emerald-700">{state.ok}</span>}
      </div>
    </ActionForm>
  );
}

export function Toggle({ label, children }: { label: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return open ? (
    <div className="card mb-6 p-5">
      {children}
      <button className="mt-3 text-sm text-navy/60 hover:underline" onClick={() => setOpen(false)}>Tutup</button>
    </div>
  ) : (
    <button className="btn-primary" onClick={() => setOpen(true)}>{label}</button>
  );
}

/** Ekspor manifest ke CSV (bisa dibuka di Excel). Tidak memuat NIK/paspor lengkap. */
export function ExportCsv({ filename, rows }: { filename: string; rows: (string | number)[][] }) {
  const download = () => {
    const csv = rows
      .map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(","))
      .join("\r\n");
    const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  return <button className="btn-ghost" onClick={download}>Unduh Excel (CSV)</button>;
}

export function PrintButton() {
  return <button className="btn-ghost" onClick={() => window.print()}>Cetak</button>;
}
