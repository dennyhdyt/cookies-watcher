// ============================================================
// periksa-keamanan.js
// Cara pakai (butuh Node.js):   node periksa-keamanan.js
//
// Memeriksa aturan keamanan yang harus tetap berlaku di setiap perubahan:
//   - izin ekstensi tidak melebar
//   - tidak ada pemanggilan jaringan, eval, atau kode dari luar
//   - tidak ada yang membaca NILAI cookie
//   - tidak ada pintu masuk pesan dari situs web atau ekstensi lain
//
// Ini alat bantu untuk menangkap kesalahan dan perubahan berbahaya, BUKAN jaminan
// bahwa kode aman. Tetap baca setiap perubahan sebelum commit.
// ============================================================

const fs = require("fs");
const path = require("path");

const FOLDER = __dirname;
const gagal = [];
const peringatan = [];
const lolos = [];

// ---------- 1. manifest.json ----------

const IZIN_BOLEH = ["cookies", "storage", "notifications"];
const IZIN_OPSIONAL_BOLEH = ["management", "browsingData", "scripting"];
const KUNCI_TERLARANG = [
  "content_scripts",          // menjalankan kode di dalam halaman situs lain
  "web_accessible_resources", // membuka file ekstensi ke halaman web
  "externally_connectable",   // membuka pintu pesan dari situs web / ekstensi lain
  "devtools_page",
  "chrome_url_overrides",
  "update_url",               // sumber pembaruan di luar toko resmi
  "declarative_net_request",
  "sandbox",
];

let manifest = null;
try {
  manifest = JSON.parse(fs.readFileSync(path.join(FOLDER, "manifest.json"), "utf8"));
} catch (e) {
  gagal.push("manifest.json tidak bisa dibaca: " + e.message);
}

if (manifest) {
  const izin = manifest.permissions || [];
  const asing = izin.filter((i) => !IZIN_BOLEH.includes(i));
  if (asing.length) gagal.push("Izin baru di 'permissions': " + asing.join(", ") + ". Tinjau dulu; kalau memang perlu, ubah daftar IZIN_BOLEH di berkas ini.");
  else lolos.push("Izin wajib: " + (izin.join(", ") || "(tidak ada)"));

  const opsional = manifest.optional_permissions || [];
  const opsionalAsing = opsional.filter((i) => !IZIN_OPSIONAL_BOLEH.includes(i));
  if (opsionalAsing.length) gagal.push("Izin opsional baru: " + opsionalAsing.join(", "));
  else lolos.push("Izin opsional: " + (opsional.join(", ") || "(tidak ada)"));

  const host = manifest.host_permissions || [];
  if (host.length !== 1 || host[0] !== "<all_urls>") {
    gagal.push("host_permissions berubah: " + JSON.stringify(host) + ". Satu-satunya yang diharapkan adalah [\"<all_urls>\"].");
  } else {
    lolos.push("Akses situs: <all_urls> (diperlukan untuk membaca cookies semua situs)");
  }

  for (const kunci of KUNCI_TERLARANG) {
    if (kunci in manifest) gagal.push("manifest.json memuat '" + kunci + "', yang tidak boleh ada tanpa tinjauan khusus.");
  }

  const csp = (manifest.content_security_policy || {}).extension_pages || "";
  if (/unsafe-eval|unsafe-inline|https?:|\*/.test(csp)) {
    gagal.push("content_security_policy melonggarkan aturan (unsafe-eval/unsafe-inline/alamat luar): " + csp);
  } else {
    const wajibCsp = [
      ["default-src 'none'", /(?:^|;)\s*default-src\s+'none'(\s*;|\s*$)/],
      ["script-src 'self'", /(?:^|;)\s*script-src\s+'self'(\s*;|\s*$)/],
      ["connect-src 'none'", /(?:^|;)\s*connect-src\s+'none'(\s*;|\s*$)/],
    ];
    const kurangCsp = wajibCsp.filter(([, pola]) => !pola.test(csp)).map(([nama]) => nama);
    if (kurangCsp.length) {
      gagal.push("content_security_policy.extension_pages harus memuat: " + kurangCsp.join(", ") + ".");
    } else {
      lolos.push("Kebijakan keamanan konten (CSP): " + csp);
    }
  }

  const sw = manifest.background && manifest.background.service_worker;
  if (!sw || !fs.existsSync(path.join(FOLDER, sw))) gagal.push("service_worker tidak ditemukan: " + sw);
}

// ---------- 2. Isi berkas ----------

function kumpulkanBerkas(folder, hasil) {
  for (const nama of fs.readdirSync(folder)) {
    if (nama === ".git" || nama === "node_modules") continue;
    const penuh = path.join(folder, nama);
    if (fs.statSync(penuh).isDirectory()) kumpulkanBerkas(penuh, hasil);
    else hasil.push(penuh);
  }
  return hasil;
}

const EKSTENSI_AMAN = [".js", ".html", ".css", ".json", ".png", ".md"];
const EKSTENSI_BERBAHAYA = [".exe", ".dll", ".wasm", ".node", ".so", ".dylib", ".bat", ".cmd", ".ps1", ".vbs", ".scr", ".msi", ".jar"];

// Pola yang tidak boleh muncul di kode ekstensi: [pola, alasan].
const POLA_JS = [
  [/\bfetch\s*\(/, "fetch(): pemanggilan jaringan"],
  [/\bXMLHttpRequest\b/, "XMLHttpRequest: pemanggilan jaringan"],
  [/\bWebSocket\b/, "WebSocket: pemanggilan jaringan"],
  [/\bEventSource\b/, "EventSource: pemanggilan jaringan"],
  [/\bsendBeacon\b/, "sendBeacon: mengirim data keluar"],
  [/\beval\s*\(/, "eval(): menjalankan teks sebagai kode"],
  [/\bnew\s+Function\b/, "new Function: menjalankan teks sebagai kode"],
  [/\binnerHTML\b|\bouterHTML\b|\binsertAdjacentHTML\b|\bdocument\.write\b/, "menulis HTML mentah (pakai textContent)"],
  [/\bchrome\.(debugger|webRequest|declarativeNetRequest|proxy|downloads|history|bookmarks|identity|nativeMessaging|privacy|sessions|topSites|pageCapture|tabCapture|desktopCapture)\b/, "API Chrome yang tidak dipakai proyek ini"],
  [/\bcookies\.set\s*\(/, "chrome.cookies.set: menulis cookie"],
  // browsingData hanya boleh dipakai persis seperti ini: hapus localStorage untuk alamat yang kamu simpan.
  [/\bbrowsingData\.(?!remove\b)\w+/, "browsingData: hanya chrome.browsingData.remove yang boleh dipakai"],
  [/\bbrowsingData\.remove\s*\((?!\s*\{\s*origins\s*:)/, "browsingData.remove tanpa batas alamat (origins): bisa menghapus data semua situs"],
  [/\b(history|downloads|passwords|formData|cache|cacheStorage|indexedDB|fileSystems|serviceWorkers|webSQL|appcache|pluginData)\s*:\s*true\b/, "jenis data browsingData yang tidak boleh dihapus (hanya localStorage)"],
  // chrome.scripting hanya boleh dipakai untuk executeScript dengan fungsi bawaan (bukan berkas/kode luar),
  // di dunia terisolasi, dan fungsi itu hanya boleh membaca NAMA kunci localStorage atau menghapus kunci.
  [/\bchrome\.scripting\.(?!executeScript\b)\w+/, "chrome.scripting: hanya executeScript yang boleh dipakai"],
  [/\bfiles\s*:\s*\[/, "executeScript dengan berkas (files): hanya fungsi bawaan (func) yang boleh"],
  [/\bworld\s*:\s*["'`]MAIN["'`]/, "world MAIN: skrip tidak boleh berjalan di dunia halaman situs"],
  [/(?<!Object\.keys\()\blocalStorage\b(?!\s*\.\s*removeItem\b|\s*:\s*true\b)/, "localStorage: hanya Object.keys(localStorage) dan localStorage.removeItem yang boleh dipakai (nilainya tidak boleh dibaca)", ["bahasa.js", "popup.js"]],
  [/\bsessionStorage\b/, "sessionStorage tidak boleh dipakai", ["bahasa.js", "popup.js"]],
  [/\bchrome\.runtime\.(onMessage|onMessageExternal|onConnect|onConnectExternal|sendMessage|connect|sendNativeMessage)\b/, "pintu masuk atau pengiriman pesan antar-bagian"],
  [/["'`]http:\/\/[a-z0-9]/i, "alamat http:// tanpa enkripsi"],
];

// Membaca NILAI cookie. Diperiksa pada seluruh isi berkas (bukan per baris) supaya destructuring yang
// dipecah ke beberapa baris juga tertangkap. Nama variabelnya tidak dipercaya: yang dilarang adalah
// SETIAP akses properti `value` (c.value, item.value, cookie?.value, cookie["value"], { value } = cookie).
const ALASAN_NILAI_COOKIE = "membaca NILAI cookie (proyek ini hanya boleh membaca nama dan pengaturannya)";
const POLA_NILAI_COOKIE = [
  /\.\s*value\b/,
  /\[\s*["'`]value["'`]\s*\]/,
  /\{[^{}]*\bvalue\b[^{}]*\}(?:\s*\})*\s*(?:=(?!=)|\bof\b|\)\s*(?:=>|\{))/,
];
// Satu-satunya .value yang sah: kolom isian bernama `input` di popup.js (bukan cookie). Dibuang dulu
// dari teks sebelum diperiksa; berkas dan nama lain tidak mendapat pengecualian.
const IZIN_VALUE = { "popup.js": /\binput\.value\b/g };

// ---------- Pembuang komentar ----------
//
// Isi komentar diganti spasi, tetapi kode di baris yang sama tetap diperiksa. String dan regex ditulis
// apa adanya (pola seperti world: "MAIN" atau "*://*/*" justru ada di dalam string).
// Ini bukan parser JavaScript penuh: tanda `/` setelah `)`, `}`, `++`, `--` bisa berarti bagi atau regex,
// jadi berkas dibaca dua kali (keduanya ditebak) dan pelanggaran dari salah satu bacaan dihitung.
// Komentar `//` di tengah baris tidak dibuang (teksnya tetap diperiksa, seperti sebelumnya); komentar
// `//` yang berdiri sendiri satu baris dibuang.

const KATA_SEBELUM_REGEX = ["return", "typeof", "case", "in", "of", "delete", "void", "throw", "new", "else", "do", "instanceof", "yield", "await"];

// Apakah `/` di sini membuka regex? `ambiguRegex` menentukan tebakan untuk `)`, `}`, `++`, `--`.
function awalRegex(keluar, ambiguRegex) {
  const t = keluar.replace(/\s+$/, "");
  if (t === "") return true;
  if (/(\+\+|--)$/.test(t) || /[)}]$/.test(t)) return ambiguRegex;
  if (/[(,=:\[!&|?{;+\-*%<>~^]$/.test(t)) return true;
  const kata = t.match(/[A-Za-z_$][\w$]*$/);
  return !!kata && KATA_SEBELUM_REGEX.includes(kata[0]);
}

// `keadaan` = { blok, templat } dibawa dari baris ke baris.
function bersihkanBarisJs(baris, keadaan, ambiguRegex) {
  const n = baris.length;
  let keluar = "";
  let i = 0;
  while (i < n) {
    if (keadaan.blok) {
      const akhir = baris.indexOf("*/", i);
      if (akhir < 0) return keluar;
      keadaan.blok = false;
      keluar += " ";
      i = akhir + 2;
      continue;
    }
    if (keadaan.templat) {
      while (i < n) {
        const e = baris[i++];
        keluar += e;
        if (e === "\\" && i < n) keluar += baris[i++];
        else if (e === "`") {
          keadaan.templat = false;
          break;
        }
      }
      continue;
    }
    const c = baris[i];
    const d = baris[i + 1];
    if (c === "/" && d === "/") {
      if (keluar.trim() === "") return keluar; // baris komentar utuh
      return keluar + baris.slice(i); // komentar di ujung baris: teksnya tetap diperiksa, dan tidak dibaca lagi
    }
    if (c === "/" && d === "*") {
      keadaan.blok = true;
      i += 2;
      continue;
    }
    if (c === '"' || c === "'") {
      keluar += c;
      i++;
      while (i < n) {
        const e = baris[i++];
        keluar += e;
        if (e === "\\" && i < n) keluar += baris[i++];
        else if (e === c) break;
      }
      continue;
    }
    if (c === "`") {
      keadaan.templat = true;
      keluar += c;
      i++;
      continue;
    }
    if (c === "/" && awalRegex(keluar, ambiguRegex)) {
      keluar += c;
      i++;
      let kelas = false;
      while (i < n) {
        const e = baris[i++];
        keluar += e;
        if (e === "\\" && i < n) keluar += baris[i++];
        else if (e === "[") kelas = true;
        else if (e === "]") kelas = false;
        else if (e === "/" && !kelas) break;
      }
      continue;
    }
    keluar += c;
    i++;
  }
  return keluar;
}

// Komentar HTML. Penutupnya bisa `-->` atau `--!>`, dan `<!-->` langsung tertutup (aturan HTML).
function bersihkanBarisHtml(baris, keadaan) {
  let keluar = "";
  let i = 0;
  while (i < baris.length) {
    if (keadaan.blok) {
      const m = /--!?>/.exec(baris.slice(i));
      if (!m) return keluar;
      keadaan.blok = false;
      keluar += " ";
      i += m.index + m[0].length;
      continue;
    }
    const awal = baris.indexOf("<!--", i);
    if (awal < 0) {
      keluar += baris.slice(i);
      break;
    }
    keluar += baris.slice(i, awal);
    keadaan.blok = true;
    i = awal + 2;
  }
  return keluar;
}

// Mengembalikan daftar bacaan berkas: { baris: [teks tanpa komentar], terbuka: komentar tak tertutup }.
function bersihkanBerkas(barisAsli, ext) {
  const bacaan = ext === ".js" ? [false, true] : [null];
  return bacaan.map((ambiguRegex) => {
    const keadaan = { blok: false, templat: false };
    const baris = barisAsli.map((b) => (ext === ".js" ? bersihkanBarisJs(b, keadaan, ambiguRegex) : bersihkanBarisHtml(b, keadaan)));
    return { baris: baris, terbuka: keadaan.blok };
  });
}

const berkas = kumpulkanBerkas(FOLDER, []);
let jumlahTautanHttps = 0;

for (const penuh of berkas) {
  const rel = path.relative(FOLDER, penuh);
  const ext = path.extname(penuh).toLowerCase();

  if (EKSTENSI_BERBAHAYA.includes(ext)) {
    gagal.push(rel + ": jenis berkas berbahaya/tak terduga (" + ext + ")");
    continue;
  }
  if (!EKSTENSI_AMAN.includes(ext) && rel !== ".gitignore") {
    peringatan.push(rel + ": jenis berkas tak terduga (" + (ext || "tanpa ekstensi") + ")");
    continue;
  }
  if (ext !== ".js" && ext !== ".html") continue;
  // Hanya folder tests/ di akar yang dilewati (segmen pertama persis "tests"); berkas seperti testsx.js tetap diperiksa.
  const segmenAwal = rel.split(/[\\/]/)[0];
  if (segmenAwal === "tests" || rel === path.basename(__filename) || rel === "buat-rilis.js") continue; // alat bantu, bukan bagian ekstensi

  const barisAsli = fs.readFileSync(penuh, "utf8").split("\n");
  const bacaan = bersihkanBerkas(barisAsli, ext);
  const dilaporkan = new Set();
  const lapor = (lokasi, alasan, i) => {
    const kunci = lokasi + "|" + alasan;
    if (dilaporkan.has(kunci)) return;
    dilaporkan.add(kunci);
    gagal.push(lokasi + "  " + alasan + "\n      " + barisAsli[i].trim().slice(0, 110));
  };
  if (bacaan.some((b) => b.terbuka)) gagal.push(rel + "  komentar blok tidak ditutup: sisa berkas tidak bisa diperiksa");

  bacaan.forEach((bacaanIni, indeksBacaan) => {
    bacaanIni.baris.forEach((teks, i) => {
      if (teks.trim() === "") return; // kosong, atau seluruhnya komentar
      const lokasi = rel + ":" + (i + 1);

      if (ext === ".js") {
        for (const [pola, alasan, kecuali] of POLA_JS) {
          if (kecuali && kecuali.includes(rel)) continue;
          if (pola.test(teks)) lapor(lokasi, alasan, i);
        }
        // importScripts hanya boleh memuat berkas lokal, dan hanya di background.js
        const m = teks.match(/importScripts\s*\(([^)]*)\)/);
        if (m) {
          const argumen = m[1].split(",").map((s) => s.trim()).filter(Boolean);
          if (!argumen.every((a) => /^["'][\w.-]+\.js["']$/.test(a))) {
            lapor(lokasi, "importScripts memuat sesuatu selain berkas .js lokal", i);
          }
        }
        // Alamat https:// hanya boleh ada di umum.js (tujuan tombol "keluar dari semua perangkat")
        if (/["'`]https:\/\/[a-z0-9]/i.test(teks)) {
          if (rel === "umum.js") {
            if (indeksBacaan === 0) jumlahTautanHttps++; // dihitung sekali, bukan per bacaan
          } else lapor(lokasi, "alamat https:// di luar umum.js", i);
        }
      } else {
        if (/\son[a-z]+\s*=/i.test(teks)) lapor(lokasi, "atribut event inline (onclick dll.)", i);
        if (/<script(?![^>]*\ssrc=)/i.test(teks)) lapor(lokasi, "<script> inline", i);
        if (/(src|href)\s*=\s*["'](https?:)?\/\//i.test(teks)) lapor(lokasi, "sumber dari alamat luar", i);
        if (/<(iframe|object|embed|form)\b/i.test(teks)) lapor(lokasi, "elemen " + (teks.match(/<(iframe|object|embed|form)\b/i)[1]) + " tidak diharapkan", i);
        const s = teks.match(/<script[^>]*\ssrc=["']([^"']+)["']/i);
        if (s && !fs.existsSync(path.join(path.dirname(penuh), s[1]))) lapor(lokasi, "skrip tidak ditemukan: " + s[1], i);
      }
    });

    // Nilai cookie: seluruh isi berkas sekaligus (bukan per baris).
    if (ext === ".js") {
      let utuh = bacaanIni.baris.join("\n");
      if (IZIN_VALUE[rel]) utuh = utuh.replace(IZIN_VALUE[rel], (x) => " ".repeat(x.length));
      for (const pola of POLA_NILAI_COOKIE) {
        const semua = new RegExp(pola.source, "g");
        let hit;
        while ((hit = semua.exec(utuh)) !== null) {
          const i = utuh.slice(0, hit.index).split("\n").length - 1;
          lapor(rel + ":" + (i + 1), ALASAN_NILAI_COOKIE, i);
          if (hit[0] === "") semua.lastIndex++;
        }
      }
    }
  });
}

if (jumlahTautanHttps > 0) lolos.push("Tautan https:// di umum.js (tujuan membuka halaman keamanan situs): " + jumlahTautanHttps);

// ---------- 3. Laporan ----------

console.log("PEMERIKSAAN KEAMANAN\n");
for (const t of lolos) console.log("  ok       " + t);
for (const t of peringatan) console.log("  PERHATIAN " + t);
for (const t of gagal) console.log("  GAGAL    " + t);
console.log(
  "\n" + (gagal.length === 0
    ? "Lolos: tidak ada aturan yang dilanggar. (Ini bukan jaminan; tetap tinjau setiap perubahan.)"
    : gagal.length + " aturan dilanggar. Tinjau dulu sebelum commit atau rilis.")
);
process.exit(gagal.length === 0 ? 0 : 1);
