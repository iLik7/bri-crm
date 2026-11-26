"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { createClient } from "@/lib/supabase/client";
import { displayPhone, stageInfo } from "@/lib/labels";
import { simulateInbound } from "./actions";

export type ConvRow = {
  id: string;
  name: string;
  phone: string;
  stage: string;
  mine: boolean;
  at: string | null;
  preview: string | null;
  unread: number;
  status: string;
  urgent: boolean;
};

/** Dengarkan perubahan pesan/percakapan lalu muat ulang data (realtime + cadangan polling). */
export function InboxRealtime() {
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    const refresh = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => router.refresh(), 300);
    };
    const supabase = createClient();
    const ch = supabase
      .channel("inbox")
      .on("postgres_changes", { event: "*", schema: "public", table: "messages" }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "conversations" }, refresh)
      .subscribe();
    const poll = setInterval(() => document.visibilityState === "visible" && router.refresh(), 20000);
    return () => {
      supabase.removeChannel(ch);
      clearInterval(poll);
    };
  }, [router]);
  return null;
}

export function InboxShell({ children, simulation }: { children: React.ReactNode; simulation: boolean }) {
  return (
    <div className="-mx-4 -my-6 flex h-[calc(100dvh-57px)] flex-col sm:-mx-6 lg:-my-8 lg:h-dvh">
      {simulation && (
        <div className="shrink-0 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900">
          <b>Mode simulasi:</b> WhatsApp belum tersambung. Pesan yang dikirim dari sini tidak benar-benar terkirim ke jamaah.
        </div>
      )}
      <div className="flex min-h-0 flex-1 bg-white">{children}</div>
    </div>
  );
}

const timeLabel = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  return new Intl.DateTimeFormat("id-ID", sameDay ? { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" } : { day: "numeric", month: "short", timeZone: "Asia/Jakarta" }).format(d);
};

export function ConversationList({ rows }: { rows: ConvRow[] }) {
  const path = usePathname();
  const activeId = path.split("/")[2];
  const [q, setQ] = useState("");
  const [tab, setTab] = useState<"semua" | "belum" | "saya">("semua");
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    const digits = t.replace(/[^0-9]/g, "");
    return rows.filter(
      (r) =>
        (tab === "semua" || (tab === "belum" && r.unread > 0) || (tab === "saya" && r.mine)) &&
        (!t || r.name.toLowerCase().includes(t) || (digits.length >= 3 && r.phone.includes(digits.replace(/^0/, "62")))),
    );
  }, [rows, q, tab]);
  const unreadTotal = rows.filter((r) => r.unread > 0).length;

  return (
    <aside className={`w-full shrink-0 flex-col border-r border-navy/10 md:flex md:w-80 ${activeId ? "hidden" : "flex"}`}>
      <div className="border-b border-navy/10 p-3">
        <div className="mb-2 flex items-center justify-between">
          <h1 className="text-xl font-bold">Inbox</h1>
          <SimulateButton />
        </div>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari nama / no. HP" className="input" />
        <div className="mt-2 flex gap-1 text-xs font-bold">
          {([["semua", "Semua"], ["belum", `Belum dibaca${unreadTotal ? ` (${unreadTotal})` : ""}`], ["saya", "Pegangan saya"]] as const).map(([k, l]) => (
            <button key={k} onClick={() => setTab(k)} className={`rounded-full px-2.5 py-1 ${tab === k ? "bg-navy text-white" : "text-navy/60 hover:bg-navy-50"}`}>
              {l}
            </button>
          ))}
        </div>
      </div>
      <ul className="flex-1 overflow-y-auto">
        {list.map((r) => (
          <li key={r.id}>
            <Link
              href={`/inbox/${r.id}`}
              className={`flex gap-3 border-b border-navy/5 px-3 py-3 hover:bg-cream ${activeId === r.id ? "bg-gold-50" : ""}`}
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-navy-50 text-sm font-bold text-navy">
                {r.name.split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase()}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className={`truncate ${r.unread ? "font-bold" : ""}`}>{r.name}</span>
                  <span className={`shrink-0 text-[11px] ${r.unread ? "font-bold text-emerald-700" : "text-navy/40"}`}>{timeLabel(r.at)}</span>
                </span>
                <span className="flex items-center justify-between gap-2">
                  <span className={`truncate text-xs ${r.unread ? "text-navy" : "text-navy/50"}`}>
                    {r.urgent && <span className="mr-1 font-bold text-rose-700">⚠</span>}
                    {r.preview ?? "Belum ada pesan"}
                  </span>
                  {r.unread > 0 && (
                    <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-emerald-600 px-1.5 text-[11px] font-bold text-white">{r.unread}</span>
                  )}
                </span>
                <span className="mt-0.5 block text-[10px] text-navy/40">
                  {stageInfo(r.stage).label} · {displayPhone(r.phone)}
                  {r.status === "selesai" && " · selesai"}
                </span>
              </span>
            </Link>
          </li>
        ))}
        {!list.length && <li className="p-6 text-center text-sm text-navy/50">Tidak ada percakapan.</li>}
      </ul>
    </aside>
  );
}

function SimulateButton() {
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState("0812-3456-0000");
  const [name, setName] = useState("Calon Jamaah");
  const [text, setText] = useState("Assalamualaikum, mau tanya paket umroh bulan Januari masih ada seat? Harganya berapa ya?");
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <>
      <button onClick={() => setOpen(true)} className="text-xs font-bold text-navy/60 underline-offset-2 hover:underline" title="Pura-pura ada chat masuk (untuk uji coba)">
        + Simulasi chat
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setOpen(false)}>
          <div className="card w-full max-w-md p-5" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-lg font-bold">Simulasi chat masuk</h2>
            <p className="mb-3 text-xs text-navy/60">Untuk uji coba sebelum WhatsApp tersambung. Diproses persis seperti chat asli dari Meta.</p>
            <div className="space-y-2">
              <input value={phone} onChange={(e) => setPhone(e.target.value)} className="input" placeholder="No. HP pengirim" aria-label="No. HP pengirim" />
              <input value={name} onChange={(e) => setName(e.target.value)} className="input" placeholder="Nama profil WA" aria-label="Nama profil WA" />
              <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} className="input" aria-label="Isi pesan" />
            </div>
            {msg && <p className="mt-2 text-sm text-rose-700">{msg}</p>}
            <div className="mt-4 flex justify-end gap-2">
              <button className="btn-ghost" onClick={() => setOpen(false)}>Batal</button>
              <button
                className="btn-primary"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    const r = await simulateInbound(phone, name, text);
                    if (r.error) return setMsg(r.error);
                    setOpen(false);
                    setMsg(null);
                    if (r.conversationId) router.push(`/inbox/${r.conversationId}`);
                    router.refresh();
                  })
                }
              >
                Kirim sebagai jamaah
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
