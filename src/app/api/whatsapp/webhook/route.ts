import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { processWebhook, verifySignature, type WaWebhookPayload } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

/** Verifikasi webhook oleh Meta (sekali saat setup). */
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const token = process.env.WHATSAPP_VERIFY_TOKEN;
  if (token && p.get("hub.mode") === "subscribe" && p.get("hub.verify_token") === token) {
    return new NextResponse(p.get("hub.challenge") ?? "", { status: 200 });
  }
  return new NextResponse("Forbidden", { status: 403 });
}

/** Pesan masuk & status pengiriman dari Meta. */
export async function POST(req: NextRequest) {
  const raw = await req.text();
  if (!verifySignature(raw, req.headers.get("x-hub-signature-256"))) {
    return new NextResponse("Invalid signature", { status: 401 });
  }
  let payload: WaWebhookPayload;
  try {
    payload = JSON.parse(raw);
  } catch {
    return new NextResponse("Bad JSON", { status: 400 });
  }
  try {
    await processWebhook(createAdminClient(), payload);
  } catch (e) {
    console.error("[webhook] gagal proses:", (e as Error).message);
    // 500 supaya Meta mengirim ulang nanti
    return new NextResponse("Error", { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
