import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getProfile } from "@/lib/auth";
import { StageBadge } from "@/components/ui";
import { displayPhone, stageInfo } from "@/lib/labels";
import { windowOpen, waConfigured } from "@/lib/whatsapp";
import { aiConfigured, INTENT_LABEL } from "@/lib/ai";
import { AiPanel, Composer, MarkRead, MessageList, StatusToggle, type Msg } from "./chat";

export default async function ChatPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  await getProfile();
  const supabase = await createClient();
  const [{ data: conv }, { data: msgs }] = await Promise.all([
    supabase
      .from("conversations")
      .select("*, contacts(id, full_name, phone, stage, city, packages(name))")
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("messages")
      .select("id, direction, kind, body, status, error, created_at, ai_drafted, sender:profiles(full_name)")
      .eq("conversation_id", id)
      .order("created_at", { ascending: true })
      .limit(500),
  ]);
  if (!conv) notFound();
  const c = conv.contacts as unknown as { id: string; full_name: string; phone: string; stage: string; city: string | null; packages: { name: string } | null };
  const messages: Msg[] = (msgs ?? []).map((m) => ({
    id: m.id,
    direction: m.direction,
    kind: m.kind,
    body: m.body,
    status: m.status,
    error: m.error,
    at: m.created_at,
    ai: m.ai_drafted,
    sender: (m.sender as unknown as { full_name: string } | null)?.full_name ?? null,
  }));
  const open = windowOpen(conv.last_inbound_at);
  const hoursLeft = conv.last_inbound_at ? Math.max(0, 24 - (Date.now() - new Date(conv.last_inbound_at).getTime()) / 3600000) : 0;

  return (
    <section className="flex min-w-0 flex-1">
      <MarkRead id={id} unread={conv.unread_count} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 border-b border-navy/10 px-3 py-2.5">
          <Link href="/inbox" className="btn-ghost px-2 py-1 md:hidden" aria-label="Kembali">←</Link>
          <div className="min-w-0 flex-1">
            <Link href={`/kontak/${c.id}`} className="block truncate font-bold hover:underline">{c.full_name}</Link>
            <p className="truncate text-xs text-navy/60">
              {displayPhone(c.phone)} · {c.packages?.name ?? "Belum pilih paket"}
            </p>
          </div>
          <StageBadge stage={c.stage} />
          <StatusToggle id={id} status={conv.status} />
        </header>

        <MessageList messages={messages} />

        <div className="border-t border-navy/10 bg-cream p-3">
          {!open ? (
            <p className="mb-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
              {conv.last_inbound_at
                ? "Sudah lewat 24 jam sejak jamaah terakhir chat. Aturan WhatsApp: pesan bebas tidak bisa dikirim, harus pakai template resmi (menyusul di Fase 5)."
                : "Jamaah ini belum pernah chat duluan. Untuk menyapa duluan, WhatsApp mewajibkan template resmi (menyusul di Fase 5)."}
            </p>
          ) : (
            hoursLeft < 4 && (
              <p className="mb-2 text-xs text-amber-800">Jendela balas bebas tinggal ±{Math.ceil(hoursLeft)} jam lagi.</p>
            )
          )}
          <Composer id={id} disabled={!open} aiOn={aiConfigured()} simulation={!waConfigured()} />
        </div>
      </div>

      <AiPanel
        id={id}
        aiOn={aiConfigured()}
        summary={conv.ai_summary}
        intent={conv.ai_intent ? INTENT_LABEL[conv.ai_intent] ?? conv.ai_intent : null}
        suggested={conv.ai_suggested_stage && conv.ai_suggested_stage !== c.stage ? stageInfo(conv.ai_suggested_stage).label : null}
        reason={conv.ai_reason}
        needsHuman={Boolean(conv.ai_needs_human)}
        updatedAt={conv.ai_updated_at}
      />
    </section>
  );
}
