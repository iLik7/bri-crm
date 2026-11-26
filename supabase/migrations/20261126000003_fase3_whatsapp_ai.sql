-- =====================================================================
-- BRI CRM - Fase 3 & 4: Inbox WhatsApp + AI
-- =====================================================================

create type public.msg_direction as enum ('in', 'out');
create type public.msg_status as enum ('diterima', 'terkirim', 'sampai', 'dibaca', 'gagal', 'simulasi');

-- Satu percakapan per kontak (nomor WA)
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid not null unique references public.contacts (id) on delete cascade,
  last_message_at timestamptz,
  last_message_preview text,
  last_inbound_at timestamptz,            -- untuk jendela 24 jam WhatsApp
  unread_count int not null default 0,
  status text not null default 'terbuka' check (status in ('terbuka', 'selesai')),
  -- hasil analisis AI
  ai_summary text,
  ai_intent text,
  ai_suggested_stage public.pipeline_stage,
  ai_reason text,
  ai_needs_human boolean,
  ai_updated_at timestamptz,
  created_at timestamptz not null default now()
);
create index conversations_last_idx on public.conversations (last_message_at desc nulls last);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  direction public.msg_direction not null,
  wa_message_id text unique,
  kind text not null default 'text',      -- text, image, document, audio, video, sticker, location, template, lainnya
  body text,
  status public.msg_status not null,
  error text,
  sent_by uuid references public.profiles (id) on delete set null,
  ai_drafted boolean not null default false,
  created_at timestamptz not null default now()
);
create index messages_conv_idx on public.messages (conversation_id, created_at);

-- Update ringkasan percakapan setiap ada pesan baru
create or replace function public.on_message_insert()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.conversations set
    last_message_at = new.created_at,
    last_message_preview = left(coalesce(new.body, '[' || new.kind || ']'), 140),
    last_inbound_at = case when new.direction = 'in' then new.created_at else last_inbound_at end,
    unread_count = case when new.direction = 'in' then unread_count + 1 else unread_count end,
    status = case when new.direction = 'in' then 'terbuka' else status end
  where id = new.conversation_id;
  return new;
end $$;
create trigger messages_after_insert after insert on public.messages
  for each row execute function public.on_message_insert();

-- ---------- Knowledge base AI ----------
create table public.ai_knowledge (
  id uuid primary key default gen_random_uuid(),
  category text not null default 'faq' check (category in ('info', 'faq', 'aturan')),
  title text not null,
  content text not null,
  active boolean not null default true,
  updated_by uuid references public.profiles (id) on delete set null default auth.uid(),
  updated_at timestamptz not null default now()
);
create trigger ai_knowledge_updated before update on public.ai_knowledge
  for each row execute function public.set_updated_at();

-- Catatan pemakaian AI (buat pantau biaya)
create table public.ai_usage (
  id bigint generated always as identity primary key,
  kind text not null,                      -- draft, analisis
  model text not null,
  input_tokens int not null default 0,
  output_tokens int not null default 0,
  cache_read_tokens int not null default 0,
  actor_id uuid references public.profiles (id) on delete set null,
  conversation_id uuid references public.conversations (id) on delete set null,
  created_at timestamptz not null default now()
);

-- ---------- RLS ----------
alter table public.conversations enable row level security;
alter table public.messages      enable row level security;
alter table public.ai_knowledge  enable row level security;
alter table public.ai_usage      enable row level security;

create policy "staf lihat percakapan" on public.conversations for select using (public.is_staff());
create policy "staf ubah percakapan" on public.conversations for update using (public.is_staff());
create policy "staf buat percakapan" on public.conversations for insert with check (public.is_staff());

create policy "staf lihat pesan" on public.messages for select using (public.is_staff());
-- Pesan keluar dicatat oleh server atas nama staf; pesan masuk hanya lewat webhook (service role)
create policy "staf catat pesan keluar" on public.messages for insert
  with check (public.is_staff() and direction = 'out' and sent_by = auth.uid());

create policy "staf lihat knowledge" on public.ai_knowledge for select using (public.is_staff());
create policy "admin tambah knowledge" on public.ai_knowledge for insert with check (public.is_admin());
create policy "admin ubah knowledge" on public.ai_knowledge for update using (public.is_admin());
create policy "admin hapus knowledge" on public.ai_knowledge for delete using (public.is_admin());

create policy "staf catat pemakaian ai" on public.ai_usage for insert with check (public.is_staff() and actor_id = auth.uid());
create policy "admin lihat pemakaian ai" on public.ai_usage for select using (public.is_admin());

revoke all on public.conversations, public.messages, public.ai_knowledge, public.ai_usage from anon;

-- Realtime untuk inbox
alter publication supabase_realtime add table public.messages;
alter publication supabase_realtime add table public.conversations;
