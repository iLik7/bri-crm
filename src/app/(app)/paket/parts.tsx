"use client";

import ActionForm, { useResetKey } from "@/components/action-form";

import { useActionState, useState } from "react";
import { savePackage } from "./actions";

export type Pkg = {
  id: string;
  name: string;
  kind: string;
  price: number;
  duration_days: number | null;
  hotel_makkah: string | null;
  hotel_madinah: string | null;
  airline: string | null;
  description: string | null;
  active: boolean;
};

export function PackageForm({ pkg, onDone }: { pkg?: Pkg; onDone?: () => void }) {
  const [state, action, pending] = useActionState(savePackage.bind(null, pkg?.id ?? null), undefined);
  const resetKey = useResetKey(state);
  return (
    <ActionForm action={action} className="grid gap-3 sm:grid-cols-2" key={pkg ? "edit" : resetKey}>
      <div className="sm:col-span-2">
        <label className="label">Nama paket *</label>
        <input name="name" required defaultValue={pkg?.name} className="input" placeholder="Umroh Reguler 9 Hari" />
      </div>
      <div>
        <label className="label">Jenis</label>
        <select name="kind" defaultValue={pkg?.kind ?? "umroh"} className="input">
          <option value="umroh">Umroh</option>
          <option value="haji">Haji</option>
          <option value="lainnya">Lainnya</option>
        </select>
      </div>
      <div>
        <label className="label">Harga (Rp)</label>
        <input name="price" inputMode="numeric" defaultValue={pkg ? new Intl.NumberFormat("id-ID").format(pkg.price) : ""} className="input" />
      </div>
      <div>
        <label className="label">Durasi (hari)</label>
        <input name="duration_days" inputMode="numeric" defaultValue={pkg?.duration_days ?? ""} className="input" />
      </div>
      <div>
        <label className="label">Maskapai</label>
        <input name="airline" defaultValue={pkg?.airline ?? ""} className="input" />
      </div>
      <div>
        <label className="label">Hotel Makkah</label>
        <input name="hotel_makkah" defaultValue={pkg?.hotel_makkah ?? ""} className="input" />
      </div>
      <div>
        <label className="label">Hotel Madinah</label>
        <input name="hotel_madinah" defaultValue={pkg?.hotel_madinah ?? ""} className="input" />
      </div>
      <div className="sm:col-span-2">
        <label className="label">Keterangan (fasilitas, bonus, dll)</label>
        <textarea name="description" rows={3} defaultValue={pkg?.description ?? ""} className="input" />
        <p className="mt-1 text-xs text-navy/50">Nanti dipakai AI sebagai bahan jawab pertanyaan jamaah, jadi tulis selengkap mungkin.</p>
      </div>
      <label className="flex items-center gap-2 text-sm sm:col-span-2">
        <input type="checkbox" name="active" defaultChecked={pkg?.active ?? true} className="h-4 w-4 accent-emerald-700" />
        Paket aktif (masih dijual)
      </label>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <button className="btn-primary" disabled={pending}>{pending ? "Menyimpan..." : "Simpan paket"}</button>
        {onDone && <button type="button" className="btn-ghost" onClick={onDone}>Tutup</button>}
        {state?.error && <span className="text-sm text-rose-700">{state.error}</span>}
        {state?.ok && <span className="text-sm text-emerald-700">{state.ok}</span>}
      </div>
    </ActionForm>
  );
}

export function EditPackage({ pkg }: { pkg: Pkg }) {
  const [open, setOpen] = useState(false);
  if (!open) return <button className="btn-ghost" onClick={() => setOpen(true)}>Ubah</button>;
  return (
    <div className="mt-4 w-full rounded-lg bg-cream p-4">
      <PackageForm pkg={pkg} onDone={() => setOpen(false)} />
    </div>
  );
}
