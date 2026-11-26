"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { STAGES, tanggal } from "@/lib/labels";
import { setStage } from "../kontak/actions";

export type Card = {
  id: string;
  name: string;
  city: string | null;
  stage: string;
  since: string;
  tags: string[];
  pkg: string | null;
  depDate: string | null;
  cs: string | null;
};

// Batas hari sebelum kartu ditandai "kelamaan" (perlu di-follow-up)
const STALE_DAYS: Record<string, number> = {
  lead: 2,
  dikasih_paket: 3,
  follow_up: 7,
  dp: 30,
  cicilan: 45,
};

const daysSince = (iso: string) => Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);

function CardView({ c, dragging }: { c: Card; dragging?: boolean }) {
  const d = daysSince(c.since);
  const stale = STALE_DAYS[c.stage] !== undefined && d > STALE_DAYS[c.stage];
  return (
    <div
      className={`rounded-lg border bg-white p-3 text-left shadow-sm ${
        dragging ? "rotate-2 shadow-lg ring-2 ring-gold" : ""
      } ${stale ? "border-rose-300" : "border-navy/10"}`}
    >
      <p className="font-bold leading-tight">{c.name}</p>
      <p className="mt-0.5 truncate text-xs text-navy/60">{c.pkg ?? "Belum pilih paket"}</p>
      {c.depDate && <p className="text-xs text-navy/60">Berangkat {tanggal(c.depDate)}</p>}
      <div className="mt-2 flex items-center justify-between gap-2 text-[11px]">
        <span className={stale ? "font-bold text-rose-700" : "text-navy/50"}>
          {d === 0 ? "hari ini" : `${d} hari`} di sini
        </span>
        {c.cs && <span className="truncate text-navy/50">{c.cs.split(" ")[0]}</span>}
      </div>
    </div>
  );
}

function DraggableCard({ c }: { c: Card }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: c.id });
  return (
    <div ref={setNodeRef} {...listeners} {...attributes} className={`touch-manipulation ${isDragging ? "opacity-30" : ""}`}>
      <Link href={`/kontak/${c.id}`} draggable={false} className="block hover:opacity-90">
        <CardView c={c} />
      </Link>
    </div>
  );
}

function Column({ stage, label, cards }: { stage: string; label: string; cards: Card[] }) {
  const { setNodeRef, isOver } = useDroppable({ id: stage });
  return (
    <section
      ref={setNodeRef}
      className={`flex w-64 shrink-0 flex-col rounded-xl p-2 transition ${isOver ? "bg-gold-50 ring-2 ring-gold/50" : "bg-navy-50"}`}
    >
      <header className="flex items-center justify-between px-1 pb-2 pt-1">
        <h2 className="text-sm font-bold">{label}</h2>
        <span className="rounded-full bg-white px-2 text-xs font-bold text-navy/70">{cards.length}</span>
      </header>
      <div className="flex min-h-24 flex-1 flex-col gap-2">
        {cards.map((c) => (
          <DraggableCard key={c.id} c={c} />
        ))}
        {!cards.length && <p className="px-1 py-6 text-center text-xs text-navy/40">Kosong</p>}
      </div>
    </section>
  );
}

export default function Board({ initial }: { initial: Card[] }) {
  const [cards, setCards] = useState(initial);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [, start] = useTransition();
  useEffect(() => {
    setCards(initial);
  }, [initial]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
  );

  const onStart = (e: DragStartEvent) => setActiveId(String(e.active.id));
  const onEnd = (e: DragEndEvent) => {
    setActiveId(null);
    const id = String(e.active.id);
    const to = e.over ? String(e.over.id) : null;
    const card = cards.find((c) => c.id === id);
    if (!card || !to || card.stage === to) return;
    const prev = cards;
    const label = STAGES.find((s) => s.key === to)?.label;
    setCards(cards.map((c) => (c.id === id ? { ...c, stage: to, since: new Date().toISOString() } : c)));
    start(async () => {
      const r = await setStage(id, to);
      if (r.error) {
        setCards(prev);
        setMsg(`Gagal memindah ${card.name}: ${r.error}`);
      } else setMsg(`${card.name} dipindah ke ${label}.`);
    });
  };

  const active = cards.find((c) => c.id === activeId);

  return (
    <>
      {msg && (
        <div className="mb-3 flex items-center justify-between rounded-lg bg-white px-3 py-2 text-sm shadow-sm ring-1 ring-navy/10" role="status">
          <span>{msg}</span>
          <button onClick={() => setMsg(null)} className="text-navy/50 hover:text-navy" aria-label="Tutup">✕</button>
        </div>
      )}
      <p className="mb-2 text-xs text-navy/50 lg:hidden">Di HP: tahan kartu sebentar, lalu geser.</p>
      <DndContext sensors={sensors} onDragStart={onStart} onDragEnd={onEnd} onDragCancel={() => setActiveId(null)}>
        <div className="-mx-4 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6">
          <div className="flex items-start gap-3">
            {STAGES.map((s) => (
              <Column key={s.key} stage={s.key} label={s.label} cards={cards.filter((c) => c.stage === s.key)} />
            ))}
          </div>
        </div>
        <DragOverlay>{active ? <div className="w-60"><CardView c={active} dragging /></div> : null}</DragOverlay>
      </DndContext>
    </>
  );
}
