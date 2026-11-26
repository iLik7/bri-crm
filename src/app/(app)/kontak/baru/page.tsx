import Link from "next/link";
import ContactForm from "@/components/contact-form";
import { PageHeader } from "@/components/ui";
import { getFormOptions } from "@/lib/options";
import { getProfile } from "@/lib/auth";
import { createContact } from "../actions";

export default async function KontakBaru() {
  const me = await getProfile();
  const opts = await getFormOptions();
  return (
    <>
      <Link href="/kontak" className="mb-2 inline-block text-sm text-navy/60 hover:underline">← Kembali ke daftar</Link>
      <PageHeader title="Kontak Baru" subtitle="Data identitas (NIK, paspor) diisi di halaman profil setelah kontak dibuat." />
      <div className="card p-5">
        <ContactForm action={createContact} values={{ assigned_to: me.id }} submitLabel="Simpan Kontak" {...opts} />
      </div>
    </>
  );
}
