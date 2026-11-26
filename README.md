# CRM Barokah Ridho Ilahi

Dashboard CRM internal untuk jamaah Umroh & Haji PT. Barokah Ridho Ilahi, nantinya tersambung ke WhatsApp Cloud API (Meta) dan Claude AI.

Stack: Next.js 15 (App Router) + Tailwind CSS 4, Supabase (Postgres, Auth, RLS), hosting Vercel.

## Status fase

| Fase | Isi | Status |
| --- | --- | --- |
| 1. Fondasi | Skema database, login admin/CS, daftar kontak, profil jamaah, data contoh | ✅ |
| 2. Pipeline | Kanban drag & drop, tugas, modul keberangkatan, kuota seat & manifest, kelola paket | ✅ |
| 3. WhatsApp | Meta Cloud API langsung: webhook, inbox realtime, template | ⏳ |
| 4. AI | Knowledge base paket, draft balasan, ringkasan & deteksi niat | ⏳ |
| 5. Otomasi | Follow-up terjadwal, broadcast, dashboard metrik | ⏳ |
| 6. Rilis | Uji dengan tim & chat asli | ⏳ |

## Keamanan data jamaah

- Semua tabel pakai **Row Level Security**. Tanpa login tidak bisa baca apa pun.
- Peran: **admin** (semua akses, kelola tim, hapus data) dan **CS** (kelola kontak, tidak bisa hapus, tidak bisa lihat NIK/paspor lengkap).
- NIK, no. paspor, no. KK, nama ibu kandung **dienkripsi AES-256-GCM di server** sebelum masuk database (`src/lib/crypto.ts`). Kunci hanya ada di env `IDENTITY_ENCRYPTION_KEY`, bukan di database.
- Tabel `jamaah_identity` hanya bisa dibaca admin (RLS). CS hanya melihat 4 digit terakhir.
- Setiap admin membuka/mengubah data identitas dicatat di `audit_log` (terlihat di menu Tim).
- Tidak ada pendaftaran publik: akun dibuat admin dari menu Tim.

## Jalankan di komputer (lokal)

Butuh Node 20+ dan Docker.

```bash
npm install
npx supabase start          # nyalakan Supabase lokal (Docker)
npx supabase db reset       # buat tabel dari supabase/migrations
cp .env.example .env.local  # isi pakai nilai dari `npx supabase status`
node --env-file=.env.local scripts/seed-dummy.mjs   # data contoh
npm run dev
```

Login demo: `admin@demo.bri` / `cs1@demo.bri`, sandi `demo-bri-12345`.

## Deploy (Supabase cloud + Vercel)

1. Buat project di supabase.com (region Singapore), lalu `npx supabase link` dan `npx supabase db push`.
2. Supabase > Authentication > Providers > Email: matikan **Allow new users to sign up**.
3. Import repo ini di Vercel, isi 4 env var dari `.env.example`.
4. Buat akun admin pertama: Supabase > Authentication > Add user, lalu di SQL editor:
   `update auth.users set raw_app_meta_data = raw_app_meta_data || '{"role":"admin"}' where email = 'email@kamu';`
