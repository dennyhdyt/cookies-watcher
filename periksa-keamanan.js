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
const KUNCI_MANIFEST_BOLEH = ["manifest_version","name","version","description","minimum_chrome_version","incognito","permissions","optional_permissions","host_permissions","content_security_policy","background","action","icons"];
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

  for (const kunci of Object.keys(manifest)) {
    if (!KUNCI_MANIFEST_BOLEH.includes(kunci)) gagal.push("manifest.json memuat kunci '" + kunci + "' di luar whitelist, perlu tinjauan khusus.");
  }
  for (const kunci of KUNCI_TERLARANG) {
    if (kunci in manifest) gagal.push("manifest.json memuat '" + kunci + "', yang tidak boleh ada tanpa tinjauan khusus.");
  }

  const csp = (manifest.content_security_policy || {}).extension_pages || "";
  // Whitelist ketat: hanya direktif yang dikenal, dan setiap nilai hanya 'self' atau 'none'.
  // Host-source tanpa skema (mis. img-src evil.example) ikut tertolak di sini.
  const DIREKTIF_CSP_BOLEH = ["default-src", "script-src", "style-src", "img-src", "connect-src", "object-src", "base-uri", "form-action", "worker-src", "child-src", "frame-src", "font-src", "media-src", "manifest-src"];
  const cspAsing = [];
  const direktifTerlihat = new Set();
  for (const bagian of csp.split(";")) {
    const kata = bagian.trim().split(/\s+/).filter(Boolean);
    if (!kata.length) continue;
    if (!DIREKTIF_CSP_BOLEH.includes(kata[0])) cspAsing.push(kata[0]);
    if (direktifTerlihat.has(kata[0])) cspAsing.push(kata[0] + " (direktif duplikat)");
    direktifTerlihat.add(kata[0]);
    for (const nilai of kata.slice(1)) if (nilai !== "'self'" && nilai !== "'none'") cspAsing.push(kata[0] + " " + nilai);
    if (kata.length < 2) cspAsing.push(kata[0] + " (tanpa nilai)");
  }
  if (cspAsing.length) {
    gagal.push("content_security_policy melonggarkan aturan (hanya direktif dikenal bernilai 'self'/'none' yang boleh): " + cspAsing.join(", "));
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
  const penuhSw = typeof sw === "string" ? path.resolve(FOLDER, sw) : "";
  if (!sw || !penuhSw.startsWith(FOLDER + path.sep)) gagal.push("service_worker harus di dalam folder proyek: " + sw);
  else if (!fs.existsSync(penuhSw)) gagal.push("service_worker tidak ditemukan: " + sw);
  else if (path.extname(sw).toLowerCase() !== ".js") gagal.push("service_worker harus berkas .js: " + sw);

  // Tidak ada bagian manifest.json yang boleh memuat berkas dari node_modules atau keluar folder proyek.
  const periksaJalurManifest = (nilai, jalur) => {
    if (typeof nilai === "string") {
      if (/(?:^|[\\/])node_modules(?:[\\/]|$)/i.test(nilai)) {
        gagal.push("manifest.json merujuk ke node_modules (" + jalur + ": " + nilai + ")");
      }
      return;
    }
    if (Array.isArray(nilai)) {
      nilai.forEach((v, idx) => periksaJalurManifest(v, jalur + "[" + idx + "]"));
      return;
    }
    if (nilai && typeof nilai === "object") {
      for (const k of Object.keys(nilai)) periksaJalurManifest(nilai[k], jalur ? jalur + "." + k : k);
    }
  };
  periksaJalurManifest(manifest, "");

  const popupDefault = manifest.action && manifest.action.default_popup;
  if (popupDefault) {
    const penuhPopup = path.resolve(FOLDER, popupDefault);
    if (!penuhPopup.startsWith(FOLDER + path.sep) || !fs.existsSync(penuhPopup)) {
      gagal.push("default_popup tidak valid atau tidak ditemukan: " + popupDefault);
    } else if (path.extname(popupDefault).toLowerCase() !== ".html") {
      gagal.push("default_popup harus berkas .html: " + popupDefault);
    }
  }
  const daftarIkon = Object.assign(
    {},
    manifest.icons && typeof manifest.icons === "object" ? manifest.icons : {},
    manifest.action && typeof manifest.action.default_icon === "object" ? manifest.action.default_icon : {}
  );
  if (manifest.action && typeof manifest.action.default_icon === "string") {
    daftarIkon.default_icon = manifest.action.default_icon;
  }
  for (const ukuran of Object.keys(daftarIkon)) {
    const jalurIkon = daftarIkon[ukuran];
    if (typeof jalurIkon !== "string") continue;
    const penuhIkon = path.resolve(FOLDER, jalurIkon);
    if (!penuhIkon.startsWith(FOLDER + path.sep) || !fs.existsSync(penuhIkon)) {
      gagal.push("ikon tidak ditemukan: " + jalurIkon);
    } else if (path.extname(jalurIkon).toLowerCase() !== ".png") {
      gagal.push("ikon harus berkas .png (bukan " + (path.extname(jalurIkon) || "tanpa ekstensi") + "): " + jalurIkon);
    }
  }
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
// Ekstensi berkas lain yang dapat memuat kode atau markup aktif: wajib gagal (bukan sekadar peringatan exit 0).
const EKSTENSI_KODE_MARKUP_ASING = [
  ".mjs", ".cjs", ".jsx", ".ts", ".tsx", ".es", ".es6", ".pac",
  ".htm", ".xhtml", ".xht", ".shtml", ".mhtml", ".mht", ".hta",
  ".svg", ".svgz", ".xml", ".xsl", ".xslt", ".rdf", ".mathml", ".swf",
  ".sh", ".bash", ".zsh", ".py", ".rb", ".pl", ".php",
];
const BERKAS_KONFIG_AKAR = [".gitignore", ".gitattributes"];

// Daftar tetap halaman keamanan resmi untuk tombol "Keluar dari semua perangkat" (satu-satunya tujuan navigasi luar yang sah).
const TUJUAN_SAH = new Set([
  "https://www.facebook.com/settings?tab=security",
  "https://accountscenter.instagram.com/password_and_security/",
  "https://myaccount.google.com/device-activity",
  "https://x.com/settings/sessions",
  "https://www.linkedin.com/psettings/sessions",
  "https://github.com/settings/sessions",
]);

// Satu-satunya pemakaian localStorage yang sah di popup.js: mengingat tab popup aktif ("tabAktif").
const IZIN_LOCALSTORAGE_POPUP = /\blocalStorage\s*\.\s*(?:getItem\s*\(\s*(["'])tabAktif\1\s*\)|setItem\s*\(\s*(["'])tabAktif\2\s*,\s*(?:tab\.id|(["'])[\w-]+\3)\s*\))/g;

// Pola yang tidak boleh muncul di kode ekstensi: [pola, alasan].
const POLA_JS = [
  [/\bfetch\b/, "fetch: pemanggilan jaringan (termasuk alias const f = fetch dan fetch?.())"],
  [/\bXMLHttpRequest\b/, "XMLHttpRequest: pemanggilan jaringan"],
  [/\bWebSocket\b/, "WebSocket: pemanggilan jaringan"],
  [/\bEventSource\b/, "EventSource: pemanggilan jaringan"],
  [/\bsendBeacon\b/, "sendBeacon: mengirim data keluar"],
  [/\beval\b/, "eval: menjalankan teks sebagai kode (termasuk alias dan (0, eval))"],
  [/\bFunction\b/, "Function: menjalankan teks sebagai kode (new Function, Function(), maupun alias)"],
  [/\bReflect\b/, "Reflect: akses properti dinamis bisa menyembunyikan pembacaan nilai cookie/API terlarang"],
  [/\batob\b/, "atob: mendekode alamat/kode tersembunyi"],
  [/\brequire\s*(?:\?\.)?\s*\(/, "require(): memuat modul/kode luar"],
  [/\bchrome\s*\[/, "chrome[...]: akses API Chrome dinamis menyembunyikan API yang dipakai"],
  [/\b(?:self|window|globalThis|top|parent)\s*\[\s*["'`]/, "akses global dinamis self/window[...]: menyembunyikan API terlarang"],
  [/\blocation\s*=(?!=)|\.\s*href\s*=(?!=)/, "pengalihan location/href tidak diizinkan"],
  [/\bsetAttributeNS\b/, "setAttributeNS: jalur sumber/tautan luar"],
  [/\binnerHTML\b|\bouterHTML\b|\binsertAdjacentHTML\b|\bdocument\.write\b/, "menulis HTML mentah (pakai textContent)"],
  [/\bchrome\.(debugger|webRequest|declarativeNetRequest|proxy|downloads|history|bookmarks|identity|nativeMessaging|privacy|sessions|topSites|pageCapture|tabCapture|desktopCapture)\b/, "API Chrome yang tidak dipakai proyek ini"],
  [/\bcookies\s*(?:\.|\?\.)\s*set\b/, "chrome.cookies.set: menulis cookie"],
  [/\bchrome\s*\.\s*cookies\b(?!\s*(?:\.|\?\.)\s*(?:getAll|remove|onChanged)\b)/, "chrome.cookies selain getAll/remove/onChanged (termasuk alias const c = chrome.cookies)"],
  // browsingData hanya boleh dipakai persis seperti ini: hapus localStorage untuk alamat yang kamu simpan.
  [/\bbrowsingData\s*(?:\.|\?\.)\s*(?!remove\b)\w+/, "browsingData: hanya chrome.browsingData.remove yang boleh dipakai"],
  [/\bchrome\s*\.\s*browsingData\b(?!\s*(?:\.|\?\.)\s*remove\b|\s*&&|\s*\|\||\s*\?|\s*[,);])/, "chrome.browsingData selain .remove (termasuk alias)"],
  [/\bbrowsingData\s*(?:\.|\?\.)\s*remove\s*(?:\?\.)?\s*\((?!\s*\{\s*origins\s*:)/, "browsingData.remove tanpa batas alamat (origins): bisa menghapus data semua situs"],
  [/\b(history|downloads|passwords|formData|cache|cacheStorage|indexedDB|fileSystems|serviceWorkers|webSQL|appcache|pluginData)\s*:\s*true\b/, "jenis data browsingData yang tidak boleh dihapus (hanya localStorage)"],
  // chrome.scripting hanya boleh dipakai untuk executeScript dengan fungsi bawaan (bukan berkas/kode luar),
  // di dunia terisolasi, dan fungsi itu hanya boleh membaca NAMA kunci localStorage atau menghapus kunci.
  [/\bchrome\s*\.\s*scripting\s*(?:\.|\?\.)\s*(?!executeScript\b)\w+/, "chrome.scripting: hanya executeScript yang boleh dipakai"],
  [/\bfiles\s*:\s*\[/, "executeScript dengan berkas (files): hanya fungsi bawaan (func) yang boleh"],
  [/\bworld\s*:\s*["'`]MAIN["'`]/, "world MAIN: skrip tidak boleh berjalan di dunia halaman situs"],
  [/\bchrome\s*\.\s*runtime\s*(?:\.|\?\.)\s*(onMessage|onMessageExternal|onConnect|onConnectExternal|sendMessage|connect|sendNativeMessage)\b/, "pintu masuk atau pengiriman pesan antar-bagian"],
  [/\bnew\s+(?:Worker|SharedWorker)\b/, "Worker tambahan tidak diizinkan"],
];

// Membaca NILAI cookie. Diperiksa pada seluruh isi berkas (bukan per baris) supaya destructuring yang
// dipecah ke beberapa baris juga tertangkap. Nama variabelnya tidak dipercaya: yang dilarang adalah
// SETIAP akses properti `value` (c.value, item.value, cookie?.value, cookie["value"], { value } = cookie).
const ALASAN_NILAI_COOKIE = "membaca NILAI cookie (proyek ini hanya boleh membaca nama dan pengaturannya)";
const POLA_NILAI_COOKIE = [
  /\.\s*value\b/,
  /\[\s*["'`]value["'`]\s*\]/,
  // Akses dinamis hasil penggabungan: cookie["val" + "ue"], cookie[`val${"ue"}`]
  /\[\s*["'`]val["'`]\s*\+\s*["'`]ue["'`]\s*\]/,
  /\[\s*`val\$\{\s*["'`]ue["'`]\s*\}`\s*\]/,
  // Destructuring, termasuk kurawal bersarang: const { partitionKey: { topLevelSite } = {}, value } = cookie
  /\{(?:[^{}]|\{[^{}]*\})*\bvalue\b(?:[^{}]|\{[^{}]*\})*\}\s*(?:=(?!=)|\bof\b|\)\s*(?:=>|\{))/,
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

// `keadaan` = { blok, tumpukan } dibawa dari baris ke baris. Tumpukan melacak konteks template
// literal dan ekspresi ${...} yang bersarang: bingkai { templat: true } berarti teks template,
// bingkai { templat: false, kurawal: n } berarti kode di dalam ${...}. Tanpa tumpukan ini,
// template bersarang seperti `${`/*`}` bisa mengacaukan keadaan komentar dan menyembunyikan
// kode sesudahnya dari pemeriksaan.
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
    const atas = keadaan.tumpukan[keadaan.tumpukan.length - 1];
    if (atas && atas.templat) {
      const e = baris[i];
      if (e === "\\" && i + 1 < n) {
        keluar += e + baris[i + 1];
        i += 2;
      } else if (e === "`") {
        keluar += e;
        i++;
        keadaan.tumpukan.pop();
      } else if (e === "$" && baris[i + 1] === "{") {
        keluar += "${";
        i += 2;
        keadaan.tumpukan.push({ templat: false, kurawal: 0 });
      } else {
        keluar += e;
        i++;
      }
      continue;
    }
    const c = baris[i];
    const d = baris[i + 1];
    if (c === "/" && d === "/") {
      if (keluar.trim() === "" && keadaan.tumpukan.length === 0) return keluar; // baris komentar utuh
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
      keadaan.tumpukan.push({ templat: true });
      keluar += c;
      i++;
      continue;
    }
    if (atas && !atas.templat && c === "{") {
      atas.kurawal++;
      keluar += c;
      i++;
      continue;
    }
    if (atas && !atas.templat && c === "}") {
      keluar += c;
      i++;
      if (atas.kurawal === 0) keadaan.tumpukan.pop(); // kembali ke teks template
      else atas.kurawal--;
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
    const keadaan = { blok: false, tumpukan: [] };
    const baris = barisAsli.map((b) => (ext === ".js" ? bersihkanBarisJs(b, keadaan, ambiguRegex) : bersihkanBarisHtml(b, keadaan)));
    return { baris: baris, terbuka: keadaan.blok, ambiguRegex: ambiguRegex };
  });
}

// Memecah kode JS (yang komentar blok & baris penuhnya sudah dibersihkan) menjadi:
//   - tanpaString: kode dengan isi literal string & regex dikosongkan menjadi spasi (panjang & nomor baris tetap sama),
//     sedangkan ekspresi ${...} di dalam template literal tetap utuh agar kode tersembunyi tetap diperiksa.
//   - daftarString: daftar token literal string/template { kutip, nilai, mentah, mulai, akhir, baris, adaEkspresi }.
// Mendekode satu escape di dalam literal string/template mulai dari posisi backslash,
// supaya "https\x3a//..." dan "https://..." terbaca sama oleh pemeriksaan alamat.
function dekodeEscape(teks, pos) {
  const c = teks[pos + 1];
  if (c === undefined) return { nilai: "\\", panjang: 1 };
  if (c === "x" && /^[0-9a-fA-F]{2}$/.test(teks.slice(pos + 2, pos + 4))) {
    return { nilai: String.fromCharCode(parseInt(teks.slice(pos + 2, pos + 4), 16)), panjang: 4 };
  }
  if (c === "u" && teks[pos + 2] === "{") {
    const tutup = teks.indexOf("}", pos + 3);
    if (tutup > 0 && /^[0-9a-fA-F]+$/.test(teks.slice(pos + 3, tutup))) {
      const kode = parseInt(teks.slice(pos + 3, tutup), 16);
      if (kode <= 0x10ffff) return { nilai: String.fromCodePoint(kode), panjang: tutup - pos + 1 };
    }
  }
  if (c === "u" && /^[0-9a-fA-F]{4}$/.test(teks.slice(pos + 2, pos + 6))) {
    return { nilai: String.fromCharCode(parseInt(teks.slice(pos + 2, pos + 6), 16)), panjang: 6 };
  }
  const peta = { n: "\n", r: "\r", t: "\t", b: "\b", f: "\f", v: "\v", "0": "\0", "\n": "" };
  return { nilai: c in peta ? peta[c] : c, panjang: 2 };
}

function analisisLiteralJs(utuh, ambiguRegex) {
  const n = utuh.length;
  let tanpaString = "";
  let barisKini = 0;
  let awalBaris = 0;
  const daftarString = [];
  const tumpukanTemplat = [];
  let i = 0;

  const spasiAtauBaris = (ch) => {
    if (ch === "\n") {
      barisKini++;
      awalBaris = tanpaString.length + 1;
      return "\n";
    }
    return " ";
  };

  const bacaIsiTemplat = (tok, mulaiBaru) => {
    if (mulaiBaru) {
      tanpaString += "`";
      i++;
    }
    while (i < n) {
      const e = utuh[i];
      if (e === "\\") {
        const esc = dekodeEscape(utuh, i);
        tok.mentah += utuh.slice(i, i + esc.panjang);
        tok.nilai += esc.nilai;
        for (let k = 0; k < esc.panjang && i + k < n; k++) tanpaString += spasiAtauBaris(utuh[i + k]);
        i += esc.panjang;
        continue;
      }
      if (e === "`") {
        tanpaString += "`";
        i++;
        tok.akhir = i;
        daftarString.push(tok);
        return;
      }
      if (e === "$" && utuh[i + 1] === "{") {
        tok.adaEkspresi = true;
        tok.mentah += "${";
        tanpaString += "  ";
        i += 2;
        tumpukanTemplat.push({ tok: tok, kurawal: 0 });
        return;
      }
      tok.mentah += e;
      tok.nilai += e;
      tanpaString += spasiAtauBaris(e);
      i++;
    }
    tok.akhir = i;
    daftarString.push(tok);
  };

  while (i < n) {
    const c = utuh[i];
    const d = utuh[i + 1];

    if (c === "\n") {
      tanpaString += "\n";
      barisKini++;
      awalBaris = tanpaString.length;
      i++;
      continue;
    }
    // Komentar `//` di ujung baris kode: lewati sampai akhir baris agar tidak disangka pembuka regex/string.
    if (c === "/" && d === "/") {
      while (i < n && utuh[i] !== "\n") {
        tanpaString += " ";
        i++;
      }
      continue;
    }
    if (c === '"' || c === "'") {
      const mulai = i;
      const barisMulai = barisKini;
      let nilai = "";
      let mentah = "";
      tanpaString += c;
      i++;
      while (i < n) {
        const e = utuh[i];
        if (e === "\\") {
          const esc = dekodeEscape(utuh, i);
          mentah += utuh.slice(i, i + esc.panjang);
          nilai += esc.nilai;
          for (let k = 0; k < esc.panjang && i + k < n; k++) tanpaString += spasiAtauBaris(utuh[i + k]);
          i += esc.panjang;
          continue;
        }
        if (e === c) {
          tanpaString += c;
          i++;
          break;
        }
        if (e === "\n") break;
        mentah += e;
        nilai += e;
        tanpaString += " ";
        i++;
      }
      daftarString.push({
        kutip: c,
        nilai: nilai,
        mentah: mentah,
        mulai: mulai,
        akhir: i,
        baris: barisMulai,
        adaEkspresi: false,
      });
      continue;
    }
    if (c === "`") {
      const tok = {
        kutip: "`",
        nilai: "",
        mentah: "",
        mulai: i,
        akhir: i + 1,
        baris: barisKini,
        adaEkspresi: false,
      };
      bacaIsiTemplat(tok, true);
      continue;
    }
    if (tumpukanTemplat.length > 0) {
      const atas = tumpukanTemplat[tumpukanTemplat.length - 1];
      if (c === "{") {
        atas.kurawal++;
        tanpaString += "{";
        i++;
        continue;
      }
      if (c === "}") {
        if (atas.kurawal === 0) {
          tumpukanTemplat.pop();
          atas.tok.mentah += "}";
          tanpaString += " ";
          i++;
          bacaIsiTemplat(atas.tok, false);
          continue;
        }
        atas.kurawal--;
        tanpaString += "}";
        i++;
        continue;
      }
    }
    if (c === "/" && awalRegex(tanpaString.slice(awalBaris), ambiguRegex)) {
      tanpaString += "/";
      i++;
      let kelas = false;
      while (i < n && utuh[i] !== "\n") {
        const e = utuh[i++];
        if (e === "\\" && i < n && utuh[i] !== "\n") {
          tanpaString += "  ";
          i++;
          continue;
        }
        if (e === "[") kelas = true;
        else if (e === "]") kelas = false;
        else if (e === "/" && !kelas) {
          tanpaString += "/";
          break;
        }
        tanpaString += " ";
      }
      continue;
    }
    tanpaString += c;
    i++;
  }
  return { tanpaString: tanpaString, daftarString: daftarString };
}

// Mengambil teks di dalam tanda kurung `(...)` yang seimbang mulai dari posisi `posBuka` (`utuh[posBuka] === "("`).
function ambilIsiKurung(utuh, tanpaString, posBuka) {
  let dalam = 1;
  let k = posBuka + 1;
  while (k < tanpaString.length && dalam > 0) {
    if (tanpaString[k] === "(") dalam++;
    else if (tanpaString[k] === ")") dalam--;
    k++;
  }
  return dalam === 0 ? { isi: utuh.slice(posBuka + 1, k - 1), akhir: k } : null;
}

function barisDariIndeks(teks, idx) {
  let b = 0;
  for (let k = 0; k < idx && k < teks.length; k++) if (teks[k] === "\n") b++;
  return b;
}

const POLA_SKEMA_URL = /(?:https?|wss?|ftp):\/\//i;
const POLA_RUJUKAN_NODE_MODULES = /(?:^|["'`(\s./\\])node_modules(?:[\\/]|["'`)\s]|$)/i;

const berkas = kumpulkanBerkas(FOLDER, []);
let jumlahTautanHttps = 0;

for (const penuh of berkas) {
  const rel = path.relative(FOLDER, penuh).replace(/\\/g, "/");
  const ext = path.extname(penuh).toLowerCase();
  const segmenAwal = rel.split("/")[0];

  if (EKSTENSI_BERBAHAYA.includes(ext)) {
    gagal.push(rel + ": jenis berkas berbahaya/tak terduga (" + ext + ")");
    continue;
  }
  if (EKSTENSI_KODE_MARKUP_ASING.includes(ext)) {
    gagal.push(rel + ": jenis berkas kode/markup tidak diizinkan (" + ext + ")");
    continue;
  }
  const berkasKonfigSah =
    BERKAS_KONFIG_AKAR.includes(rel) ||
    (segmenAwal === ".github" && (ext === ".yml" || ext === ".yaml"));
  if (!EKSTENSI_AMAN.includes(ext) && !berkasKonfigSah) {
    gagal.push(rel + ": jenis berkas tak terduga (" + (ext || "tanpa ekstensi") + ")");
    continue;
  }

  // Hanya folder tests/ di akar yang dilewati (segmen pertama persis "tests"); berkas seperti testsx.js tetap diperiksa.
  if (segmenAwal === "tests" || rel === path.basename(__filename) || rel === "buat-rilis.js") continue;

  if (ext === ".css") {
    const isiCssAsli = fs.readFileSync(penuh, "utf8");
    const tanpaKomentarCss = isiCssAsli.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "));
    // Diperiksa pada seluruh isi (bukan per baris) supaya url(\n"https://...") lintas baris tertangkap.
    const laporCss = (idx, alasan) => {
      const i = barisDariIndeks(tanpaKomentarCss, idx);
      gagal.push(rel + ":" + (i + 1) + "  " + alasan + "\n      " + (tanpaKomentarCss.split("\n")[i] || "").trim().slice(0, 110));
    };
    let hitCss;
    const reCssNode = /node_modules/gi;
    while ((hitCss = reCssNode.exec(tanpaKomentarCss)) !== null) laporCss(hitCss.index, "merujuk ke folder node_modules");
    const reCssLuar = /@import\b|url\s*\(\s*["']?\s*(?:https?:|\/\/|data:)/gi;
    while ((hitCss = reCssLuar.exec(tanpaKomentarCss)) !== null) laporCss(hitCss.index, "@import atau sumber luar di CSS");
    continue;
  }

  if (ext !== ".js" && ext !== ".html") continue;

  const barisAsli = fs.readFileSync(penuh, "utf8").split("\n");
  const bacaan = bersihkanBerkas(barisAsli, ext);
  const dilaporkan = new Set();
  const lapor = (lokasi, alasan, i) => {
    const kunci = lokasi + "|" + alasan;
    if (dilaporkan.has(kunci)) return;
    dilaporkan.add(kunci);
    const cuplikan = (barisAsli[i] || "").trim().slice(0, 110);
    gagal.push(lokasi + "  " + alasan + "\n      " + cuplikan);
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
      } else {
        if (POLA_RUJUKAN_NODE_MODULES.test(teks)) lapor(lokasi, "merujuk ke folder node_modules", i);
        if (/\son[a-z]+\s*=/i.test(teks)) lapor(lokasi, "atribut event inline (onclick dll.)", i);
        if (/<script(?![^>]*\ssrc=)/i.test(teks)) lapor(lokasi, "<script> inline", i);
        if (/(src|href)\s*=\s*["'](https?:)?\/\//i.test(teks)) lapor(lokasi, "sumber dari alamat luar", i);
        if (/<(iframe|object|embed|form)\b/i.test(teks)) lapor(lokasi, "elemen " + (teks.match(/<(iframe|object|embed|form)\b/i)[1]) + " tidak diharapkan", i);
        if (/<meta[^>]*http-equiv/i.test(teks)) lapor(lokasi, "<meta http-equiv> tidak diizinkan", i);
        const s = teks.match(/<script[^>]*\ssrc=["']([^"']+)["']/i);
        if (s) {
          const penuhSkrip = path.resolve(path.dirname(penuh), s[1]);
          if (
            /(?:^|[\\/])node_modules(?:[\\/]|$)/i.test(s[1]) ||
            !penuhSkrip.startsWith(FOLDER + path.sep) ||
            !fs.existsSync(penuhSkrip)
          ) {
            lapor(lokasi, "skrip tidak valid atau tidak ditemukan: " + s[1], i);
          } else if (path.extname(s[1]).toLowerCase() !== ".js") {
            lapor(lokasi, "skrip di HTML harus berkas .js lokal: " + s[1], i);
          }
        }
        const tautCss = teks.match(/<(?:link|img)[^>]*\s(?:href|src)=["']([^"']+)["']/i);
        if (tautCss && /(?:^|[\\/])node_modules(?:[\\/]|$)/i.test(tautCss[1])) {
          lapor(lokasi, "merujuk ke folder node_modules: " + tautCss[1], i);
        }
      }
    });

    if (ext !== ".js") {
      // Seluruh isi HTML sekaligus: tag/atribut yang dipecah lintas baris dan atribut tanpa
      // tanda kutip tetap harus tertangkap (pemeriksaan per baris di atas tidak cukup).
      const utuhHtml = bacaanIni.baris.join("\n");
      let hitHtml;
      const laporHtml = (idx, alasan) => {
        const i = barisDariIndeks(utuhHtml, idx);
        lapor(rel + ":" + (i + 1), alasan, i);
      };
      const reNodeHtml = /(?:src|href)\s*=\s*(?:["']([^"']*node_modules[^"']*)["']|([^\s>]*node_modules[^\s>]*))/gi;
      while ((hitHtml = reNodeHtml.exec(utuhHtml)) !== null) {
        laporHtml(hitHtml.index, "merujuk ke folder node_modules: " + (hitHtml[1] || hitHtml[2]));
      }
      const reEventHtml = /<[^>]*?\son[a-z]+\s*=/gi;
      while ((hitHtml = reEventHtml.exec(utuhHtml)) !== null) laporHtml(hitHtml.index, "atribut event inline (onclick dll.)");
      const reSkripInline = /<script(?![^>]*?\ssrc\s*=)/gi;
      while ((hitHtml = reSkripInline.exec(utuhHtml)) !== null) laporHtml(hitHtml.index, "<script> inline");
      const reSumberLuar = /(?:src|href)\s*=\s*(?:["'](?:https?:)?\/\/|(?:https?:)?\/\/)/gi;
      while ((hitHtml = reSumberLuar.exec(utuhHtml)) !== null) laporHtml(hitHtml.index, "sumber dari alamat luar");
      const reTanpaKutip = /(?:src|href)\s*=\s*(?!["'])[^\s>]+/gi;
      while ((hitHtml = reTanpaKutip.exec(utuhHtml)) !== null) laporHtml(hitHtml.index, "atribut src/href tanpa tanda kutip");
      const reElemenHtml = /<(iframe|object|embed|form)\b/gi;
      while ((hitHtml = reElemenHtml.exec(utuhHtml)) !== null) laporHtml(hitHtml.index, "elemen " + hitHtml[1] + " tidak diharapkan");
      const reMetaHtml = /<meta[^>]*?http-equiv/gi;
      while ((hitHtml = reMetaHtml.exec(utuhHtml)) !== null) laporHtml(hitHtml.index, "<meta http-equiv> tidak diizinkan");
      const reSkripSrc = /<script[^>]*?\ssrc\s*=\s*(?:["']([^"']+)["']|([^\s>]+))/gi;
      while ((hitHtml = reSkripSrc.exec(utuhHtml)) !== null) {
        const sumber = hitHtml[1] || hitHtml[2];
        const penuhSkrip = path.resolve(path.dirname(penuh), sumber);
        if (/(?:^|[\\/])node_modules(?:[\\/]|$)/i.test(sumber) || !penuhSkrip.startsWith(FOLDER + path.sep) || !fs.existsSync(penuhSkrip)) {
          laporHtml(hitHtml.index, "skrip tidak valid atau tidak ditemukan: " + sumber);
        } else if (path.extname(sumber).toLowerCase() !== ".js") {
          laporHtml(hitHtml.index, "skrip di HTML harus berkas .js lokal: " + sumber);
        }
      }
      return;
    }

    // ---------- Pemeriksaan seluruh berkas JS (tahan pemecahan baris & penggabungan string) ----------
    const utuh = bacaanIni.baris.join("\n");
    const { tanpaString, daftarString } = analisisLiteralJs(utuh, bacaanIni.ambiguRegex);
    const laporIdx = (idx, alasan) => {
      const i = barisDariIndeks(utuh, idx);
      lapor(rel + ":" + (i + 1), alasan, i);
    };

    // 1) Rujukan ke node_modules, import ES/dinamis, dan importScripts multi-baris.
    for (const tok of daftarString) {
      if (/(?:^|[\\/])node_modules(?:[\\/]|$)/i.test(tok.nilai)) {
        lapor(rel + ":" + (tok.baris + 1), "merujuk ke folder node_modules", tok.baris);
      }
    }
    {
      const reImpDinamis = /\bimport\s*\(|(?:^|[;\n])\s*import\s+(?:[\w*{]|["'`])/g;
      let hit;
      while ((hit = reImpDinamis.exec(tanpaString)) !== null) {
        laporIdx(hit.index, "import modul ES/dinamis tidak diizinkan");
      }
      const reImpScripts = /\bimportScripts\s*\(/g;
      while ((hit = reImpScripts.exec(tanpaString)) !== null) {
        const kurung = ambilIsiKurung(utuh, tanpaString, hit.index + hit[0].length - 1);
        if (!kurung) {
          laporIdx(hit.index, "importScripts tidak tertutup");
          continue;
        }
        const argumen = kurung.isi.split(",").map((s) => s.trim()).filter(Boolean);
        const semuaSah =
          rel === "background.js" &&
          argumen.length > 0 &&
          argumen.every((a) => {
            if (!/^["'][\w.-]+\.js["']$/.test(a)) return false;
            const namaBerkas = a.slice(1, -1);
            return fs.existsSync(path.join(FOLDER, namaBerkas));
          });
        if (!semuaSah) {
          laporIdx(hit.index, "importScripts memuat sesuatu selain berkas .js lokal di akar");
        }
      }
    }

    // 2) localStorage & sessionStorage:
    //    - bahasa.js hanya boleh menyebut kata tersebut di dalam teks kamus (bukan sebagai kode).
    //    - popup.js hanya boleh memanggil localStorage.getItem("tabAktif") dan localStorage.setItem("tabAktif", ...).
    //    - berkas lain hanya boleh Object.keys(localStorage), localStorage.removeItem(...), dan { localStorage: true }.
    {
      const reSession = /\bsessionStorage\b/g;
      let hit;
      while ((hit = reSession.exec(tanpaString)) !== null) {
        laporIdx(hit.index, "sessionStorage tidak boleh dipakai");
      }
      if (rel === "bahasa.js") {
        const reLsBahasa = /\blocalStorage\b/g;
        while ((hit = reLsBahasa.exec(tanpaString)) !== null) {
          laporIdx(hit.index, "localStorage tidak boleh dipanggil sebagai kode di bahasa.js (nilainya tidak boleh dibaca)");
        }
      } else if (rel === "popup.js") {
        let saringPopup = utuh.replace(IZIN_LOCALSTORAGE_POPUP, (x) => " ".repeat(x.length));
        const { tanpaString: tanpaStringPopup } = analisisLiteralJs(saringPopup, bacaanIni.ambiguRegex);
        const reLsPopup = /\blocalStorage\b/g;
        while ((hit = reLsPopup.exec(tanpaStringPopup)) !== null) {
          laporIdx(hit.index, "localStorage di popup.js hanya boleh getItem/setItem \"tabAktif\" (nilainya tidak boleh dibaca)");
        }
      } else {
        // Hanya bentuk persis Object.keys(localStorage) yang dibebaskan; membungkus
        // localStorage.getItem(...) di dalam Object.keys(...) tetap tertangkap.
        const saringUmum = tanpaString
          .replace(/\bObject\s*\.\s*keys\s*\(\s*localStorage\s*\)/g, (x) => " ".repeat(x.length))
          .replace(/\blocalStorage\s*\.\s*removeItem\b/g, (x) => " ".repeat(x.length))
          .replace(/\blocalStorage\s*:\s*true\b/g, (x) => " ".repeat(x.length));
        const reLsUmum = /\blocalStorage\b/g;
        while ((hit = reLsUmum.exec(saringUmum)) !== null) {
          laporIdx(
            hit.index,
            "localStorage: hanya Object.keys(localStorage) dan localStorage.removeItem yang boleh dipakai (nilainya tidak boleh dibaca)"
          );
        }
      }
    }

    // 3) Jalur eksfiltrasi: new Image(), pengisian .src / setAttribute(src/href), location, chrome.tabs.create, window.open.
    const posisiTautanSahLangsung = new Set();
    {
      let hit;
      const reImg = /\bnew\s+(?:Image|Audio)\b|\bImage\s*\(/g;
      while ((hit = reImg.exec(tanpaString)) !== null) {
        laporIdx(hit.index, "new Image(): pemuatan sumber luar / jalur eksfiltrasi");
      }
      const reLok = /\blocation\s*\.\s*(?:href|assign|replace)\b|\b(?:window|document)\s*\.\s*location\s*=(?!=)/g;
      while ((hit = reLok.exec(tanpaString)) !== null) {
        laporIdx(hit.index, "pengalihan location tidak diizinkan");
      }
      const reSrcTitik = /\.\s*src\s*=(?!=)/g;
      while ((hit = reSrcTitik.exec(tanpaString)) !== null) {
        const ekor = utuh.slice(hit.index);
        if (!/^\.\s*src\s*=\s*(["'])icon128\.png\1\s*(?:[;,)\n]|$)/.test(ekor)) {
          laporIdx(hit.index, "pengisian .src ke alamat luar atau dinamis (jalur eksfiltrasi)");
        }
      }
      const reSrcKurung = /\[\s*["'`]\s*["'`]\s*\]\s*=(?!=)/g;
      while ((hit = reSrcKurung.exec(tanpaString)) !== null) {
        if (/^\[\s*["'`]src["'`]\s*\]\s*=(?!=)/.test(utuh.slice(hit.index))) {
          laporIdx(hit.index, "pengisian [\"src\"] (jalur eksfiltrasi)");
        }
      }
      const reSetAttr = /\bsetAttribute\s*\(/g;
      while ((hit = reSetAttr.exec(tanpaString)) !== null) {
        const kurung = ambilIsiKurung(utuh, tanpaString, hit.index + hit[0].length - 1);
        if (kurung && /^\s*["'`](?:src|href|action|formaction|data|poster)["'`]/i.test(kurung.isi)) {
          laporIdx(hit.index, "setAttribute sumber/tautan luar tidak diizinkan");
        } else if (kurung && !/^\s*["'`][\w-]+["'`]\s*,/.test(kurung.isi)) {
          laporIdx(hit.index, "setAttribute dengan nama atribut dinamis/hasil penggabungan tidak diizinkan");
        }
      }
      const reTabLain = /\b(?:chrome\s*\.\s*)?windows\s*(?:\.|\?\.)\s*create\s*(?:\?\.)?\s*\(|\b(?:chrome\s*\.\s*)?tabs\s*(?:\.|\?\.)\s*update\s*(?:\?\.)?\s*\(/g;
      while ((hit = reTabLain.exec(tanpaString)) !== null) {
        laporIdx(hit.index, "membuka atau mengarahkan tab/jendela dengan API yang tidak diizinkan");
      }

      // Pastikan variabel `tautan` dan `halaman` di popup.js tidak diubah ke nilai di luar ambilHalamanSitus().
      let tautanPopupMurni = false;
      if (rel === "popup.js") {
        const mutasiTautan = [];
        const reTautan = /\btautan\b\s*(?:[+\-*/%|&^]?=(?!=))/g;
        let mT;
        while ((mT = reTautan.exec(tanpaString)) !== null) {
          mutasiTautan.push(utuh.slice(mT.index).split(/[;\n]/)[0].trim());
        }
        const mutasiHalaman = /\bhalaman\s*(?:\.\s*\w+|\[\s*[^\]]+\])\s*=(?!=)/.test(tanpaString);
        tautanPopupMurni =
          !mutasiHalaman &&
          mutasiTautan.length === 1 &&
          /^tautan\s*=\s*mirip\s*\?\s*null\s*:\s*halaman\[p\.situs\]$/.test(mutasiTautan[0]);
      }

      const reTabsCreate = /\b(?:chrome\s*\.\s*)?tabs\s*(?:\.|\?\.)\s*create\s*(?:\?\.)?\s*\(/g;
      while ((hit = reTabsCreate.exec(tanpaString)) !== null) {
        const posBuka = hit.index + hit[0].length - 1;
        const kurung = ambilIsiKurung(utuh, tanpaString, posBuka);
        const isi = kurung ? kurung.isi.trim() : "";
        const cocokLiteral = isi.match(/^\{\s*url\s*:\s*(["'])(https:\/\/[^"']+)\1\s*,?\s*\}$/);
        const bolehLiteral = !!(cocokLiteral && TUJUAN_SAH.has(cocokLiteral[2]));
        const bolehTautanPopup = rel === "popup.js" && tautanPopupMurni && /^\{\s*url\s*:\s*tautan\s*,?\s*\}$/.test(isi);
        const bolehHalamanBawaan =
          !/\bHALAMAN_BAWAAN\s*(?:\.\s*\w+|\[\s*[^\]]+\])\s*=(?!=)/.test(tanpaString) &&
          /^\{\s*url\s*:\s*HALAMAN_BAWAAN\s*\[[\w."']+\]\s*,?\s*\}$/.test(isi);
        if (bolehLiteral) {
          const idxUrl = utuh.indexOf(cocokLiteral[1] + cocokLiteral[2] + cocokLiteral[1], posBuka);
          if (idxUrl >= 0) posisiTautanSahLangsung.add(idxUrl);
        } else if (!bolehTautanPopup && !bolehHalamanBawaan) {
          laporIdx(hit.index, "chrome.tabs.create ke alamat di luar daftar tujuan sah");
        }
      }

      const reWinOpen = /(?:\b(?:window|self|globalThis|top|parent)\s*(?:\.|\?\.)\s*open|(?<![.\w$])open)\s*(?:\?\.)?\s*\(/g;
      while ((hit = reWinOpen.exec(tanpaString)) !== null) {
        const posBuka = hit.index + hit[0].length - 1;
        const kurung = ambilIsiKurung(utuh, tanpaString, posBuka);
        const isi = kurung ? kurung.isi.trim() : "";
        const cocokLiteral = isi.match(/^(["'])(https:\/\/[^"']+)\1(?:\s*,\s*(["'])(?:_blank|noopener|noreferrer|,|\s)*\3)?\s*,?\s*$/);
        if (cocokLiteral && TUJUAN_SAH.has(cocokLiteral[2])) {
          const idxUrl = utuh.indexOf(cocokLiteral[1] + cocokLiteral[2] + cocokLiteral[1], posBuka);
          if (idxUrl >= 0) posisiTautanSahLangsung.add(idxUrl);
        } else {
          laporIdx(hit.index, "window.open ke alamat di luar daftar tujuan sah");
        }
      }

      if (/\bHALAMAN_BAWAAN\s*(?:\.\s*\w+|\[\s*[^\]]+\])\s*=(?!=)|\bObject\.assign\s*\(\s*HALAMAN_BAWAAN\b/.test(tanpaString)) {
        const mMut = tanpaString.match(/\bHALAMAN_BAWAAN\b/);
        if (mMut) laporIdx(mMut.index, "mengubah daftar HALAMAN_BAWAAN tidak diizinkan");
      }
    }

    // 4) Deteksi alamat URL literal maupun hasil penggabungan string ("https://" + x, "htt" + "ps://",
    //    `https://${x}`, ["htt", "ps://"].join(""), "htt".concat("ps://"), dll.).
    {
      // Rangkaian literal string bersebelahan yang digabung lewat `+`, `.concat(...)`, atau `[...].join(...)`.
      for (let sIdx = 0; sIdx < daftarString.length; sIdx++) {
        let ujung = sIdx;
        let gabung = daftarString[sIdx].nilai;
        let jenisGabung = null;
        while (ujung + 1 < daftarString.length) {
          const sela = tanpaString.slice(daftarString[ujung].akhir, daftarString[ujung + 1].mulai);
          if (/^[\s()]*\+[\s()]*$/.test(sela)) {
            jenisGabung = jenisGabung || "+";
            ujung++;
            gabung += daftarString[ujung].nilai;
          } else if (/^\s*\.concat\s*\(\s*$/.test(sela) || (jenisGabung === "concat" && /^\s*,\s*$/.test(sela))) {
            jenisGabung = "concat";
            ujung++;
            gabung += daftarString[ujung].nilai;
          } else if (/^\s*,\s*$/.test(sela)) {
            const sebelumAwal = tanpaString.slice(Math.max(0, daftarString[sIdx].mulai - 20), daftarString[sIdx].mulai);
            if (!/\[\s*$/.test(sebelumAwal)) break;
            jenisGabung = "array";
            ujung++;
            gabung += "/" + daftarString[ujung].nilai;
          } else {
            break;
          }
        }
        if (ujung > sIdx) {
          // Nama terlarang / jalur node_modules hasil penggabungan: self["local" + "Storage"],
          // cookie["val" + "ue"], importScripts("node_" + "modules/x.js"), el["sr" + "c"] = ...
          const NAMA_TERLARANG_GABUNG = ["localStorage", "sessionStorage", "value", "fetch", "eval", "Function", "innerHTML", "outerHTML", "src", "href"];
          if (/(?:^|[\\/])node_modules(?:[\\/]|$)/i.test(gabung)) {
            lapor(rel + ":" + (daftarString[sIdx].baris + 1), "merujuk ke folder node_modules (hasil penggabungan string)", daftarString[sIdx].baris);
          } else if (NAMA_TERLARANG_GABUNG.includes(gabung)) {
            const sebelumGabung = tanpaString.slice(Math.max(0, daftarString[sIdx].mulai - 10), daftarString[sIdx].mulai);
            if (/\[\s*$/.test(sebelumGabung)) {
              lapor(rel + ":" + (daftarString[sIdx].baris + 1), "akses dinamis hasil penggabungan string: [\"" + gabung + "\"]", daftarString[sIdx].baris);
            }
          }
          let hasilRangkaian = gabung;
          if (jenisGabung === "array") {
            const ekorArr = utuh.slice(daftarString[ujung].akhir, daftarString[ujung].akhir + 40);
            const mJoin = ekorArr.match(/^\s*,?\s*\]\s*\.\s*join\s*\(\s*(?:(["'])([^"']*)\1)?\s*\)/);
            if (mJoin) {
              const pemisah = mJoin[2] !== undefined ? mJoin[2] : ",";
              hasilRangkaian = daftarString.slice(sIdx, ujung + 1).map((t) => t.nilai).join(pemisah);
            } else {
              hasilRangkaian = "";
            }
          }
          if (POLA_SKEMA_URL.test(hasilRangkaian) || /^\/\/[a-z0-9]/i.test(hasilRangkaian)) {
            lapor(rel + ":" + (daftarString[sIdx].baris + 1), "alamat URL hasil penggabungan string", daftarString[sIdx].baris);
          }
          sIdx = ujung;
        }
      }

      // Satu-satunya `"https://"` dan `"http://"` polos yang sah: pembentuk kunci hapusCookie di umum.js.
      const posisiProtokolHapus = new Set();
      if (rel === "umum.js") {
        const reHapus = /\bcookie\.secure\s*\?\s*"https:\/\/"\s*:\s*"http:\/\/"/g;
        let mH;
        while ((mH = reHapus.exec(utuh)) !== null) {
          const idxHttps = utuh.indexOf('"https://"', mH.index);
          const idxHttp = utuh.indexOf('"http://"', mH.index);
          if (idxHttps >= 0) posisiProtokolHapus.add(idxHttps);
          if (idxHttp >= 0) posisiProtokolHapus.add(idxHttp);
        }
      }

      for (const tok of daftarString) {
        if (posisiProtokolHapus.has(tok.mulai)) continue;

        // Pengecualian pola izin host di ekstensi.js: h === "http://*/*" || h === "https://*/*".
        if (rel === "ekstensi.js" && (tok.nilai === "http://*/*" || tok.nilai === "https://*/*")) {
          const sebelumHost = tanpaString.slice(Math.max(0, tok.mulai - 15), tok.mulai);
          const sesudahHost = tanpaString.slice(tok.akhir, Math.min(tanpaString.length, tok.akhir + 15));
          if (/\bh\s*===\s*$/.test(sebelumHost) && !/^\s*(?:\+|\.concat\s*\()/.test(sesudahHost)) continue;
        }

        // Template literal dengan ${...} yang membentuk alamat URL.
        if (tok.kutip === "`" && tok.adaEkspresi && (POLA_SKEMA_URL.test(tok.mentah) || /\$\{[\s\S]*?\}\s*:\s*\/\//.test(tok.mentah))) {
          lapor(rel + ":" + (tok.baris + 1), "alamat URL hasil penggabungan/template string", tok.baris);
          continue;
        }

        const sebelum = tanpaString.slice(Math.max(0, tok.mulai - 25), tok.mulai);
        const sesudah = tanpaString.slice(tok.akhir, Math.min(tanpaString.length, tok.akhir + 25));
        const digabung =
          /(?:\+[\s()]*|\.concat\s*\(\s*)$/.test(sebelum) ||
          /^[\s()]*(?:\+|\.concat\s*\()/.test(sesudah);

        if (
          digabung &&
          (POLA_SKEMA_URL.test(tok.nilai) ||
            /^:\/\/|^\/\/[a-z0-9]?/i.test(tok.nilai) ||
            /^(?:https?|wss?|ftp):\/?$/i.test(tok.nilai))
        ) {
          lapor(rel + ":" + (tok.baris + 1), "alamat URL hasil penggabungan string", tok.baris);
          continue;
        }

        if (/^http:\/\/.+/i.test(tok.nilai)) {
          lapor(rel + ":" + (tok.baris + 1), "alamat http:// tanpa enkripsi", tok.baris);
          continue;
        }
        if (/^(?:https?|wss?|ftp):\/\/$/i.test(tok.nilai)) {
          lapor(rel + ":" + (tok.baris + 1), "awalan alamat URL hasil/untuk penggabungan string", tok.baris);
          continue;
        }
        if (/^(?:wss?|ftp):\/\/.+/i.test(tok.nilai)) {
          lapor(rel + ":" + (tok.baris + 1), "alamat jaringan luar (" + tok.nilai.split(":")[0] + "://)", tok.baris);
          continue;
        }
        if (/^https:\/\/.+/i.test(tok.nilai)) {
          if (rel === "umum.js" && TUJUAN_SAH.has(tok.nilai)) {
            if (indeksBacaan === 0) jumlahTautanHttps++;
          } else if (posisiTautanSahLangsung.has(tok.mulai)) {
            if (indeksBacaan === 0) jumlahTautanHttps++;
          } else if (rel !== "umum.js") {
            lapor(rel + ":" + (tok.baris + 1), "alamat https:// di luar umum.js (bukan tujuan sah)", tok.baris);
          } else {
            lapor(rel + ":" + (tok.baris + 1), "alamat https:// tidak ada di daftar tujuan sah", tok.baris);
          }
          continue;
        }
        if (POLA_SKEMA_URL.test(tok.nilai)) {
          lapor(rel + ":" + (tok.baris + 1), "memuat alamat URL luar di dalam string", tok.baris);
        }
      }
    }

    // 5) Nilai cookie: seluruh isi berkas sekaligus (bukan per baris).
    {
      let utuhNilai = utuh;
      // Pengecualian input.value hanya berlaku bila `input` benar-benar kolom isian popup:
      // satu-satunya deklarasi adalah getElementById("inputSitus") dan tidak pernah diisi
      // ulang / dipakai sebagai variabel perulangan (menamai cookie `input` tidak lolos).
      const inputSah =
        rel === "popup.js" &&
        (tanpaString.match(/\b(?:const|let|var)\s+input\b/g) || []).length === 1 &&
        /\bconst\s+input\s*=\s*document\.getElementById\(\s*["']inputSitus["']\s*\)/.test(utuh) &&
        !/\bfor\s*\([^)]*\binput\b/.test(tanpaString) &&
        !/(?<!\bconst\s+)(?<!\blet\s+)(?<!\bvar\s+)(?<![.\w$])input\s*=(?!=)/.test(tanpaString) &&
        !/\binput\s*(?:\+\+|--)/.test(tanpaString);
      if (IZIN_VALUE[rel] && inputSah) utuhNilai = utuhNilai.replace(IZIN_VALUE[rel], (x) => " ".repeat(x.length));
      for (const pola of POLA_NILAI_COOKIE) {
        const semua = new RegExp(pola.source, "g");
        let hit;
        while ((hit = semua.exec(utuhNilai)) !== null) {
          const i = barisDariIndeks(utuhNilai, hit.index);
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
