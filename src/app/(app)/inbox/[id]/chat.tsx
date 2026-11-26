"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { aiAnalyze, aiDraft, applySuggestedStage, markRead, sendMessage, setConversationStatus } from "../actions";
import { waktu } from "@/lib/labels";

export type Msg = {
  id: string;
  direction: "in" | "out";
  kind: string;
  body: string | null;
  status: string;
  error: string | null;
  at: string;
  ai: boolean;
  sender: string | null;
};

const TICK: Record<string, string> = { terkirim: "✓", sampai: "✓✓", dibaca: "✓✓", gagal: "!", simulasi: "◌" };

export function MarkRead({ id, unread }: { id: string; unread: number }) {
  useEffect(() => {
    if (unread > 0) void markRead(id);
  }, [id, unread]);
  return null;
}

export function StatusToggle({ id, status }: { id: string; status: string }) {
  const [pending, start] = useTransition();
  const done = status === "selesai";
  return (
    <button
      className={done ? "btn-ghost px-3 py-1 text-xs" : "btn-success px-3 py-1 text-xs"}
      disabled={pending}
      onClick={() => start(() => setConversationStatus(id, done ? "terbuka" : "selesai"))}
      title={done ? "Buka lagi percakapan" : "Tandai percakapan selesai ditangani"}
    >
      {done ? "Buka lagi" : "Selesai"}
    </button>
  );
}

const dayLabel = (iso: string) =>
  new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Jakarta" }).format(new Date(iso));
const hm = (iso: string) => new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }).format(new Date(iso));

export function MessageList({ messages }: { messages: Msg[] }) {
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);
  let lastDay = "";
  return (
    <div className="flex-1 space-y-1.5 overflow-y-auto bg-[#efeae2] px-3 py-4 sm:px-6">
      {messages.map((m) => {
        const day = dayLabel(m.at);
        const showDay = day !== lastDay;
        lastDay = day;
        const out = m.direction === "out";
        return (
          <div key={m.id}>
            {showDay && (
              <p className="my-3 text-center">
                <span className="rounded-md bg-white/80 px-2 py-1 text-[11px] text-navy/60 shadow-sm">{day}</span>
              </p>
            )}
            <div className={`flex ${out ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[85%] rounded-lg px-3 py-1.5 text-sm shadow-sm sm:max-w-[70%] ${out ? "bg-[#d9fdd3]" : "bg-white"}`}>
                {out && m.sender && <p className="text-[11px] font-bold text-emerald-800">{m.sender}{m.ai && " · draf AI"}</p>}
                <p className="whitespace-pre-wrap break-words">{m.body ?? <i className="text-navy/50">[{m.kind}]</i>}</p>
                <p className="mt-0.5 flex items-center justify-end gap-1 text-[10px] text-navy/50">
                  {hm(m.at)}
                  {out && (
                    <span className={m.status === "dibaca" ? "text-sky-600" : m.status === "gagal" ? "font-bold text-rose-700" : ""} title={m.error ?? m.status}>
                      {TICK[m.status] ?? ""}
                    </span>
                  )}
                </p>
                {m.status === "gagal" && <p className="text-[11px] text-rose-700">Gagal: {m.error}</p>}
              </div>
            </div>
          </div>
        );
      })}
      {!messages.length && <p className="mt-10 text-center text-sm text-navy/50">Belum ada pesan.</p>}
      <div ref={end} />
    </div>
  );
}

export function Composer({ id, disabled, aiOn, simulation }: { id: string; disabled: boolean; aiOn: boolean; simulation: boolean }) {
  const [text, setText] = useState("");
  const [fromAi, setFromAi] = useState(false);
  const [hint, setHint] = useState("");
  const [showHint, setShowHint] = useState(false);
  const [msg, setMsg] = useState<{ t: string; err?: boolean } | null>(null);
  const [sending, startSend] = useTransition();
  const [drafting, startDraft] = useTransition();

  const send = () =>
    startSend(async () => {
      const r = await sendMessage(id, text, fromAi);
      if (r.error) setMsg({ t: r.error, err: true });
      else {
        setText("");
        setFromAi(false);
        setMsg(simulation ? { t: r.ok! } : null);
      }
    });

  const draft = () =>
    startDraft(async () => {
      setMsg(null);
      const r = await aiDraft(id, hint);
      if (r.error) setMsg({ t: r.error, err: true });
      else {
        setText(r.text!);
        setFromAi(true);
        setMsg({ t: "Draf AI siap. Cek dan ubah dulu sebelum kirim ya." });
      }
    });

  return (
    <div>
      {showHint && (
        <input
          value={hint}
          onChange={(e) => setHint(e.target.value)}
          className="input mb-2"
          placeholder="Arahan untuk AI (opsional), misal: tawarkan paket Ramadhan, ajak ke kantor Sabtu"
        />
      )}
      <div className="flex items-end gap-2">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && text.trim() && !disabled) send();
          }}
          rows={Math.min(8, Math.max(2, text.split("\n").length))}
          disabled={disabled}
          className="input flex-1 resize-none"
          placeholder={disabled ? "Tidak bisa kirim pesan bebas (lewat 24 jam)" : "Ketik balasan... (Ctrl+Enter untuk kirim)"}
          aria-label="Tulis pesan"
        />
        <div className="flex flex-col gap-1.5">
          {aiOn && (
            <button className="btn-ghost px-3 text-xs" onClick={draft} disabled={drafting || disabled} title="Minta AI menulis draf balasan">
              {drafting ? "Menulis..." : "✨ Draf AI"}
            </button>
          )}
          <button className="btn-success" onClick={send} disabled={sending || disabled || !text.trim()}>
            {sending ? "..." : "Kirim"}
          </button>
        </div>
      </div>
      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className={msg?.err ? "text-rose-700" : "text-navy/60"}>{msg?.t}</span>
        {aiOn && !disabled && (
          <button className="text-navy/50 hover:underline" onClick={() => setShowHint((v) => !v)}>
            {showHint ? "Tutup arahan AI" : "Kasih arahan ke AI"}
          </button>
        )}
      </div>
    </div>
  );
}

export function AiPanel(props: {
  id: string;
  aiOn: boolean;
  summary: string | null;
  intent: string | null;
  suggested: string | null;
  reason: string | null;
  needsHuman: boolean;
  updatedAt: string | null;
}) {
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const body = (
    <div className="space-y-4 p-4 text-sm">
      {!props.aiOn ? (
        <p className="text-navy/60">AI belum aktif. Admin perlu mengisi API key Claude.</p>
      ) : (
        <>
          {props.needsHuman && (
            <p className="rounded-lg bg-rose-50 p-2 text-xs font-bold text-rose-700">⚠ Perlu ditangani langsung (komplain / permintaan khusus).</p>
          )}
          <div>
            <p className="label">Ringkasan</p>
            <p className="text-navy/80">{props.summary ?? "Belum dianalisis."}</p>
          </div>
          {props.intent && (
            <div>
              <p className="label">Niat jamaah</p>
              <span className="badge bg-navy-50 text-navy ring-navy/10">{props.intent}</span>
            </div>
          )}
          {props.suggested && (
            <div className="rounded-lg bg-gold-50 p-3">
              <p className="label">Saran tahap</p>
              <p className="font-bold">{props.suggested}</p>
              {props.reason && <p className="mt-1 text-xs text-navy/60">{props.reason}</p>}
              <button
                className="btn-primary mt-2 w-full py-1.5 text-xs"
                disabled={pending}
                onClick={() => start(async () => {
                  const r = await applySuggestedStage(props.id);
                  setErr(r.error ?? null);
                })}
              >
                Pindahkan ke {props.suggested}
              </button>
            </div>
          )}
          <button
            className="btn-ghost w-full text-xs"
            disabled={pending}
            onClick={() => start(async () => {
              const r = await aiAnalyze(props.id);
              setErr(r.error ?? null);
            })}
          >
            {pending ? "Menganalisis..." : props.updatedAt ? "Analisis ulang" : "✨ Analisis percakapan"}
          </button>
          {props.updatedAt && <p className="text-center text-[11px] text-navy/40">Terakhir: {waktu(props.updatedAt)}</p>}
          {err && <p className="text-xs text-rose-700">{err}</p>}
        </>
      )}
    </div>
  );
  return (
    <>
      <aside className="hidden w-72 shrink-0 overflow-y-auto border-l border-navy/10 bg-white xl:block">
        <h2 className="border-b border-navy/10 px-4 py-3 font-bold">✨ Asisten AI</h2>
        {body}
      </aside>
      {/* Layar kecil: tombol mengambang */}
      <button
        onClick={() => setOpen(true)}
        className="fixed right-4 bottom-28 z-20 rounded-full bg-navy px-4 py-2 text-xs font-bold text-white shadow-lg xl:hidden"
      >
        ✨ AI{props.needsHuman ? " ⚠" : ""}
      </button>
      {open && (
        <div className="fixed inset-0 z-40 xl:hidden" onClick={() => setOpen(false)}>
          <div className="absolute inset-0 bg-black/40" />
          <div className="absolute inset-x-0 bottom-0 max-h-[80dvh] overflow-y-auto rounded-t-2xl bg-white" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-navy/10 px-4 py-3">
              <h2 className="font-bold">✨ Asisten AI</h2>
              <button onClick={() => setOpen(false)} aria-label="Tutup">✕</button>
            </div>
            {body}
          </div>
        </div>
      )}
    </>
  );
}
