// Isi database dengan DATA CONTOH (dummy) untuk uji coba.
// Jalankan: node --env-file=.env.local scripts/seed-dummy.mjs
// Membuat 2 akun demo (admin & CS), 4 paket, 6 keberangkatan, 30 jamaah palsu.
import { createClient } from "@supabase/supabase-js";
import { createCipheriv, randomBytes } from "node:crypto";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const encKey = Buffer.from(process.env.IDENTITY_ENCRYPTION_KEY ?? "", "base64");
if (!url || !serviceKey || encKey.length !== 32) {
  console.error("Env belum lengkap (NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, IDENTITY_ENCRYPTION_KEY).");
  process.exit(1);
}
const sb = createClient(url, serviceKey, { auth: { persistSession: false } });

const enc = (plain) => {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", encKey, iv);
  const ct = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv.toString("base64url"), c.getAuthTag().toString("base64url"), ct.toString("base64url")].join(".");
};

// random deterministik biar hasil seed konsisten
let s = 42;
const rnd = () => ((s = (s * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const pick = (a) => a[Math.floor(rnd() * a.length)];
const digits = (n) => Array.from({ length: n }, () => Math.floor(rnd() * 10)).join("");

const { count } = await sb.from("contacts").select("*", { count: "exact", head: true });
if (count && !process.argv.includes("--force")) {
  console.error(`Database sudah berisi ${count} kontak. Tambahkan --force kalau yakin mau menambah data contoh.`);
  process.exit(1);
}

// ---------- Akun demo ----------
async function ensureUser(email, password, full_name, role) {
  const { data: list } = await sb.auth.admin.listUsers({ perPage: 200 });
  const found = list.users.find((u) => u.email === email);
  if (found) return found.id;
  const { data, error } = await sb.auth.admin.createUser({
    email, password, email_confirm: true, user_metadata: { full_name }, app_metadata: { role },
  });
  if (error) throw error;
  return data.user.id;
}
const demoPass = process.env.DEMO_PASSWORD ?? "demo-bri-12345";
const adminId = await ensureUser("admin@demo.bri", demoPass, "Gilang (Admin)", "admin");
const cs1 = await ensureUser("cs1@demo.bri", demoPass, "Siti Aisyah", "cs");
const cs2 = await ensureUser("cs2@demo.bri", demoPass, "Fajar Ramadhan", "cs");
const staff = [adminId, cs1, cs2];

// ---------- Paket & keberangkatan ----------
const { data: packages, error: pe } = await sb.from("packages").insert([
  { name: "Umroh Reguler 9 Hari", price: 32_500_000, duration_days: 9, hotel_makkah: "Le Meridien Towers (bintang 4)", hotel_madinah: "Golden Tulip (bintang 4)", airline: "Saudia", kind: "umroh", description: "[CONTOH] Paket reguler." },
  { name: "Umroh Plus Turki 12 Hari", price: 42_900_000, duration_days: 12, hotel_makkah: "Swissotel Al Maqam (bintang 5)", hotel_madinah: "Pullman Zamzam (bintang 5)", airline: "Turkish Airlines", kind: "umroh", description: "[CONTOH] Plus city tour Istanbul." },
  { name: "Umroh Ramadhan 15 Hari", price: 46_000_000, duration_days: 15, hotel_makkah: "Hilton Suites (bintang 5)", hotel_madinah: "Anwar Al Madinah (bintang 5)", airline: "Garuda Indonesia", kind: "umroh", description: "[CONTOH] Itikaf 10 hari terakhir." },
  { name: "Haji Furoda 2027", price: 285_000_000, duration_days: 25, hotel_makkah: "Fairmont Clock Tower", hotel_madinah: "Oberoi", airline: "Saudia", kind: "haji", description: "[CONTOH] Haji tanpa antre." },
]).select("id, name");
if (pe) throw pe;

const today = new Date();
const addDays = (d) => new Date(today.getTime() + d * 86400000).toISOString().slice(0, 10);
const depRows = [
  [0, "Reguler Januari 2027 - Grup A", 48, 9, 45],
  [0, "Reguler Februari 2027", 76, 9, 45],
  [1, "Plus Turki Januari 2027", 55, 12, 35],
  [2, "Ramadhan 2027 (10 hari terakhir)", 100, 15, 40],
  [3, "Haji Furoda 2027", 180, 25, 20],
  [0, "Reguler Oktober 2026 (sudah pulang)", -50, 9, 45],
].map(([p, name, offset, dur, quota]) => ({
  package_id: packages[p].id, name, departure_date: addDays(offset), return_date: addDays(offset + dur), seat_quota: quota,
}));
const { data: departures, error: de } = await sb.from("departures").insert(depRows).select("id, package_id, departure_date");
if (de) throw de;

// ---------- Jamaah ----------
const firstM = ["Ahmad", "Muhammad", "Abdul", "Hasan", "Agus", "Budi", "H. Slamet", "Yusuf", "Khoirul", "Rizky"];
const firstF = ["Siti", "Dewi", "Rina", "Fatimah", "Sri", "Lilis", "Hj. Aminah", "Ummi", "Anisa", "Nur"];
const lastM = ["Hidayat", "Santoso", "Fauzi", "Prasetyo", "Maulana", "Kurniawan", "Hakim", "Syahputra", "Arifin"];
const lastF = ["Rahmawati", "Wahyuni", "Lestari", "Susanti", "Zubaidah", "Nurhayati", "Hidayah", "Maharani"];
const cities = ["Surabaya", "Sidoarjo", "Gresik", "Mojokerto", "Lamongan", "Pasuruan", "Malang", "Bangkalan", "Jombang", "Tuban"];
const sources = ["whatsapp", "whatsapp", "instagram", "tiktok", "website", "pameran", "referensi", "walk_in"];
const stagePlan = ["lead","lead","lead","lead","lead","dikasih_paket","dikasih_paket","dikasih_paket","dikasih_paket","follow_up","follow_up","follow_up","follow_up","dp","dp","dp","cicilan","cicilan","cicilan","pelunasan","pelunasan","pelunasan","dokumen_lengkap","dokumen_lengkap","dokumen_lengkap","berangkat","berangkat","alumni","alumni","alumni"];
const committed = ["dp", "cicilan", "pelunasan", "dokumen_lengkap", "berangkat", "alumni"];
const tagsPool = [[], [], ["keluarga"], ["lansia"], ["pasutri"], ["VIP"], ["rombongan pengajian"], ["butuh kursi roda"]];

const usedPhones = new Set();
const contacts = stagePlan.map((stage) => {
  const female = rnd() < 0.5;
  let phone;
  do phone = "628" + pick(["12", "13", "21", "22", "51", "52", "57", "77", "95"]) + digits(8);
  while (usedPhones.has(phone));
  usedPhones.add(phone);
  const hasPkg = stage !== "lead" || rnd() < 0.3;
  const pkg = hasPkg ? pick(packages) : null;
  let dep = null;
  if (pkg && stage !== "lead" && stage !== "dikasih_paket") {
    const opts = departures.filter((d) => d.package_id === pkg.id && (stage === "alumni" ? d.departure_date < addDays(0) : d.departure_date >= addDays(0)));
    dep = opts.length ? pick(opts) : null;
  }
  if (stage === "alumni") {
    dep = departures[5];
  }
  const year = 1955 + Math.floor(rnd() * 45);
  return {
    full_name: female ? `${pick(firstF)} ${pick(lastF)}` : `${pick(firstM)} ${pick(lastM)}`,
    phone,
    city: pick(cities),
    gender: female ? "P" : "L",
    birth_date: `${year}-${String(1 + Math.floor(rnd() * 12)).padStart(2, "0")}-${String(1 + Math.floor(rnd() * 28)).padStart(2, "0")}`,
    source: pick(sources),
    stage,
    package_id: stage === "alumni" ? departures[5].package_id : pkg?.id ?? null,
    departure_id: dep?.id ?? null,
    assigned_to: pick(staff),
    tags: pick(tagsPool),
    passport_expiry: committed.includes(stage) ? addDays(200 + Math.floor(rnd() * 1500)) : null,
    created_by: adminId,
  };
});
// satu contoh paspor yang hampir habis, biar peringatan kelihatan
const dpOne = contacts.find((c) => c.stage === "dp" && c.departure_id);
if (dpOne) dpOne.passport_expiry = addDays(120);

const { data: inserted, error: ce } = await sb.from("contacts").insert(contacts).select("id, stage, package_id");
if (ce) throw ce;

const priceOf = Object.fromEntries((await sb.from("packages").select("id, price")).data.map((p) => [p.id, p.price]));
const docTypes = ["paspor", "ktp", "kk", "vaksin_meningitis", "pas_foto", "buku_nikah", "akta_lahir"];
const docs = [], pays = [], idents = [], notes = [];
const noteSamples = [
  "Tanya-tanya paket Januari, minta dikirim brosur.",
  "Sudah dikirim PDF paket, katanya mau diskusi dulu sama suami.",
  "Minta jadwal manasik. Info: tiap Ahad pagi di kantor.",
  "Mau berangkat bareng ibunya (lansia), perlu kursi roda di Madinah.",
  "Transfer DP via BSI, bukti sudah dikirim ke WA.",
  "Paspor masih proses di imigrasi Surabaya.",
];

for (const c of inserted) {
  const level = committed.indexOf(c.stage); // -1 kalau belum komit
  for (const t of docTypes) {
    let status = "belum";
    if (level >= 3) status = "terverifikasi";
    else if (level >= 0) status = rnd() < 0.5 ? "diterima" : rnd() < 0.5 ? "terverifikasi" : "belum";
    docs.push({ contact_id: c.id, doc_type: t, status });
  }
  const price = priceOf[c.package_id] ?? 0;
  if (level >= 0 && price) {
    pays.push({ contact_id: c.id, kind: "dp", amount: 5_000_000, paid_at: addDays(-90 + Math.floor(rnd() * 30)), note: "Transfer BSI", created_by: adminId });
    if (level >= 1) pays.push({ contact_id: c.id, kind: "cicilan", amount: 10_000_000, paid_at: addDays(-45), note: "Transfer BCA", created_by: adminId });
    if (level >= 2) pays.push({ contact_id: c.id, kind: "pelunasan", amount: price - 15_000_000, paid_at: addDays(-10), note: "Lunas", created_by: adminId });
    const nik = "3578" + digits(12);
    const passport = pick(["C", "E", "X"]) + digits(7);
    idents.push({
      contact_id: c.id,
      nik_enc: enc(nik),
      passport_number_enc: enc(passport),
      kk_number_enc: enc("3578" + digits(12)),
      mother_name_enc: enc(pick(["Siti Maryam", "Khodijah", "Sumiati", "Rukmini", "Aisyah"])),
      birth_place: pick(cities),
      updated_by: adminId,
    });
    await sb.from("contacts").update({ nik_last4: nik.slice(-4), passport_last4: passport.slice(-4) }).eq("id", c.id);
  }
  const n = Math.floor(rnd() * 3);
  for (let i = 0; i < n; i++) notes.push({ contact_id: c.id, body: pick(noteSamples), author_id: pick(staff) });
}

// Tugas contoh + variasi "sudah berapa lama di tahap ini"
const taskSamples = {
  lead: "Kirim brosur & daftar harga",
  dikasih_paket: "Tanya kabar, sudah diskusi dengan keluarga?",
  follow_up: "Ajak datang ke kantor / ikut manasik",
  dp: "Tagih cicilan pertama",
  cicilan: "Ingatkan pelunasan H-45",
  pelunasan: "Minta foto paspor & KTP",
};
const tasks = [];
for (const c of inserted) {
  const daysAgo = Math.floor(rnd() * 14);
  await sb.from("contacts").update({ stage_changed_at: new Date(Date.now() - daysAgo * 86400000).toISOString() }).eq("id", c.id);
  if (taskSamples[c.stage] && rnd() < 0.6) {
    tasks.push({ contact_id: c.id, title: taskSamples[c.stage], due_date: addDays(Math.floor(rnd() * 7) - 3), assigned_to: pick(staff), created_by: adminId });
  }
}
tasks.push({ contact_id: null, title: "Siapkan materi pameran umroh di mall", due_date: addDays(2), assigned_to: adminId, created_by: adminId });

for (const [table, rows] of [["documents", docs], ["payments", pays], ["jamaah_identity", idents], ["contact_notes", notes], ["tasks", tasks]]) {
  const { error } = await sb.from(table).insert(rows);
  if (error) throw new Error(`${table}: ${error.message}`);
}

// ---------- Knowledge base AI (CONTOH, wajib dicek admin) ----------
await sb.from("ai_knowledge").insert([
  { category: "info", title: "Alamat & jam kantor", content: "Kantor PT. Barokah Ridho Ilahi: Jl. Pakis Tirtosari 9, Surabaya. Buka Senin-Sabtu 08.00-16.00 WIB. [CONTOH: mohon dicek jam bukanya]" },
  { category: "info", title: "Kontak resmi", content: "WhatsApp CS: 0851-7974-0235. Umroh Consultant: 0812-3111-5247. Instagram & TikTok: @barokahridhoilahi. Website: barokahridhoilahi.com" },
  { category: "info", title: "Legalitas", content: "PT. Barokah Ridho Ilahi adalah PPIU resmi Kementerian Agama dengan izin nomor 16082300668340001 tahun 2024." },
  { category: "faq", title: "Syarat dokumen umroh", content: "Paspor (masa berlaku minimal 6 bulan dari tanggal berangkat, nama minimal 2 kata), KTP, Kartu Keluarga, pas foto 4x6 latar putih (wajah 80%), buku nikah untuk pasutri, akta lahir untuk anak, dan kartu vaksin meningitis. [CONTOH: mohon dicek]" },
  { category: "faq", title: "Cara pembayaran & DP", content: "Pendaftaran dengan DP mulai Rp 5.000.000 per jamaah untuk mengamankan seat. Sisa bisa dicicil dan wajib lunas paling lambat 30 hari sebelum berangkat. Nomor rekening hanya diberikan oleh CS/admin secara langsung. [CONTOH: mohon disesuaikan]" },
  { category: "faq", title: "Manasik", content: "Manasik umroh diadakan 2 kali sebelum keberangkatan di kantor, gratis untuk jamaah terdaftar. Jadwal diinfokan lewat grup WhatsApp jamaah. [CONTOH]" },
  { category: "aturan", title: "Sapaan", content: "Selalu sapa dengan Bapak/Ibu. Kalau jamaah membuka dengan salam, jawab salamnya dulu." },
  { category: "aturan", title: "Arahkan ke konsultasi", content: "Untuk jamaah yang serius (tanya jadwal + jumlah orang), tawarkan konsultasi gratis di kantor atau via telepon dengan Umroh Consultant." },
].map((k) => ({ ...k, updated_by: adminId })));

// ---------- Percakapan WhatsApp contoh ----------
const ago = (min) => new Date(Date.now() - min * 60000).toISOString();
const chatScripts = [
  { stage: "lead", lines: [[180, "in", "Assalamualaikum, mau tanya paket umroh Januari masih ada?"], [175, "out", "Wa'alaikumussalam Bapak/Ibu, masih ada 🙏 Untuk berapa orang rencananya?"], [30, "in", "Untuk 2 orang, saya dan istri. Harganya berapa ya? Hotelnya dekat masjid?"]] },
  { stage: "follow_up", lines: [[60 * 20, "in", "Kak, kalau paket Ramadhan bisa dicicil?"], [60 * 19, "out", "Bisa Ibu, DP dulu untuk amankan seat, sisanya dicicil sampai H-30 🙏"], [12, "in", "Oke saya mau daftar untuk ibu saya, umur 67 tahun. Perlu kursi roda gak ya di sana?"]] },
  { stage: "dp", lines: [[45, "in", "Sudah saya transfer DP 5 juta ya kak, ini buktinya"], [44, "in", "[foto bukti transfer]"]] },
  { stage: "cicilan", lines: [[5, "in", "Kenapa jadwal manasik diundur terus? Saya sudah izin kerja, kecewa sekali. Kalau begini saya minta uang kembali saja"]] },
  { stage: "dikasih_paket", lines: [[60 * 40, "in", "Brosurnya sudah saya terima, nanti saya kabari"], [60 * 39, "out", "Baik Bapak, ditunggu kabarnya 🙏"]] },
];
const byStage = (st) => inserted.find((c) => c.stage === st);
for (const sc of chatScripts) {
  const c = byStage(sc.stage);
  if (!c) continue;
  const { data: conv } = await sb.from("conversations").insert({ contact_id: c.id }).select("id").single();
  for (const [min, dir, body] of sc.lines) {
    await sb.from("messages").insert({
      conversation_id: conv.id, direction: dir, body, kind: body.startsWith("[foto") ? "image" : "text",
      status: dir === "in" ? "diterima" : "dibaca", sent_by: dir === "out" ? pick(staff) : null,
      wa_message_id: `seed.${conv.id}.${min}`, created_at: ago(min),
    });
  }
  // yang terakhir dibalas CS dianggap sudah dibaca
  if (sc.lines.at(-1)[1] === "out") await sb.from("conversations").update({ unread_count: 0 }).eq("id", conv.id);
}

console.log(`Selesai: ${inserted.length} jamaah, ${packages.length} paket, ${departures.length} keberangkatan, ${pays.length} pembayaran.`);
console.log(`Login demo: admin@demo.bri / cs1@demo.bri, sandi: ${demoPass}`);
