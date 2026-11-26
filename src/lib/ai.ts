import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import type { SupabaseClient } from "@supabase/supabase-js";
import { STAGES, rupiah, tanggal } from "@/lib/labels";

/**
 * Asisten AI untuk CS (Claude API).
 * Env: ANTHROPIC_API_KEY (wajib), ANTHROPIC_MODEL (opsional, default claude-opus-5-5).
 * AI hanya membuat DRAF. Yang mengirim tetap manusia.
 */
export const AI_MODEL = process.env.ANTHROPIC_MODEL || "claude-opus-5-5";
// Jawaban AI palsu untuk tes lokal. Tidak pernah aktif di Vercel.
const aiMock = () => process.env.AI_MOCK === "1" && !process.env.VERCEL;
export const aiConfigured = () => Boolean(process.env.ANTHROPIC_API_KEY) || aiMock();

const INTENTS = ["tanya_harga", "tanya_jadwal", "tanya_dokumen", "tanya_fasilitas", "mau_daftar", "konfirmasi_bayar", "komplain", "salam_basa_basi", "lainnya"] as const;
export const INTENT_LABEL: Record<string, string> = {
  tanya_harga: "Tanya harga",
  tanya_jadwal: "Tanya jadwal",
  tanya_dokumen: "Tanya dokumen",
  tanya_fasilitas: "Tanya fasilitas",
  mau_daftar: "Mau daftar",
  konfirmasi_bayar: "Konfirmasi bayar",
  komplain: "Komplain",
  salam_basa_basi: "Salam / basa-basi",
  lainnya: "Lainnya",
};

let client: Anthropic | null = null;
const getClient = () => (client ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY }));

const BASE_RULES = `Kamu adalah asisten customer service WhatsApp untuk PT. Barokah Ridho Ilahi, travel Umroh & Haji resmi di Surabaya.
Tugasmu menulis DRAF balasan WhatsApp yang nanti dicek dan dikirim oleh CS manusia.

Gaya bahasa:
- Bahasa Indonesia yang ramah, sopan, dan hangat. Sapa dengan "Bapak/Ibu" (atau nama jika diketahui). Boleh salam islami yang wajar.
- Pendek dan enak dibaca di HP: 1-4 paragraf pendek, boleh pakai poin. Tanpa markdown tebal/miring yang berlebihan (WhatsApp memakai *teks* untuk tebal).
- Akhiri dengan ajakan langkah berikutnya yang jelas (misal tanya jumlah jamaah, rencana bulan berangkat, atau tawarkan jadwal konsultasi di kantor).

Aturan isi (wajib):
- Hanya gunakan fakta dari DATA PAKET dan PENGETAHUAN di bawah. Jangan mengarang harga, tanggal, hotel, maskapai, promo, atau nomor rekening.
- Kalau informasinya tidak ada, katakan akan dicek dan dikonfirmasi oleh tim, jangan menebak.
- Jangan pernah menjanjikan diskon, harga final khusus, refund, atau pengecualian. Untuk hal itu, bilang akan diteruskan ke tim/manajemen.
- Untuk komplain: minta maaf dengan tulus, tunjukkan empati, jangan membela diri, dan sampaikan bahwa tim akan segera menindaklanjuti.
- Jangan meminta data sensitif (NIK, nomor paspor, foto KTP) lewat chat kecuali jamaah sudah pada tahap pendaftaran.
- Tulis hanya isi pesannya saja, tanpa pembuka seperti "Berikut draf balasannya".`;

type Ctx = { system: Anthropic.TextBlockParam[]; history: Anthropic.MessageParam[]; contactLine: string };

async function buildContext(db: SupabaseClient, conversationId: string): Promise<Ctx> {
  const today = new Date().toISOString().slice(0, 10);
  const [{ data: conv }, { data: msgs }, { data: pkgs }, { data: deps }, { data: kb }] = await Promise.all([
    db
      .from("conversations")
      .select("id, contacts(full_name, city, stage, packages(name), departures(name, departure_date))")
      .eq("id", conversationId)
      .single(),
    db.from("messages").select("direction, body, kind, created_at").eq("conversation_id", conversationId).order("created_at", { ascending: false }).limit(40),
    db.from("packages").select("id, name, kind, price, duration_days, hotel_makkah, hotel_madinah, airline, description").eq("active", true).order("name"),
    db.from("departure_seats").select("name, package_id, departure_date, return_date, seat_quota, seats_taken").gte("departure_date", today).order("departure_date"),
    db.from("ai_knowledge").select("category, title, content").eq("active", true).order("category").order("title"),
  ]);

  const pkgText = (pkgs ?? [])
    .map((p) => {
      const ds = (deps ?? [])
        .filter((d) => d.package_id === p.id)
        .map((d) => `    - ${d.name}: berangkat ${tanggal(d.departure_date)}, pulang ${tanggal(d.return_date)}, sisa seat ${Math.max(0, d.seat_quota - d.seats_taken)}`)
        .join("\n");
      return `- ${p.name} (${p.kind}) | ${rupiah(p.price)} | ${p.duration_days ?? "?"} hari | maskapai ${p.airline ?? "-"} | hotel Makkah ${p.hotel_makkah ?? "-"}, Madinah ${p.hotel_madinah ?? "-"}${p.description ? `\n  Keterangan: ${p.description}` : ""}${ds ? `\n  Jadwal:\n${ds}` : "\n  Jadwal: belum ada jadwal terbuka"}`;
    })
    .join("\n");
  const kbText = (kb ?? []).map((k) => `### [${k.category}] ${k.title}\n${k.content}`).join("\n\n");

  // Bagian stabil diletakkan di depan + cache_control supaya hemat biaya (prompt caching)
  const system: Anthropic.TextBlockParam[] = [
    { type: "text", text: BASE_RULES },
    {
      type: "text",
      text: `DATA PAKET AKTIF:\n${pkgText || "(belum ada)"}\n\nPENGETAHUAN TAMBAHAN:\n${kbText || "(belum ada)"}`,
      cache_control: { type: "ephemeral" },
    },
  ];

  const c = (conv?.contacts ?? null) as unknown as {
    full_name: string; city: string | null; stage: string;
    packages: { name: string } | null; departures: { name: string; departure_date: string } | null;
  } | null;
  const contactLine = c
    ? `Nama: ${c.full_name}. Kota: ${c.city ?? "-"}. Tahap: ${STAGES.find((s) => s.key === c.stage)?.label}. Paket diminati: ${c.packages?.name ?? "-"}. Jadwal: ${c.departures ? `${c.departures.name} (${tanggal(c.departures.departure_date)})` : "-"}.`
    : "";

  const transcript = (msgs ?? [])
    .reverse()
    .map((m) => `${m.direction === "in" ? "JAMAAH" : "CS"} (${new Date(m.created_at).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })}): ${m.body ?? `[${m.kind}]`}`)
    .join("\n");

  const history: Anthropic.MessageParam[] = [
    {
      role: "user",
      content: `Tanggal hari ini: ${today}.\nData kontak: ${contactLine}\n\nRiwayat chat (lama ke baru):\n${transcript || "(kosong)"}`,
    },
  ];
  return { system, history, contactLine };
}

async function logUsage(db: SupabaseClient, kind: string, actorId: string, conversationId: string, usage: Anthropic.Beta.BetaUsage | undefined) {
  await db.from("ai_usage").insert({
    kind,
    model: AI_MODEL,
    input_tokens: (usage?.input_tokens ?? 0) + (usage?.cache_creation_input_tokens ?? 0),
    output_tokens: usage?.output_tokens ?? 0,
    cache_read_tokens: usage?.cache_read_input_tokens ?? 0,
    actor_id: actorId,
    conversation_id: conversationId,
  });
}

async function callClaude(system: Anthropic.TextBlockParam[], messages: Anthropic.MessageParam[], extra: Partial<Anthropic.Beta.MessageCreateParamsNonStreaming> = {}) {
  const res = await getClient().beta.messages.create({
    model: AI_MODEL,
    max_tokens: 4000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default", // kalau ditolak filter keamanan, coba model cadangan
    output_config: { effort: "low" },
    system,
    messages,
    ...extra,
  });
  if (res.stop_reason === "refusal") throw new Error("AI menolak memproses percakapan ini.");
  const text = res.content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
    .map((b) => b.text)
    .join("")
    .trim();
  return { text, usage: res.usage };
}

function friendlyError(e: unknown): string {
  if (e instanceof Anthropic.AuthenticationError) return "API key Claude salah atau sudah tidak aktif.";
  if (e instanceof Anthropic.RateLimitError) return "AI sedang sibuk (batas pemakaian). Coba lagi sebentar.";
  if (e instanceof Anthropic.APIConnectionError) return "Tidak bisa terhubung ke server AI.";
  if (e instanceof Anthropic.APIError) return `Error dari AI (${e.status}).`;
  return (e as Error).message;
}

export async function draftReply(db: SupabaseClient, conversationId: string, actorId: string, hint?: string): Promise<{ text?: string; error?: string }> {
  if (!aiConfigured()) return { error: "AI belum aktif. Admin perlu mengisi ANTHROPIC_API_KEY." };
  const ctx = await buildContext(db, conversationId);
  if (aiMock()) {
    return { text: `Wa'alaikumussalam, terima kasih sudah menghubungi Barokah Ridho Ilahi 🙏\n\n[DRAF CONTOH AI] ${ctx.contactLine}${hint ? `\nCatatan CS: ${hint}` : ""}` };
  }
  try {
    const instr = `Tulis draf balasan WhatsApp berikutnya dari CS untuk jamaah ini, menanggapi pesan-pesan terakhir jamaah.${hint ? `\nArahan tambahan dari CS: ${hint}` : ""}`;
    const { text, usage } = await callClaude(ctx.system, [...ctx.history, { role: "user", content: instr }]);
    await logUsage(db, "draft", actorId, conversationId, usage);
    if (!text) return { error: "AI tidak menghasilkan jawaban. Coba lagi." };
    return { text };
  } catch (e) {
    return { error: friendlyError(e) };
  }
}

export type Analysis = {
  ringkasan: string;
  niat: (typeof INTENTS)[number];
  tahap_saran: string | null;
  alasan: string;
  perlu_manusia: boolean;
};

const ANALYSIS_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["ringkasan", "niat", "tahap_saran", "alasan", "perlu_manusia"],
  properties: {
    ringkasan: { type: "string", description: "Ringkasan percakapan 2-3 kalimat untuk CS." },
    niat: { type: "string", enum: [...INTENTS] },
    tahap_saran: {
      anyOf: [{ type: "string", enum: STAGES.map((s) => s.key) }, { type: "null" }],
      description: "Tahap pipeline yang paling cocok sekarang, atau null kalau tahap saat ini sudah tepat / belum jelas.",
    },
    alasan: { type: "string", description: "Alasan singkat saran tahap." },
    perlu_manusia: { type: "boolean", description: "true kalau ada komplain, minta refund/diskon, atau hal sensitif yang harus ditangani manusia segera." },
  },
} as const;

export async function analyzeConversation(db: SupabaseClient, conversationId: string, actorId: string): Promise<{ data?: Analysis; error?: string }> {
  if (!aiConfigured()) return { error: "AI belum aktif. Admin perlu mengisi ANTHROPIC_API_KEY." };
  const ctx = await buildContext(db, conversationId);
  let data: Analysis;
  if (aiMock()) {
    data = { ringkasan: "[CONTOH] Jamaah menanyakan paket dan jadwal, tampak tertarik.", niat: "tanya_jadwal", tahap_saran: "follow_up", alasan: "Sudah menerima info paket dan bertanya lanjut.", perlu_manusia: false };
  } else {
    try {
      const stageList = STAGES.map((s) => `${s.key} = ${s.label}`).join(", ");
      const { text, usage } = await callClaude(
        ctx.system,
        [
          ...ctx.history,
          {
            role: "user",
            content: `Analisis percakapan di atas untuk CS. Tahap pipeline yang tersedia: ${stageList}. Sarankan tahap hanya jika ada bukti jelas di chat (misal jamaah bilang sudah transfer DP -> dp). Jangan sarankan mundur tahap.`,
          },
        ],
        { output_config: { effort: "low", format: { type: "json_schema", schema: ANALYSIS_SCHEMA as unknown as Record<string, unknown> } } },
      );
      await logUsage(db, "analisis", actorId, conversationId, usage);
      data = JSON.parse(text) as Analysis;
    } catch (e) {
      return { error: friendlyError(e) };
    }
  }
  const { error } = await db
    .from("conversations")
    .update({
      ai_summary: data.ringkasan,
      ai_intent: data.niat,
      ai_suggested_stage: data.tahap_saran,
      ai_reason: data.alasan,
      ai_needs_human: data.perlu_manusia,
      ai_updated_at: new Date().toISOString(),
    })
    .eq("id", conversationId);
  if (error) return { error: error.message };
  return { data };
}
