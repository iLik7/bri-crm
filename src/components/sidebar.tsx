"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

type Item = { href: string; label: string; icon: string; soon?: boolean; adminOnly?: boolean };

const ITEMS: Item[] = [
  { href: "/", label: "Beranda", icon: "M3 12l9-9 9 9M5 10v10h14V10" },
  { href: "/kontak", label: "Kontak & Jamaah", icon: "M17 20h5v-2a4 4 0 00-5-3.9M9 20H2v-2a4 4 0 014-4h3a4 4 0 014 4v2zM12 7a4 4 0 11-8 0 4 4 0 018 0zm8 1a3 3 0 11-6 0 3 3 0 016 0z" },
  { href: "/inbox", label: "Inbox WhatsApp", icon: "M8 10h8M8 14h5M21 12a9 9 0 01-13.5 7.8L3 21l1.2-4.5A9 9 0 1121 12z" },
  { href: "/pipeline", label: "Pipeline", icon: "M4 5h4v14H4zM10 5h4v9h-4zM16 5h4v6h-4z" },
  { href: "/tugas", label: "Tugas", icon: "M9 11l3 3 8-8M20 12v7a2 2 0 01-2 2H6a2 2 0 01-2-2V5a2 2 0 012-2h9" },
  { href: "/keberangkatan", label: "Keberangkatan", icon: "M2 16l20-6-20-6 4 6-4 6zm4-6h8" },
  { href: "/paket", label: "Paket", icon: "M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" },
  { href: "/ai", label: "Asisten AI", icon: "M12 3l1.9 5.6L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.4L12 3zM19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15z" },
  { href: "/tim", label: "Tim", icon: "M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4", adminOnly: true },
];

export default function Sidebar({ name, role }: { name: string; role: "admin" | "cs" }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const items = ITEMS.filter((i) => !i.adminOnly || role === "admin");

  const nav = (
    <nav className="flex flex-1 flex-col gap-1 p-3">
      {items.map((i) => {
        const active = i.href === "/" ? path === "/" : i.href !== "#" && path.startsWith(i.href);
        const cls = `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-bold transition ${
          active ? "bg-white/10 text-white" : "text-white/70 hover:bg-white/5 hover:text-white"
        } ${i.soon ? "pointer-events-none opacity-50" : ""}`;
        return (
          <Link key={i.label} href={i.href} className={cls} onClick={() => setOpen(false)} aria-disabled={i.soon}>
            <svg className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24" strokeLinecap="round" strokeLinejoin="round">
              <path d={i.icon} />
            </svg>
            <span className="flex-1">{i.label}</span>
            {i.soon && <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-normal">segera</span>}
            {active && <span className="h-1.5 w-1.5 rounded-full bg-gold" />}
          </Link>
        );
      })}
    </nav>
  );

  const footer = (
    <div className="border-t border-white/10 p-4">
      <p className="truncate text-sm font-bold text-white">{name}</p>
      <p className="mb-3 text-xs text-gold">{role === "admin" ? "Admin" : "Customer Service"}</p>
      <form action="/logout" method="post">
        <button className="text-xs text-white/60 underline-offset-2 hover:text-white hover:underline">Keluar</button>
      </form>
    </div>
  );

  const brand = (
    <div className="bg-white px-5 py-4">
      <Image src="/logo.png" alt="Barokah Ridho Ilahi" width={170} height={65} priority />
    </div>
  );

  return (
    <>
      {/* HP: bar atas */}
      <header className="sticky top-0 z-30 print:hidden flex items-center justify-between border-b border-navy/10 bg-white px-4 py-2 lg:hidden">
        <Image src="/logo.png" alt="Barokah Ridho Ilahi" width={110} height={42} priority />
        <button onClick={() => setOpen(true)} className="btn-ghost px-3" aria-label="Buka menu">
          <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
        </button>
      </header>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-72 flex-col bg-navy">
            {brand}
            {nav}
            {footer}
          </aside>
        </div>
      )}
      {/* Desktop */}
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col bg-navy lg:flex print:hidden">
        {brand}
        {nav}
        {footer}
      </aside>
    </>
  );
}
