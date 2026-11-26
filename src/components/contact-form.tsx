"use client";

import ActionForm from "@/components/action-form";

import { useActionState, useState } from "react";
import { STAGES, SOURCES, displayPhone } from "@/lib/labels";
import type { FormState } from "@/app/(app)/kontak/actions";

type Opt = { id: string; name: string };
type Dep = { id: string; name: string; package_id: string };

export type ContactValues = {
  full_name?: string;
  phone?: string;
  email?: string | null;
  city?: string | null;
  address?: string | null;
  gender?: string | null;
  birth_date?: string | null;
  source?: string;
  stage?: string;
  package_id?: string | null;
  departure_id?: string | null;
  assigned_to?: string | null;
  passport_expiry?: string | null;
  tags?: string[];
};

export default function ContactForm({
  action,
  values = {},
  packages,
  departures,
  staff,
  submitLabel = "Simpan",
}: {
  action: (prev: FormState, f: FormData) => Promise<FormState>;
  values?: ContactValues;
  packages: Opt[];
  departures: Dep[];
  staff: Opt[];
  submitLabel?: string;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const [pkg, setPkg] = useState(values.package_id ?? "");
  const deps = departures.filter((d) => !pkg || d.package_id === pkg);

  return (
    <ActionForm action={formAction} className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <label className="label">Nama lengkap *</label>
        <input name="full_name" required defaultValue={values.full_name} className="input" placeholder="Sesuai KTP / paspor" />
      </div>
      <div>
        <label className="label">No. HP / WhatsApp *</label>
        <input name="phone" required defaultValue={values.phone ? displayPhone(values.phone) : ""} className="input" placeholder="0812-3456-7890" inputMode="tel" />
      </div>
      <div>
        <label className="label">Email</label>
        <input name="email" type="email" defaultValue={values.email ?? ""} className="input" />
      </div>
      <div>
        <label className="label">Kota</label>
        <input name="city" defaultValue={values.city ?? ""} className="input" placeholder="Surabaya" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label">Jenis kelamin</label>
          <select name="gender" defaultValue={values.gender ?? ""} className="input">
            <option value="">-</option>
            <option value="L">Laki-laki</option>
            <option value="P">Perempuan</option>
          </select>
        </div>
        <div>
          <label className="label">Tgl lahir</label>
          <input name="birth_date" type="date" defaultValue={values.birth_date ?? ""} className="input" />
        </div>
      </div>
      <div className="sm:col-span-2">
        <label className="label">Alamat</label>
        <textarea name="address" rows={2} defaultValue={values.address ?? ""} className="input" />
      </div>
      <div>
        <label className="label">Sumber kontak</label>
        <select name="source" defaultValue={values.source ?? "whatsapp"} className="input">
          {Object.entries(SOURCES).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </select>
      </div>
      <div>
        <label className="label">Tahap</label>
        <select name="stage" defaultValue={values.stage ?? "lead"} className="input">
          {STAGES.map((s) => (
            <option key={s.key} value={s.key}>{s.label}</option>
          ))}
        </select>
      </div>
      <div>
        <label className="label">Paket diminati</label>
        <select name="package_id" value={pkg} onChange={(e) => setPkg(e.target.value)} className="input">
          <option value="">Belum pilih</option>
          {packages.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
      </div>
      <div>
        <label className="label">Jadwal keberangkatan</label>
        <select name="departure_id" defaultValue={values.departure_id ?? ""} className="input" key={pkg}>
          <option value="">Belum pilih</option>
          {deps.map((d) => (
            <option key={d.id} value={d.id}>{d.name}</option>
          ))}
        </select>
      </div>
      <div>
        <label className="label">CS yang pegang</label>
        <select name="assigned_to" defaultValue={values.assigned_to ?? ""} className="input">
          <option value="">-</option>
          {staff.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
      </div>
      <div>
        <label className="label">Masa berlaku paspor</label>
        <input name="passport_expiry" type="date" defaultValue={values.passport_expiry ?? ""} className="input" />
      </div>
      <div className="sm:col-span-2">
        <label className="label">Tag (pisahkan dengan koma)</label>
        <input name="tags" defaultValue={(values.tags ?? []).join(", ")} className="input" placeholder="keluarga, lansia, VIP" />
      </div>

      <div className="flex items-center gap-3 sm:col-span-2">
        <button className="btn-primary" disabled={pending}>{pending ? "Menyimpan..." : submitLabel}</button>
        {state?.error && <span className="text-sm text-rose-700">{state.error}</span>}
        {state?.ok && <span className="text-sm text-emerald-700">{state.ok}</span>}
      </div>
    </ActionForm>
  );
}
