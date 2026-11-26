-- =====================================================================
-- BRI CRM - Fase 2: Pipeline, tugas, riwayat tahap
-- =====================================================================

-- Kapan terakhir pindah tahap (buat "sudah X hari di tahap ini")
alter table public.contacts add column stage_changed_at timestamptz not null default now();

-- Riwayat perpindahan tahap (dipakai untuk metrik konversi di Fase 5)
create table public.stage_history (
  id bigint generated always as identity primary key,
  contact_id uuid not null references public.contacts (id) on delete cascade,
  from_stage public.pipeline_stage,
  to_stage public.pipeline_stage not null,
  changed_by uuid references public.profiles (id) on delete set null,
  changed_at timestamptz not null default now()
);
create index stage_history_contact_idx on public.stage_history (contact_id, changed_at desc);

create or replace function public.track_stage_change()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into public.stage_history (contact_id, from_stage, to_stage, changed_by)
    values (new.id, null, new.stage, auth.uid());
  elsif new.stage is distinct from old.stage then
    new.stage_changed_at = now();
    insert into public.stage_history (contact_id, from_stage, to_stage, changed_by)
    values (new.id, old.stage, new.stage, auth.uid());
  end if;
  return new;
end $$;

create trigger contacts_stage_before before update of stage on public.contacts
  for each row execute function public.track_stage_change();
create trigger contacts_stage_insert after insert on public.contacts
  for each row execute function public.track_stage_change();

alter table public.stage_history enable row level security;
create policy "staf lihat riwayat tahap" on public.stage_history for select using (public.is_staff());

-- ---------- Tugas / reminder ----------
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid references public.contacts (id) on delete cascade,
  title text not null check (length(title) between 1 and 300),
  due_date date,
  assigned_to uuid references public.profiles (id) on delete set null,
  done boolean not null default false,
  done_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index tasks_open_idx on public.tasks (done, due_date);
create index tasks_contact_idx on public.tasks (contact_id);

alter table public.tasks enable row level security;
create policy "staf lihat tugas" on public.tasks for select using (public.is_staff());
create policy "staf tambah tugas" on public.tasks for insert with check (public.is_staff());
create policy "staf ubah tugas" on public.tasks for update using (public.is_staff());
create policy "pembuat/admin hapus tugas" on public.tasks for delete using (created_by = auth.uid() or public.is_admin());

revoke all on public.stage_history, public.tasks from anon;

-- ---------- Seat: alumni ikut dihitung (keberangkatan yang sudah lewat), plus jumlah peminat ----------
drop view if exists public.departure_seats;
create view public.departure_seats with (security_invoker = true) as
select d.id, d.name, d.departure_date, d.return_date, d.seat_quota, d.package_id, d.notes,
       count(c.id) filter (where c.stage in ('dp','cicilan','pelunasan','dokumen_lengkap','berangkat','alumni')) as seats_taken,
       count(c.id) filter (where c.stage in ('lead','dikasih_paket','follow_up')) as prospects
from public.departures d
left join public.contacts c on c.departure_id = d.id
group by d.id;
