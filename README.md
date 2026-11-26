# CRM Barokah Ridho Ilahi

Dashboard CRM internal untuk jamaah Umroh & Haji PT. Barokah Ridho Ilahi, nantinya tersambung ke WhatsApp Cloud API (Meta) dan Claude AI.

Stack: Next.js 15 (App Router) + Tailwind CSS 4, Supabase (Postgres, Auth, RLS), hosting Vercel.

## Status fase

| Fase | Isi | Status |
| --- | --- | --- |
| 1. Fondasi | Skema database, login admin/CS, daftar kontak, profil jamaah, data contoh | ✅ |
| 2. Pipeline | Kanban drag & drop, tugas, modul keberangkatan, kuota seat & manifest, kelola paket | ✅ |
| 3. WhatsApp | Meta Cloud API langsung: webhook, inbox realtime, mode simulasi (template menyusul di fase 5) | ✅ |
| 4. AI | Knowledge base, draf balasan, ringkasan, deteksi niat & saran tahap | ✅ |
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
3. Import repo ini di Vercel, isi env var dari `.env.example`.
4. Buat akun admin pertama: Supabase > Authentication > Add user, lalu di SQL editor:
   `update auth.users set raw_app_meta_data = raw_app_meta_data || '{"role":"admin"}' where email = 'email@kamu';`
5. Sambungkan WhatsApp: di Meta for Developers > WhatsApp > Configuration, isi Callback URL `https://DOMAIN/api/whatsapp/webhook`, Verify token = `WHATSAPP_VERIFY_TOKEN`, lalu subscribe field **messages**.

## WhatsApp & AI

- Tanpa `WHATSAPP_TOKEN`, Inbox jalan di **mode simulasi**: tombol "Simulasi chat" membuat pesan masuk palsu, balasan tidak terkirim.
- Webhook menolak request tanpa tanda tangan `X-Hub-Signature-256` yang benar. Pesan dobel dari Meta diabaikan.
- Di luar jendela 24 jam sejak pesan terakhir jamaah, balasan bebas diblokir (aturan Meta). Perlu template (fase 5).
- AI **hanya membuat draf**. CS tetap yang menekan Kirim. Pengetahuan AI diatur admin di menu Asisten AI.
- Model default `claude-opus-5-5` dengan fallback otomatis; ganti lewat `ANTHROPIC_MODEL`. Pemakaian token tercatat di tabel `ai_usage`.
- `AI_MOCK=1` hanya untuk tes lokal (jawaban AI palsu). Jangan dipasang di server asli.
