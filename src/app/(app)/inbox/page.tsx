export default function InboxHome() {
  return (
    <section className="hidden flex-1 flex-col items-center justify-center gap-2 bg-cream p-8 text-center md:flex">
      <svg className="h-14 w-14 text-navy/20" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24"><path d="M8 10h8M8 14h5M21 12a9 9 0 01-13.5 7.8L3 21l1.2-4.5A9 9 0 1121 12z" /></svg>
      <p className="font-bold">Pilih percakapan</p>
      <p className="max-w-xs text-sm text-navy/60">Chat WhatsApp dari jamaah muncul di sebelah kiri. Nomor baru otomatis masuk sebagai Lead.</p>
    </section>
  );
}
