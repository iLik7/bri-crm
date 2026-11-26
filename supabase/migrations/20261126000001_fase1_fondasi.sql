-- =====================================================================
-- BRI CRM - Fase 1: Fondasi
-- Tabel: profiles, packages, departures, contacts, jamaah_identity,
--        documents, payments, contact_notes, audit_log
-- Semua tabel pakai Row Level Security (RLS).
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- Enum ----------
create type public.user_role as enum ('admin', 'cs');

create type public.pipeline_stage as enum (
  'lead',            -- Lead baru
  'dikasih_paket',   -- Sudah dikasih paket
  'follow_up',       -- Tertarik / follow-up
  'dp',              -- Sudah DP
  'cicilan',         -- Cicilan berjalan
  'pelunasan',       -- Lunas
  'dokumen_lengkap', -- Dokumen lengkap
  'berangkat',       -- Berangkat
  'alumni'           -- Alumni
);

create type public.contact_source as enum (
  'whatsapp', 'instagram', 'tiktok', 'website', 'pameran', 'referensi', 'walk_in', 'lainnya'
);

create type public.doc_type as enum (
  'paspor', 'ktp', 'kk', 'vaksin_meningitis', 'pas_foto', 'buku_nikah', 'akta_lahir'
);

create type public.doc_status as enum ('belum', 'diterima', 'terverifikasi');

create type public.payment_type as enum ('dp', 'cicilan', 'pelunasan', 'lainnya');

create type public.gender as enum ('L', 'P');

-- ---------- Helper: updated_at ----------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------- Profiles (staf) ----------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  role public.user_role not null default 'cs',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_updated before update on public.profiles
  for each row execute function public.set_updated_at();

-- Buat profil otomatis saat user dibuat. Role diambil dari app_metadata
-- (hanya bisa di-set server/admin, bukan oleh user sendiri).
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    coalesce((new.raw_app_meta_data ->> 'role')::public.user_role, 'cs')
  );
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Supabase Auth kadang mengisi app_metadata setelah baris user dibuat,
-- jadi sinkronkan role kalau app_metadata.role berubah.
create or replace function public.sync_user_role()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (new.raw_app_meta_data ->> 'role') is distinct from (old.raw_app_meta_data ->> 'role')
     and (new.raw_app_meta_data ->> 'role') in ('admin', 'cs') then
    update public.profiles set role = (new.raw_app_meta_data ->> 'role')::public.user_role where id = new.id;
  end if;
  return new;
end $$;

create trigger on_auth_user_role_changed after update of raw_app_meta_data on auth.users
  for each row execute function public.sync_user_role();

-- Fungsi cek peran (dipakai di policy RLS)
create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and active);
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and active and role = 'admin');
$$;

-- ---------- Paket ----------
create table public.packages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind text not null default 'umroh' check (kind in ('umroh', 'haji', 'lainnya')),
  price bigint not null default 0,           -- rupiah
  duration_days int,
  hotel_makkah text,
  hotel_madinah text,
  airline text,
  description text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger packages_updated before update on public.packages
  for each row execute function public.set_updated_at();

-- ---------- Keberangkatan ----------
create table public.departures (
  id uuid primary key default gen_random_uuid(),
  package_id uuid not null references public.packages (id) on delete restrict,
  name text not null,                         -- misal "Umroh Januari 2027 - Grup A"
  departure_date date not null,
  return_date date,
  seat_quota int not null default 45 check (seat_quota >= 0),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger departures_updated before update on public.departures
  for each row execute function public.set_updated_at();

-- ---------- Kontak / Jamaah ----------
create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  phone text not null,                        -- format 62xxxxxxxxxx (sama dgn WA)
  email text,
  city text,
  address text,
  gender public.gender,
  birth_date date,
  source public.contact_source not null default 'whatsapp',
  stage public.pipeline_stage not null default 'lead',
  package_id uuid references public.packages (id) on delete set null,
  departure_id uuid references public.departures (id) on delete set null,
  assigned_to uuid references public.profiles (id) on delete set null,
  tags text[] not null default '{}',
  -- 4 digit terakhir saja, untuk ditampilkan ke CS. Nomor lengkap ada di jamaah_identity (terenkripsi).
  nik_last4 text,
  passport_last4 text,
  passport_expiry date,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint contacts_phone_unique unique (phone)
);
create index contacts_stage_idx on public.contacts (stage);
create index contacts_package_idx on public.contacts (package_id);
create index contacts_departure_idx on public.contacts (departure_id);
create index contacts_name_fts on public.contacts using gin (to_tsvector('simple', full_name));
create trigger contacts_updated before update on public.contacts
  for each row execute function public.set_updated_at();

-- ---------- Identitas sensitif (terenkripsi di aplikasi, AES-256-GCM) ----------
-- Isi kolom *_enc adalah ciphertext. Kunci enkripsi HANYA ada di server (env IDENTITY_ENCRYPTION_KEY),
-- tidak pernah tersimpan di database. Hanya admin yang boleh membaca.
create table public.jamaah_identity (
  contact_id uuid primary key references public.contacts (id) on delete cascade,
  nik_enc text,
  passport_number_enc text,
  kk_number_enc text,
  birth_place text,
  mother_name_enc text,                       -- nama ibu kandung (untuk visa)
  updated_by uuid references public.profiles (id) on delete set null default auth.uid(),
  updated_at timestamptz not null default now()
);
create trigger jamaah_identity_updated before update on public.jamaah_identity
  for each row execute function public.set_updated_at();

-- ---------- Dokumen (checklist) ----------
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid not null references public.contacts (id) on delete cascade,
  doc_type public.doc_type not null,
  status public.doc_status not null default 'belum',
  file_path text,                             -- path di Storage bucket privat (Fase berikutnya)
  note text,
  updated_by uuid references public.profiles (id) on delete set null default auth.uid(),
  updated_at timestamptz not null default now(),
  constraint documents_unique unique (contact_id, doc_type)
);
create trigger documents_updated before update on public.documents
  for each row execute function public.set_updated_at();

-- ---------- Pembayaran ----------
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid not null references public.contacts (id) on delete cascade,
  kind public.payment_type not null,
  amount bigint not null check (amount > 0),
  paid_at date not null default current_date,
  note text,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index payments_contact_idx on public.payments (contact_id);

-- ---------- Catatan internal ----------
create table public.contact_notes (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid not null references public.contacts (id) on delete cascade,
  body text not null,
  author_id uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index contact_notes_contact_idx on public.contact_notes (contact_id, created_at desc);

-- ---------- Audit log (siapa membuka data sensitif) ----------
create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles (id) on delete set null default auth.uid(),
  action text not null,                       -- misal 'lihat_identitas', 'ubah_identitas'
  contact_id uuid references public.contacts (id) on delete set null,
  created_at timestamptz not null default now()
);

-- =====================================================================
-- Row Level Security
-- Prinsip: hanya staf aktif yang bisa akses. Hapus data = admin saja.
-- Identitas sensitif: CS boleh isi/ubah, tapi hanya admin yang boleh baca.
-- =====================================================================
alter table public.profiles        enable row level security;
alter table public.packages        enable row level security;
alter table public.departures      enable row level security;
alter table public.contacts        enable row level security;
alter table public.jamaah_identity enable row level security;
alter table public.documents       enable row level security;
alter table public.payments        enable row level security;
alter table public.contact_notes   enable row level security;
alter table public.audit_log       enable row level security;

-- profiles
create policy "staf lihat profil" on public.profiles for select using (public.is_staff() or id = auth.uid());
create policy "admin ubah profil" on public.profiles for update using (public.is_admin()) with check (public.is_admin());

-- packages & departures: semua staf baca, admin kelola
create policy "staf lihat paket" on public.packages for select using (public.is_staff());
create policy "admin tambah paket" on public.packages for insert with check (public.is_admin());
create policy "admin ubah paket" on public.packages for update using (public.is_admin());
create policy "admin hapus paket" on public.packages for delete using (public.is_admin());

create policy "staf lihat keberangkatan" on public.departures for select using (public.is_staff());
create policy "admin tambah keberangkatan" on public.departures for insert with check (public.is_admin());
create policy "admin ubah keberangkatan" on public.departures for update using (public.is_admin());
create policy "admin hapus keberangkatan" on public.departures for delete using (public.is_admin());

-- contacts, documents, payments, notes: staf baca/tambah/ubah, admin hapus
create policy "staf lihat kontak" on public.contacts for select using (public.is_staff());
create policy "staf tambah kontak" on public.contacts for insert with check (public.is_staff());
create policy "staf ubah kontak" on public.contacts for update using (public.is_staff());
create policy "admin hapus kontak" on public.contacts for delete using (public.is_admin());

create policy "staf lihat dokumen" on public.documents for select using (public.is_staff());
create policy "staf tambah dokumen" on public.documents for insert with check (public.is_staff());
create policy "staf ubah dokumen" on public.documents for update using (public.is_staff());
create policy "admin hapus dokumen" on public.documents for delete using (public.is_admin());

create policy "staf lihat pembayaran" on public.payments for select using (public.is_staff());
create policy "staf tambah pembayaran" on public.payments for insert with check (public.is_staff());
create policy "admin ubah pembayaran" on public.payments for update using (public.is_admin());
create policy "admin hapus pembayaran" on public.payments for delete using (public.is_admin());

create policy "staf lihat catatan" on public.contact_notes for select using (public.is_staff());
create policy "staf tambah catatan" on public.contact_notes for insert with check (public.is_staff() and author_id = auth.uid());
create policy "penulis/admin hapus catatan" on public.contact_notes for delete using (author_id = auth.uid() or public.is_admin());

-- jamaah_identity: admin saja yang baca
create policy "admin lihat identitas" on public.jamaah_identity for select using (public.is_admin());
create policy "staf tambah identitas" on public.jamaah_identity for insert with check (public.is_staff());
create policy "staf ubah identitas" on public.jamaah_identity for update using (public.is_staff()) with check (public.is_staff());

-- audit_log: siapa pun staf bisa menulis atas namanya sendiri, hanya admin bisa baca
create policy "staf tulis audit" on public.audit_log for insert with check (public.is_staff() and actor_id = auth.uid());
create policy "admin lihat audit" on public.audit_log for select using (public.is_admin());

-- Upsert identitas oleh CS butuh izin SELECT kalau pakai ON CONFLICT; kita pakai fungsi khusus:
create or replace function public.save_identity(
  p_contact_id uuid,
  p_nik_enc text,
  p_passport_number_enc text,
  p_kk_number_enc text,
  p_mother_name_enc text,
  p_birth_place text
) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_staff() then
    raise exception 'tidak diizinkan';
  end if;
  insert into public.jamaah_identity as ji (contact_id, nik_enc, passport_number_enc, kk_number_enc, mother_name_enc, birth_place, updated_by)
  values (p_contact_id, p_nik_enc, p_passport_number_enc, p_kk_number_enc, p_mother_name_enc, p_birth_place, auth.uid())
  on conflict (contact_id) do update set
    nik_enc             = coalesce(excluded.nik_enc, ji.nik_enc),
    passport_number_enc = coalesce(excluded.passport_number_enc, ji.passport_number_enc),
    kk_number_enc       = coalesce(excluded.kk_number_enc, ji.kk_number_enc),
    mother_name_enc     = coalesce(excluded.mother_name_enc, ji.mother_name_enc),
    birth_place         = coalesce(excluded.birth_place, ji.birth_place),
    updated_by          = auth.uid();
  insert into public.audit_log (actor_id, action, contact_id) values (auth.uid(), 'ubah_identitas', p_contact_id);
end $$;
revoke all on function public.save_identity(uuid, text, text, text, text, text) from public, anon;
grant execute on function public.save_identity(uuid, text, text, text, text, text) to authenticated;

-- ---------- View ringkas: sisa seat per keberangkatan ----------
create or replace view public.departure_seats with (security_invoker = true) as
select d.id, d.name, d.departure_date, d.return_date, d.seat_quota, d.package_id,
       count(c.id) filter (where c.stage in ('dp','cicilan','pelunasan','dokumen_lengkap','berangkat')) as seats_taken
from public.departures d
left join public.contacts c on c.departure_id = d.id
group by d.id;

-- ---------- View: total bayar per kontak ----------
create or replace view public.contact_payment_summary with (security_invoker = true) as
select c.id as contact_id, coalesce(sum(p.amount), 0)::bigint as total_paid, pk.price as package_price
from public.contacts c
left join public.payments p on p.contact_id = c.id
left join public.packages pk on pk.id = c.package_id
group by c.id, pk.price;

-- Anon tidak boleh apa-apa
revoke all on all tables in schema public from anon;
