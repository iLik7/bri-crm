import { createClient } from "@/lib/supabase/server";
import { getProfile } from "@/lib/auth";
import { waConfigured } from "@/lib/whatsapp";
import { ConversationList, InboxRealtime, InboxShell, type ConvRow } from "./parts";

export default async function InboxLayout({ children }: { children: React.ReactNode }) {
  const me = await getProfile();
  const supabase = await createClient();
  const { data } = await supabase
    .from("conversations")
    .select("id, last_message_at, last_message_preview, unread_count, status, ai_needs_human, contacts(full_name, phone, stage, assigned_to)")
    .order("last_message_at", { ascending: false, nullsFirst: false })
    .limit(300);

  const rows: ConvRow[] = (data ?? []).map((c) => {
    const ct = c.contacts as unknown as { full_name: string; phone: string; stage: string; assigned_to: string | null };
    return {
      id: c.id,
      name: ct.full_name,
      phone: ct.phone,
      stage: ct.stage,
      mine: ct.assigned_to === me.id,
      at: c.last_message_at,
      preview: c.last_message_preview,
      unread: c.unread_count,
      status: c.status,
      urgent: Boolean(c.ai_needs_human),
    };
  });

  return (
    <InboxShell simulation={!waConfigured()}>
      <InboxRealtime />
      <ConversationList rows={rows} />
      {children}
    </InboxShell>
  );
}
