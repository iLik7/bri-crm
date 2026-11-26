import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Integrasi langsung ke Meta WhatsApp Cloud API (tanpa BSP).
 * Env yang dibutuhkan (diisi setelah nomor & Meta Business siap):
 *   WHATSAPP_TOKEN            - System User access token (permanen)
 *   WHATSAPP_PHONE_NUMBER_ID  - ID nomor dari WhatsApp Manager
 *   WHATSAPP_APP_SECRET       - App Secret, untuk cek tanda tangan webhook
 *   WHATSAPP_VERIFY_TOKEN     - teks bebas, sama dengan yang diisi di setelan webhook Meta
 *   WHATSAPP_API_VERSION      - opsional, default v21.0
 * Kalau belum diisi, aplikasi berjalan dalam MODE SIMULASI: pesan keluar tidak benar-benar terkirim.
 */
export function waConfigured() {
  return Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);
}

const graphUrl = (path: string) =>
  `https://graph.facebook.com/${process.env.WHATSAPP_API_VERSION ?? "v21.0"}/${path}`;

/** Jendela 24 jam: pesan bebas hanya boleh dikirim max 24 jam setelah pesan terakhir dari jamaah. */
export function windowOpen(lastInboundAt: string | null | undefined): boolean {
  if (!lastInboundAt) return false;
  return Date.now() - new Date(lastInboundAt).getTime() < 24 * 3600 * 1000;
}

export async function sendText(to: string, body: string): Promise<{ id?: string; error?: string }> {
  if (!waConfigured()) return { error: "SIMULASI" };
  try {
    const res = await fetch(graphUrl(`${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to,
        type: "text",
        text: { preview_url: true, body },
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return { error: json?.error?.message ?? `HTTP ${res.status}` };
    return { id: json?.messages?.[0]?.id };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

/** Cek header X-Hub-Signature-256 dari Meta. */
export function verifySignature(rawBody: string, header: string | null): boolean {
  const secret = process.env.WHATSAPP_APP_SECRET;
  if (!secret || !header?.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
  const got = header.slice("sha256=".length);
  if (got.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(got, "hex"), Buffer.from(expected, "hex"));
}

// ---------- Bentuk payload webhook Meta (yang kita pakai saja) ----------
type WaMessage = {
  from: string;
  id: string;
  timestamp: string;
  type: string;
  text?: { body: string };
  image?: { caption?: string };
  document?: { caption?: string; filename?: string };
  video?: { caption?: string };
  button?: { text: string };
  interactive?: { button_reply?: { title: string }; list_reply?: { title: string } };
  location?: { latitude: number; longitude: number; name?: string };
};
type WaStatus = { id: string; status: "sent" | "delivered" | "read" | "failed"; errors?: { title?: string; message?: string }[] };
export type WaWebhookPayload = {
  object?: string;
  entry?: {
    changes?: {
      field?: string;
      value?: {
        contacts?: { wa_id: string; profile?: { name?: string } }[];
        messages?: WaMessage[];
        statuses?: WaStatus[];
      };
    }[];
  }[];
};

function messageText(m: WaMessage): string | null {
  switch (m.type) {
    case "text":
      return m.text?.body ?? null;
    case "image":
      return m.image?.caption ?? null;
    case "video":
      return m.video?.caption ?? null;
    case "document":
      return m.document?.caption ?? m.document?.filename ?? null;
    case "button":
      return m.button?.text ?? null;
    case "interactive":
      return m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title ?? null;
    case "location":
      return m.location ? `📍 ${m.location.name ?? ""} (${m.location.latitude}, ${m.location.longitude})`.trim() : null;
    default:
      return null;
  }
}

const STATUS_MAP = { sent: "terkirim", delivered: "sampai", read: "dibaca", failed: "gagal" } as const;
const STATUS_RANK: Record<string, number> = { terkirim: 1, sampai: 2, dibaca: 3, gagal: 4 };

/** Ambil/buat kontak + percakapan untuk nomor WA. */
export async function ensureConversation(db: SupabaseClient, phone: string, name?: string | null) {
  let { data: contact } = await db.from("contacts").select("id").eq("phone", phone).maybeSingle();
  if (!contact) {
    const ins = await db
      .from("contacts")
      .insert({ phone, full_name: name?.trim() || `WA ${phone}`, source: "whatsapp", stage: "lead", tags: ["dari-wa"] })
      .select("id")
      .single();
    if (ins.error) {
      // balapan: kontak dibuat bersamaan
      const again = await db.from("contacts").select("id").eq("phone", phone).single();
      contact = again.data;
    } else {
      contact = ins.data;
      await db.from("documents").insert(
        ["paspor", "ktp", "kk", "vaksin_meningitis", "pas_foto", "buku_nikah", "akta_lahir"].map((d) => ({ contact_id: ins.data.id, doc_type: d })),
      );
    }
  }
  if (!contact) throw new Error("Gagal membuat kontak");
  const { data: conv } = await db
    .from("conversations")
    .upsert({ contact_id: contact.id }, { onConflict: "contact_id", ignoreDuplicates: false })
    .select("id")
    .single();
  return { contactId: contact.id as string, conversationId: conv!.id as string };
}

/**
 * Proses payload webhook. `db` HARUS client service-role (pesan masuk tidak punya user login).
 * Aman dipanggil ulang dengan payload yang sama (Meta bisa kirim ulang): wa_message_id unik.
 */
export async function processWebhook(db: SupabaseClient, payload: WaWebhookPayload) {
  let inbound = 0;
  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const v = change.value;
      if (!v) continue;
      const names = Object.fromEntries((v.contacts ?? []).map((c) => [c.wa_id, c.profile?.name]));

      for (const m of v.messages ?? []) {
        const { conversationId } = await ensureConversation(db, m.from, names[m.from]);
        const { error } = await db.from("messages").insert({
          conversation_id: conversationId,
          direction: "in",
          wa_message_id: m.id,
          kind: m.type,
          body: messageText(m),
          status: "diterima",
          created_at: new Date(Number(m.timestamp) * 1000 || Date.now()).toISOString(),
        });
        if (error && error.code !== "23505") throw new Error(error.message);
        if (!error) inbound++;
      }

      for (const s of v.statuses ?? []) {
        const next = STATUS_MAP[s.status];
        if (!next) continue;
        const { data: cur } = await db.from("messages").select("id, status").eq("wa_message_id", s.id).maybeSingle();
        if (!cur || (STATUS_RANK[cur.status] ?? 0) >= STATUS_RANK[next]) continue; // jangan mundur (read -> delivered)
        await db
          .from("messages")
          .update({ status: next, error: s.errors?.[0]?.message ?? s.errors?.[0]?.title ?? null })
          .eq("id", cur.id);
      }
    }
  }
  return { inbound };
}

/** Bikin payload palsu berformat Meta, untuk mode simulasi & tes. */
export function fakeInboundPayload(phone: string, name: string, text: string): WaWebhookPayload {
  return {
    object: "whatsapp_business_account",
    entry: [
      {
        changes: [
          {
            field: "messages",
            value: {
              contacts: [{ wa_id: phone, profile: { name } }],
              messages: [
                {
                  from: phone,
                  id: `sim.${Date.now()}.${Math.random().toString(36).slice(2)}`,
                  timestamp: String(Math.floor(Date.now() / 1000)),
                  type: "text",
                  text: { body: text },
                },
              ],
            },
          },
        ],
      },
    ],
  };
}
