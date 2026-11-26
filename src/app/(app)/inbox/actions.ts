"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { fakeInboundPayload, processWebhook, sendText, waConfigured, windowOpen } from "@/lib/whatsapp";
import { analyzeConversation, draftReply } from "@/lib/ai";
import { normalizePhone, STAGES } from "@/lib/labels";

type Result = { error?: string; ok?: string };

export async function sendMessage(conversationId: string, body: string, aiDrafted: boolean): Promise<Result> {
  const me = await getProfile();
  const text = body.trim();
  if (!text) return { error: "Pesan masih kosong." };
  if (text.length > 4000) return { error: "Pesan terlalu panjang (maks 4000 huruf)." };
  const supabase = await createClient();
  const { data: conv } = await supabase
    .from("conversations")
    .select("id, last_inbound_at, contacts(phone)")
    .eq("id", conversationId)
    .single();
  if (!conv) return { error: "Percakapan tidak ditemukan." };
  if (!windowOpen(conv.last_inbound_at)) {
    return { error: "Sudah lewat 24 jam sejak pesan terakhir jamaah. Aturan WhatsApp: harus pakai template resmi (fitur template menyusul di Fase 5)." };
  }
  const phone = (conv.contacts as unknown as { phone: string }).phone;
  const r = await sendText(phone, text);
  const simulated = r.error === "SIMULASI";
  const { error } = await supabase.from("messages").insert({
    conversation_id: conversationId,
    direction: "out",
    kind: "text",
    body: text,
    wa_message_id: r.id ?? null,
    status: simulated ? "simulasi" : r.error ? "gagal" : "terkirim",
    error: simulated ? null : r.error ?? null,
    sent_by: me.id,
    ai_drafted: aiDrafted,
  });
  if (error) return { error: error.message };
  await supabase.from("conversations").update({ unread_count: 0 }).eq("id", conversationId);
  revalidatePath(`/inbox/${conversationId}`);
  if (r.error && !simulated) return { error: `Gagal terkirim ke WhatsApp: ${r.error}` };
  return { ok: simulated ? "Tersimpan (mode simulasi, tidak benar-benar terkirim)." : "Terkirim." };
}

export async function markRead(conversationId: string) {
  await getProfile();
  const supabase = await createClient();
  await supabase.from("conversations").update({ unread_count: 0 }).eq("id", conversationId).gt("unread_count", 0);
}

export async function setConversationStatus(conversationId: string, status: "terbuka" | "selesai") {
  await getProfile();
  const supabase = await createClient();
  await supabase.from("conversations").update({ status, unread_count: 0 }).eq("id", conversationId);
  revalidatePath(`/inbox/${conversationId}`);
}

export async function aiDraft(conversationId: string, hint: string): Promise<{ text?: string; error?: string }> {
  const me = await getProfile();
  const supabase = await createClient();
  return draftReply(supabase, conversationId, me.id, hint.trim() || undefined);
}

export async function aiAnalyze(conversationId: string): Promise<Result> {
  const me = await getProfile();
  const supabase = await createClient();
  const r = await analyzeConversation(supabase, conversationId, me.id);
  if (r.error) return { error: r.error };
  revalidatePath(`/inbox/${conversationId}`);
  return { ok: "Analisis diperbarui." };
}

export async function applySuggestedStage(conversationId: string): Promise<Result> {
  await getProfile();
  const supabase = await createClient();
  const { data: conv } = await supabase.from("conversations").select("contact_id, ai_suggested_stage").eq("id", conversationId).single();
  if (!conv?.ai_suggested_stage || !STAGES.some((s) => s.key === conv.ai_suggested_stage)) return { error: "Tidak ada saran tahap." };
  const { error } = await supabase.from("contacts").update({ stage: conv.ai_suggested_stage }).eq("id", conv.contact_id);
  if (error) return { error: error.message };
  await supabase.from("conversations").update({ ai_suggested_stage: null }).eq("id", conversationId);
  revalidatePath(`/inbox/${conversationId}`);
  revalidatePath("/pipeline");
  return { ok: "Tahap dipindah." };
}

/** Buka (atau buat) percakapan untuk kontak, lalu pindah ke inbox. */
export async function openConversation(contactId: string) {
  await getProfile();
  const supabase = await createClient();
  const { data: existing } = await supabase.from("conversations").select("id").eq("contact_id", contactId).maybeSingle();
  let id = existing?.id;
  if (!id) {
    const { data, error } = await supabase.from("conversations").insert({ contact_id: contactId }).select("id").single();
    if (error) throw new Error(error.message);
    id = data.id;
  }
  redirect(`/inbox/${id}`);
}

/** MODE SIMULASI: pura-pura ada chat masuk dari Meta. Mati otomatis kalau WhatsApp asli sudah tersambung. */
export async function simulateInbound(phoneInput: string, name: string, text: string): Promise<Result & { conversationId?: string }> {
  await getProfile();
  if (waConfigured()) return { error: "Simulasi dimatikan karena WhatsApp asli sudah tersambung." };
  const phone = normalizePhone(phoneInput);
  if (!/^62\d{8,13}$/.test(phone)) return { error: "No. HP tidak valid." };
  if (!text.trim()) return { error: "Isi pesannya dulu." };
  const db = createAdminClient();
  await processWebhook(db, fakeInboundPayload(phone, name.trim() || `WA ${phone}`, text.trim()));
  const { data } = await db.from("contacts").select("conversations(id)").eq("phone", phone).single();
  const conv = (data?.conversations as unknown as { id: string } | { id: string }[] | null);
  const conversationId = Array.isArray(conv) ? conv[0]?.id : conv?.id;
  revalidatePath("/inbox", "layout");
  return { ok: "Chat masuk disimulasikan.", conversationId };
}
