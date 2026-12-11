// ============================================================
// umum.js
// Data dan fungsi yang dipakai bersama oleh background.js dan popup.js.
// Dimuat lewat importScripts (background) dan tag <script> (popup),
// jadi setiap aturan cukup ditulis satu kali di sini.
// ============================================================

// ---------- Data bawaan ----------

// Situs penting yang selalu dipantau.
const SITUS_BAWAAN = [
  "facebook.com", "instagram.com", "google.com", "youtube.com", "tiktok.com",
  "x.com", "twitter.com", "linkedin.com", "github.com",
];

// Nama cookie yang biasanya menyimpan "sesi login".
// Kalau cookie ini dicuri, orang lain bisa masuk ke akunmu.
const NAMA_COOKIE_SESI = [
  "sessionid", "session", "sid", "ssid", "c_user", "xs",
  "auth_token", "token", "access_token", "li_at", "user_session",
];

// Nama cookie login tambahan. Dipakai HANYA untuk mendeteksi dan menghapus cookie login
// (tab Bersihkan), bukan untuk peringatan, supaya peringatan tidak jadi terlalu sering.
// Banyak situs (misalnya Google) memakai beberapa cookie sekaligus; kalau hanya sebagian
// dihapus, kamu bisa tetap login.
const NAMA_COOKIE_LOGIN_TAMBAHAN = [
  "hsid", "apisid", "sapisid", "osid",
  "__secure-1psid", "__secure-3psid", "__secure-1papisid", "__secure-3papisid",
  "__secure-1psidts", "__secure-3psidts",
  "sid_tt", "sessionid_ss", "sid_guard", "uid_tt",
  "jsessionid", "phpsessid", "connect.sid", "_session_id", "session_id",
  "laravel_session", "remember_token", "logged_in", "__host-user_session_same_site",
  "ds_user_id",
];

// Halaman untuk melihat dan mengakhiri sesi login di tiap situs.
// Alamat ini bisa berubah sewaktu-waktu kalau situsnya mengubah pengaturan.
// TikTok tidak punya halaman web yang stabil, jadi tidak disertakan.
const HALAMAN_BAWAAN = {
  "facebook.com": "https://www.facebook.com/settings?tab=security",
  "instagram.com": "https://accountscenter.instagram.com/password_and_security/",
  "google.com": "https://myaccount.google.com/device-activity",
  "youtube.com": "https://myaccount.google.com/device-activity",
  "x.com": "https://x.com/settings/sessions",
  "twitter.com": "https://x.com/settings/sessions",
  "linkedin.com": "https://www.linkedin.com/psettings/sessions",
  "github.com": "https://github.com/settings/sessions",
};

// Domain resmi milik situs-situs besar yang namanya kebetulan mirip.
// Daftar ini sebagian saja; sisanya bisa kamu masukkan ke daftar putih.
const DOMAIN_RESMI_LAIN = [
  "tiktokv.com", "tiktokcdn.com", "googleapis.com", "gstatic.com",
  "googlesyndication.com", "googletagmanager.com",
  "google-analytics.com", "googleadservices.com", "googlevideo.com",
  "githubusercontent.com", "githubassets.com", "withgoogle.com",
  "facebook.net", "fbcdn.net", "youtube-nocookie.com", "cdninstagram.com",
  "twimg.com", "licdn.com",
];

// Akhiran domain negara bertingkat (ccSLD) yang dikenal. Dipakai sebagai akhiran publik
// (bukan situs tersendiri) dan untuk mengenali versi negara resmi seperti "google.com.sg".
// Pasangan tak dikenal seperti ".com.pw", ".com.ws", ".com.cc" tidak masuk daftar ini,
// dan domain sah seperti "web.de", "go.com", "my.com" tidak lagi tertolak.
const AKHIRAN_CCSLD = new Set([
  // Indonesia
  "co.id", "or.id", "ac.id", "go.id", "sch.id", "web.id", "my.id", "biz.id", "mil.id", "net.id", "desa.id", "ponpes.id",
  // Inggris & Jepang
  "co.uk", "org.uk", "me.uk", "ac.uk", "gov.uk", "net.uk", "sch.uk", "ltd.uk", "plc.uk",
  "co.jp", "ne.jp", "or.jp", "go.jp", "ac.jp", "ed.jp", "gr.jp", "lg.jp",
  // Asia & Oseania
  "com.au", "net.au", "org.au", "edu.au", "gov.au", "id.au",
  "com.sg", "net.sg", "org.sg", "edu.sg", "gov.sg",
  "com.my", "net.my", "org.my", "edu.my", "gov.my", "mil.my",
  "co.nz", "net.nz", "org.nz", "ac.nz", "govt.nz", "school.nz",
  "co.kr", "ne.kr", "or.kr", "go.kr", "ac.kr",
  "com.tw", "net.tw", "org.tw", "edu.tw", "gov.tw",
  "com.hk", "net.hk", "org.hk", "edu.hk", "gov.hk",
  "co.in", "net.in", "org.in", "ac.in", "edu.in", "gov.in", "gen.in", "firm.in", "ind.in",
  "com.cn", "net.cn", "org.cn", "edu.cn", "gov.cn", "ac.cn",
  "com.pk", "net.pk", "org.pk", "edu.pk", "gov.pk",
  "com.bd", "net.bd", "org.bd", "edu.bd", "gov.bd", "ac.bd",
  "com.np", "net.np", "org.np", "edu.np", "gov.np",
  "com.kh", "net.kh", "org.kh", "edu.kh", "gov.kh",
  "com.mm", "net.mm", "org.mm", "edu.mm", "gov.mm",
  "com.ph", "net.ph", "org.ph", "edu.ph", "gov.ph",
  "com.vn", "net.vn", "org.vn", "edu.vn", "gov.vn", "ac.vn",
  "co.th", "ac.th", "go.th", "in.th", "mi.th", "net.th", "or.th",
  "com.bn", "edu.bn", "gov.bn", "net.bn", "org.bn",
  // Amerika
  "com.br", "net.br", "org.br", "gov.br", "edu.br", "mil.br",
  "com.mx", "org.mx", "gob.mx", "edu.mx", "net.mx",
  "com.ar", "net.ar", "org.ar", "gob.ar", "gov.ar", "edu.ar",
  "com.co", "net.co", "org.co", "edu.co", "gov.co", "mil.co",
  "com.pe", "net.pe", "org.pe", "edu.pe", "gob.pe",
  "com.ve", "net.ve", "org.ve", "edu.ve", "gob.ve", "co.ve",
  // Timur Tengah & Afrika
  "com.tr", "net.tr", "org.tr", "gov.tr", "edu.tr", "gen.tr",
  "com.eg", "net.eg", "org.eg", "edu.eg", "gov.eg",
  "com.sa", "net.sa", "org.sa", "edu.sa", "gov.sa",
  "co.ae", "net.ae", "org.ae", "ac.ae", "gov.ae",
  "co.za", "net.za", "org.za", "ac.za", "gov.za", "edu.za", "web.za",
  "com.ng", "net.ng", "org.ng", "edu.ng", "gov.ng",
  "com.gh", "edu.gh", "gov.gh", "org.gh",
  "co.ke", "or.ke", "ne.ke", "go.ke", "ac.ke", "sc.ke",
  "co.il", "org.il", "net.il", "ac.il", "gov.il",
  // Eropa
  "com.pl", "net.pl", "org.pl", "edu.pl", "gov.pl",
  "com.ro", "org.ro",
  "com.ua", "net.ua", "org.ua", "edu.ua", "gov.ua", "in.ua",
  "com.gr", "net.gr", "org.gr", "edu.gr", "gov.gr",
  "com.pt", "org.pt", "edu.pt", "gov.pt", "net.pt",
  "com.es", "nom.es", "org.es", "gob.es", "edu.es",
]);

// Layanan hosting gratis/bersama: tiap pemakai punya subdomain sendiri, jadi "foo.github.io" itu
// satu situs dan "github.io" sendiri bukan situs. Daftar ini tidak lengkap.
const AKHIRAN_HOSTING = [
  "github.io", "blogspot.com", "herokuapp.com", "vercel.app", "netlify.app",
  "pages.dev", "workers.dev", "appspot.com", "firebaseapp.com", "onrender.com",
  "azurewebsites.net",
];

// Hosting bersama di mana nama merek persis (misalnya "facebook.vercel.app") patut dicurigai
// sebagai situs tiruan. "github.io" dikecualikan karena subdomainnya terikat ke akun/organisasi
// GitHub resmi (misalnya google.github.io, facebook.github.io), sedangkan bentuk tiruan seperti
// "facebook-login.github.io" atau "faceb00k.github.io" tetap tertangkap oleh aturan lain.
const AKHIRAN_HOSTING_TIRUAN = AKHIRAN_HOSTING.filter((h) => h !== "github.io");

// Gabungan akhiran publik 2-label (ccSLD dikenal + hosting bersama).
const AKHIRAN_PUBLIK = new Set([...AKHIRAN_CCSLD, ...AKHIRAN_HOSTING]);

// Kata yang sering dipakai situs tiruan: "facebook-login.com", "google-verify.net", dst.
const KATA_PENIPUAN = /(login|signin|sign-in|secure|verify|verification|verifikasi|account|akun|support|bantuan|auth|password|recover|update|helpdesk|help|security|keamanan|masuk|resmi|official|confirm|konfirmasi|reset|2fa|sso|otp)/;

// Akhiran domain yang sangat sering dipakai situs penipuan karena murah atau gratis.
// Hanya menjadi tanda kalau dipadukan dengan nama merek (misalnya "google.xyz");
// situs sah juga memakai akhiran ini, jadi akhiran saja tidak cukup.
const AKHIRAN_SERING_DISALAHGUNAKAN = [
  "xyz", "top", "tk", "ml", "ga", "cf", "gq", "click", "work", "loan", "zip", "mov",
  "icu", "buzz", "cyou", "monster", "cfd", "sbs", "rest", "bid", "win", "stream",
  "vip", "club", "site", "online", "shop", "live", "link", "bond", "quest", "autos",
  "pw", "ws", "cc", "pro", "app", "dev", "io",
];

// Huruf Kiril/Yunani yang sekilas sama dengan huruf Latin, untuk mengenali serangan
// "homograf" seperti "g[o Kiril][o Kiril]gle.com". Ditulis dengan kode \u supaya
// tidak membingungkan saat dibaca.
const HURUF_MIRIP = {
  "а": "a", "е": "e", "о": "o", "р": "p", "с": "c",
  "у": "y", "х": "x", "і": "i", "ј": "j", "ѕ": "s",
  "ԁ": "d", "һ": "h", "ӏ": "l", "ԛ": "q", "ԝ": "w",
  "к": "k", "ѵ": "v",                                  // Kiril
  "ο": "o", "ν": "v", "α": "a", "ρ": "p",
  "ι": "i", "κ": "k", "ϲ": "c",                   // Yunani
  "ɡ": "g", "ɑ": "a", "ı": "i",                   // Latin khusus
  "օ": "o", "ո": "n", "ս": "u", "ց": "g", "հ": "h", // Armenia mirip Latin
  "Ꭺ": "a", "Ꭼ": "e", "Ꭵ": "i", "Ꮎ": "o", "Ꮯ": "c", "Ꮐ": "g", // Cherokee mirip Latin
};

// ---------- Domain ----------

// Menghapus titik di depan domain. Contoh: ".facebook.com" -> "facebook.com"
function bersihkanDomain(domain) {
  return String(domain || "").trim().toLowerCase().replace(/^\./, "").replace(/\.+$/, "");
}

// Apakah domain ini adalah situs tersebut atau subdomainnya?
// Contoh: "accounts.google.com" cocok dengan "google.com".
function cocokDomain(domain, situs) {
  const d = bersihkanDomain(domain);
  const t = bersihkanDomain(situs);
  return !!t && (d === t || d.endsWith("." + t));
}

function cocokSalahSatu(domain, daftarSitus) {
  return daftarSitus.some((situs) => cocokDomain(domain, situs));
}

// Posisi "nama utama" dalam daftar bagian domain.
// "google.com" -> 0, "a.evil.com" -> 1, "bca.co.id" -> 0, "foo.appspot.com" -> 0
function indeksNamaUtama(bagian) {
  const n = bagian.length;
  if (n >= 3 && AKHIRAN_PUBLIK.has(bagian.slice(-2).join("."))) {
    return n - 3;
  }
  return Math.max(0, n - 2);
}

// Nama merek dari sebuah situs. "facebook.com" -> "facebook"
function merekDari(situs) {
  const bagian = situs.split(".");
  return bagian[indeksNamaUtama(bagian)];
}

// Jarak edit antar dua teks: berapa banyak huruf yang harus ditambah,
// dihapus, diganti, atau ditukar posisinya supaya keduanya sama.
function jarakEdit(a, b) {
  const m = a.length;
  const n = b.length;
  const d = [];
  for (let i = 0; i <= m; i++) d.push([i]);
  for (let j = 1; j <= n; j++) d[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const biaya = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + biaya);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
  }
  return d[m][n];
}

// Mengganti angka/simbol yang biasa dipakai meniru huruf. "g00gle" -> "google"
// Angka 1 bisa berarti "l" atau "i", jadi hasilnya dua kemungkinan.
function variasiLeet(teks) {
  const peta = { "0": "o", "3": "e", "4": "a", "5": "s", "6": "g", "7": "t", "8": "b", "$": "s", "@": "a" };
  let dasar = "";
  for (const huruf of teks) dasar += peta[huruf] || huruf;
  dasar = dasar.replace(/rn/g, "m").replace(/vv/g, "w");
  // Angka 1 bisa berarti "l" atau "i" dan bisa berbeda per posisi ("1inked1n").
  // Semua kombinasi 1->l/i dipertahankan (label domain pendek, maks 63 huruf;
  // batasi jumlah angka 1 yang diekspansi agar tidak meledak, sisanya "l").
  let hasil = [""], sisaEkspansi = 10;
  for (const huruf of dasar) {
    if (huruf === "1" && sisaEkspansi > 0) { sisaEkspansi--; hasil = hasil.flatMap((x) => [x + "l", x + "i"]); }
    else hasil = hasil.map((x) => x + (huruf === "1" ? "l" : huruf));
  }
  return [...new Set(hasil)];
}

// ---------- Domain internasional (IDN / punycode) ----------

// Membaca teks punycode (RFC 3492) tanpa awalan "xn--". "mnchen-3ya" -> "munchen" berumlaut.
// Hasilnya null kalau bukan punycode yang sah.
function dekodePunycode(masukan) {
  const basis = 36, tMin = 1, tMax = 26, skew = 38, damp = 700;
  const keluaran = [];
  const panjang = masukan.length;
  let i = 0, n = 128, bias = 72;

  let batas = masukan.lastIndexOf("-");
  if (batas < 0) batas = 0;
  for (let j = 0; j < batas; j++) {
    if (masukan.charCodeAt(j) >= 0x80) return null;
    keluaran.push(masukan.charCodeAt(j));
  }

  const sesuaikan = (delta, jumlahTitik, pertama) => {
    let k = 0;
    delta = pertama ? Math.floor(delta / damp) : delta >> 1;
    delta += Math.floor(delta / jumlahTitik);
    for (; delta > (((basis - tMin) * tMax) >> 1); k += basis) {
      delta = Math.floor(delta / (basis - tMin));
    }
    return Math.floor(k + ((basis - tMin + 1) * delta) / (delta + skew));
  };

  for (let indeks = batas > 0 ? batas + 1 : 0; indeks < panjang; ) {
    const iLama = i;
    for (let w = 1, k = basis; ; k += basis) {
      if (indeks >= panjang) return null;
      const c = masukan.charCodeAt(indeks++);
      const digit = c - 48 < 10 ? c - 22 : c - 65 < 26 ? c - 65 : c - 97 < 26 ? c - 97 : basis;
      if (digit >= basis) return null;
      i += digit * w;
      const t = k <= bias ? tMin : k >= bias + tMax ? tMax : k - bias;
      if (digit < t) break;
      w *= basis - t;
    }
    const keluar = keluaran.length + 1;
    bias = sesuaikan(i - iLama, keluar, iLama === 0);
    n += Math.floor(i / keluar);
    i %= keluar;
    keluaran.splice(i++, 0, n);
  }
  return String.fromCodePoint(...keluaran);
}

// "xn--mnchen-3ya" -> teks aslinya. Mengembalikan null kalau bukan label IDN yang sah.
function bacaLabelIdn(label) {
  if (!/^xn--[a-z0-9-]+$/.test(label) || label.length <= 4) return null;
  try {
    const hasil = dekodePunycode(label.slice(4));
    // Label punycode sah selalu memuat huruf non-ASCII; hasil ASCII murni berarti rusak.
    return hasil && /[^\x00-\x7f]/.test(hasil) ? hasil : null;
  } catch (e) {
    return null;
  }
}

// Bentuk "kerangka" sebuah teks: aksen dibuang dan huruf Kiril/Yunani yang mirip
// diganti huruf Latin, sehingga hasilnya bisa dibandingkan dengan nama merek.
function kerangkaHuruf(teks) {
  let hasil = "";
  for (const huruf of teks.toLowerCase().normalize("NFKD")) {
    if (/[̀-ͯ]/.test(huruf)) continue; // tanda aksen
    hasil += HURUF_MIRIP[huruf] || huruf;
  }
  return hasil;
}

// Satu nama yang memuat huruf Latin sekaligus huruf Kiril/Yunani hampir selalu penyamaran.
function campuranHuruf(teks) {
  return /[a-z]/.test(teks) && /[Ͱ-ϿЀ-ӿԀ-ԯ\u0530-\u058f\u13a0-\u13ff]/.test(teks);
}

// Alamat IPv4 yang bukan alamat jaringan lokal (rumah, kantor, komputer sendiri).
function ipPublik(d) {
  const m = d.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return false;
  const o = m.slice(1).map(Number);
  if (o.some((x) => x > 255)) return false;
  const a = o[0];
  const b = o[1];
  if (a === 0 || a === 10 || a === 127) return false;
  if (a === 169 && b === 254) return false;
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && b === 168) return false;
  if (a === 100 && b >= 64 && b <= 127) return false;
  return true;
}

function ip6Publik(d) {
  const h = d.replace(/^\[|\]$/g, "").toLowerCase();
  if (!h.includes(":")) return false;
  if (h === "::1" || h.startsWith("fe80:") || h.startsWith("fc") || h.startsWith("fd") || h.startsWith("::ffff:127.") || h.startsWith("::ffff:10.") || h.startsWith("::ffff:192.168.")) return false;
  if (h.includes(":::")) return false;
  const grup = h.split(":");
  if (grup.some((g) => g.length > 4)) return false;
  if (h.includes("::")) return /^[0-9a-f:]+$/.test(h) && grup.filter(Boolean).length <= 7 && (h.match(/::/g) || []).length === 1;
  return /^[0-9a-f]{1,4}(:[0-9a-f]{1,4}){7}$/.test(h);
}

// Tanda yang lebih lemah daripada "domain mirip": alamat IP publik atau domain
// internasional (punycode). Situs sah kadang begini juga, jadi hasilnya hanya
// ditampilkan di pemindaian, tanpa notifikasi. Hasilnya null atau { alasan }.
function periksaDomainPerhatian(domain) {
  const d = bersihkanDomain(domain).toLowerCase();
  const alasan = [];

  if (ipPublik(d) || ip6Publik(d)) {
    alasan.push(tr("a.ip"));
  }

  const bagian = d.split(".");
  if (bagian.some((l) => bacaLabelIdn(l))) {
    const terbaca = bagian.map((l) => bacaLabelIdn(l) || l).join(".");
    alasan.push(tr("a.punycode", { t: terbaca }));
  }

  return alasan.length > 0 ? { alasan: alasan.join("; ") } : null;
}

// Memeriksa apakah sebuah domain tampak meniru salah satu situs yang dipantau.
// Hasilnya null (tidak mencurigakan) atau { ditiru, alasan }.
// "ditiru" bisa null kalau domainnya mencurigakan tetapi tidak jelas meniru siapa
// (misalnya huruf Latin dan Kiril dicampur dalam satu nama).
//
// Cookie pelacak pihak ketiga yang biasa (misalnya dari jaringan iklan) TIDAK
// ditandai di sini, karena jumlahnya sangat banyak dan umumnya bukan pencurian.
function periksaDomainMirip(domain, daftarSitus) {
  const d = bersihkanDomain(domain);
  if (!d || !d.includes(".") || /^[0-9.]+$/.test(d)) return null;
  if (d.length > 253) return null;
  const daftar = (Array.isArray(daftarSitus) ? daftarSitus : []).map(bersihkanDomain).filter(Boolean);
  if (cocokSalahSatu(d, daftar)) return null;
  if (cocokSalahSatu(d, DOMAIN_RESMI_LAIN)) return null;

  const bagian = d.split(".");
  let label = bagian.slice(0, -1);
  const hosting = AKHIRAN_HOSTING.find((h) => d.endsWith("." + h));
  if (hosting) label = bagian.slice(0, bagian.length - hosting.split(".").length);
  const idxUtama = indeksNamaUtama(bagian);
  // Label IDN dibandingkan lewat kerangkanya (aksen/homograf dilipat), bukan punycode mentah.
  const labelTeks = label.map((l) => {
    const asli = bacaLabelIdn(l);
    return asli ? kerangkaHuruf(asli) : l;
  });

  for (const bagianIdn of bagian) {
    const asli = bacaLabelIdn(bagianIdn);
    if (!asli) continue;
    const kerangka = kerangkaHuruf(asli);
    for (const situs of daftar) {
      const merek = merekDari(situs);
      if (kerangka === merek || (merek.length >= 5 && kerangka.length >= 5 && jarakEdit(kerangka, merek) === 1)) {
        return { ditiru: situs, alasan: tr("m.homograf", { m: merek }) };
      }
    }
    if (campuranHuruf(asli)) return { ditiru: null, alasan: tr("m.campuran") };
  }

  for (const situs of daftar) {
    const merek = merekDari(situs);
    // 1) Alamat resmi lengkap tertanam, untuk semua panjang merek (x.com.evil, bca.co.id.evil).
    const polaNegara = new RegExp("(^|\\.)" + situs.replace(/\./g, "\\.") + "\\.[a-z]{2}$");
    const cocokNegara = situs.split(".").length === 2 && polaNegara.test(d);
    const ccSld = cocokNegara ? bagian.slice(-2).join(".") : "";
    if (new RegExp("(^|\\.)" + situs.replace(/\./g, "\\.") + "(\\.|$)").test(d) && !(cocokNegara && AKHIRAN_CCSLD.has(ccSld))) {
      return { ditiru: situs, alasan: tr("m.alamat", { s: situs }) };
    }
    // Merek 1 huruf: hanya pola sangat spesifik (x-login) agar tidak salah tanda.
    if (merek.length < 3) {
      if (labelTeks.some((l) => new RegExp("^" + merek + "[-_](" + KATA_PENIPUAN.source.slice(1, -1) + ")$").test(l))) {
        return { ditiru: situs, alasan: tr("m.pancing", { m: merek }) };
      }
      continue;
    }
    const pendek = merek.length < 5;
    for (let i = 0; i < labelTeks.length; i++) {
      const l = labelTeks[i];
      if (l === merek) {
        if (i !== idxUtama) return { ditiru: situs, alasan: tr("m.subdomain", { m: merek }) };
        const akhiran = bagian[bagian.length - 1];
        if (!hosting && !AKHIRAN_HOSTING.includes(d) && AKHIRAN_SERING_DISALAHGUNAKAN.includes(akhiran)) {
          return { ditiru: situs, alasan: tr("m.akhiran", { m: merek, a: akhiran }) };
        }
        if (hosting && AKHIRAN_HOSTING_TIRUAN.includes(hosting)) {
          return { ditiru: situs, alasan: tr("m.hosting", { m: merek, a: hosting }) };
        }
        continue;
      }
      // Leet persis berlaku juga merek pendek (bc4); leet+typo hanya merek >=5.
      const variasi = variasiLeet(l);
      if (variasi.includes(merek)) return { ditiru: situs, alasan: tr("m.leet", { m: merek }) };
      if (!pendek && l.length >= 5 && (jarakEdit(l, merek) === 1 || variasi.some((v) => v.length >= 5 && jarakEdit(v, merek) === 1))) {
        return { ditiru: situs, alasan: tr("m.mirip", { m: merek }) };
      }
      if (!pendek && l.length > merek.length && l.endsWith(merek)) {
        return { ditiru: situs, alasan: tr("m.pancing", { m: merek }) };
      }
      if (l.includes(merek) && KATA_PENIPUAN.test(l)) {
        // Merek pendek harus jadi potongan utuh (bca-login), bukan substring kata lain.
        if (!pendek || l.split(/[-_]/).includes(merek) || l.startsWith(merek) && KATA_PENIPUAN.test(l.slice(merek.length))) {
          return { ditiru: situs, alasan: tr("m.pancing", { m: merek }) };
        }
      }
      if (KATA_PENIPUAN.test(l)) {
        const potongan = l.split(/[-_]/).filter((x) => x.length >= 3);
        const potonganMirip = potongan.some((x) =>
          variasiLeet(x).some((v) => v === merek || (!pendek && v.length >= 5 && jarakEdit(v, merek) === 1))
        );
        const menyatu = variasi.some((v) => v.includes(merek));
        if (potonganMirip || (!pendek && menyatu)) {
          return { ditiru: situs, alasan: tr("m.gabungan", { m: merek }) };
        }
      }
    }
  }
  return null;
}

// ---------- Penyimpanan (chrome.storage) ----------

// Memeriksa apakah satu entri daftar putih valid (domain spesifik atau IP publik, tidak terlalu umum).
function entriDaftarPutihValid(d) {
  if (typeof d !== "string" || !d || d.length > 253) return false;
  if (terlaluUmum(d)) return false;
  return namaDomainValid(d) || ipPublik(d);
}

// Nama domain sah termasuk TLD punycode (xn--p1ai); label tidak boleh kosong/berawalan strip.
function namaDomainValid(d) {
  return typeof d === "string" && d.length <= 253 &&
    /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*\.(?:[a-z]{2,}|xn--[a-z0-9-]{2,})$/.test(d);
}
function daftarAman(v) { return Array.isArray(v) ? v : []; }
// Normalisasi entri situs tersimpan: kecil, tanpa www./titik, tolak terlalu umum/rusak, dedup.
function rapikanSitusTersimpan(v) {
  const hasil = [];
  for (const x of daftarAman(v)) {
    if (typeof x !== "string") continue;
    const d = bersihkanDomain(x).replace(/^www\./, "");
    if (!namaDomainValid(d) || terlaluUmum(d) || hasil.includes(d)) continue;
    hasil.push(d);
  }
  return hasil;
}

// Membersihkan daftar putih dari penyimpanan: entri rusak, bukan string, atau terlalu umum dibuang.
function rapikanDaftarPutih(mentah) {
  if (!Array.isArray(mentah)) return [];
  const hasil = [];
  for (const item of mentah) {
    if (typeof item !== "string") continue;
    const d = bersihkanDomain(item.trim().toLowerCase());
    if (!entriDaftarPutihValid(d)) continue;
    if (!hasil.includes(d)) hasil.push(d);
  }
  return hasil;
}

async function ambilDaftarPutih() {
  const data = await chrome.storage.local.get("daftarPutih");
  return rapikanDaftarPutih(data.daftarPutih);
}

// Situs yang dipantau: situs bawaan ditambah situs yang kamu lindungi sendiri.
async function ambilSitusDipantau() {
  const sendiri = (await ambilSitusTerlindungi()).map((x) => x.situs);
  return SITUS_BAWAAN.concat(sendiri.filter((s) => !SITUS_BAWAAN.includes(s)));
}

// Pengaturan nama cookie sesi: nama bawaan + nama yang kamu pilih per situs (lewat "Lindungi situs ini").
async function ambilPengaturanNama() {
  const ps = await ambilPengaturanSitus();
  const perSitus = {};
  for (const situs of Object.keys(ps)) {
    if (ps[situs].nama.length > 0) perSitus[situs] = ps[situs].nama;
  }
  return { perSitus: perSitus };
}

// ---------- Situs yang kamu lindungi (pilihan per situs) ----------
//
// Disimpan di storage.local "pengaturanSitus":
//   { "discord.com": { nama: ["token"], semua: false, origins: ["https://discord.com"] } }
// nama    = nama cookie login yang kamu pilih (isinya tidak pernah dibaca)
// semua   = true: hapus SEMUA cookie situs, bukan hanya cookie login
// origins = alamat situs yang SEMUA data penyimpanannya (localStorage) ikut dihapus
// kunci   = nama kunci localStorage yang kamu pilih untuk dihapus satu per satu (butuh tab situs terbuka)

const NAMA_COOKIE_VALID = /^[a-z0-9_.\-]{1,100}$/;

// Membersihkan data mentah dari penyimpanan. Data rusak dibuang, bukan dipercaya.
// Memangkas teks yang berasal dari situs web (nama cookie, domain, path) sebelum disimpan sebagai
// peringatan: membuang karakter kontrol dan membatasi panjangnya.
function pangkasTeks(teks, maks) {
  if (teks === null || teks === undefined) return "";
  return String(teks).replace(/[\u0000-\u001f\u007f]/g, "").slice(0, maks);
}

// Karakter kontrol (C0, DEL, C1), pemisah baris Unicode, dan karakter pengarah teks (bidi)
// yang dapat dipakai pihak luar untuk memalsukan tampilan teks notifikasi.
const POLA_KARAKTER_NOTIF_TERLARANG = /[\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u2028-\u202e\u2066-\u2069]/g;

// Membersihkan teks pihak luar untuk notifikasi: membuang karakter kontrol, baris baru,
// dan karakter pengarah teks (bidi), merapatkan spasi, serta membatasi panjangnya.
function bersihkanTeksNotifikasi(teks, maks = 60) {
  if (teks === null || teks === undefined) return "";
  const batas = typeof maks === "number" && maks > 0 ? Math.floor(maks) : 60;
  const bersih = String(teks).replace(POLA_KARAKTER_NOTIF_TERLARANG, "").replace(/\s+/g, " ").trim();
  const huruf = Array.from(bersih);
  if (huruf.length <= batas) return bersih;
  return huruf.slice(0, batas).join("") + "…";
}

// Menyiapkan nama pihak luar (cookie/ekstensi) di dalam teks notifikasi: dibersihkan, tanda kutip
// ganda di dalam teks diganti kutip tunggal agar tidak keluar dari pengutip, dibatasi panjangnya,
// lalu diberi tanda kutip ganda yang jelas.
function kutipNotifikasi(teks, maks = 50) {
  const isi = bersihkanTeksNotifikasi(teks, maks).replace(/["\u201c\u201d\u00ab\u00bb]/g, "'");
  return '"' + isi + '"';
}

function rapikanPengaturanSitus(mentah) {
  const hasil = {};
  if (!mentah || typeof mentah !== "object" || Array.isArray(mentah)) return hasil;
  for (const kunci of Object.keys(mentah)) {
    const situs = bersihkanDomain(kunci).replace(/^www\./, "");
    const isi = mentah[kunci];
    if (!namaDomainValid(situs) || terlaluUmum(situs) || !isi || typeof isi !== "object" || Array.isArray(isi)) continue;
    const nama = (Array.isArray(isi.nama) ? isi.nama : [])
      .filter((x) => typeof x === "string")
      .map((x) => x.toLowerCase())
      .filter((x, i, a) => NAMA_COOKIE_VALID.test(x) && a.indexOf(x) === i)
      .slice(0, 30);
    const origins = [];
    for (const o of Array.isArray(isi.origins) ? isi.origins : []) {
      try {
        const u = new URL(o);
        const host = u.hostname.toLowerCase();
        if (u.protocol !== "https:" && u.protocol !== "http:") continue;
        if (host !== situs && !host.endsWith("." + situs)) continue;
        if (!origins.includes(u.origin)) origins.push(u.origin);
      } catch (e) {}
      if (origins.length >= 10) break;
    }
    // Nama kunci localStorage yang kamu pilih (peka huruf besar/kecil; isinya tidak pernah dibaca).
    const kunciStorage = (Array.isArray(isi.kunci) ? isi.kunci : [])
      .filter((x) => typeof x === "string" && x.length > 0 && x.length <= 200)
      .filter((x, i, a) => a.indexOf(x) === i)
      .slice(0, 30);
    const semua = isi.semua === true;
    if (nama.length === 0 && origins.length === 0 && kunciStorage.length === 0 && !semua) continue;
    hasil[situs] = { nama: nama, semua: semua, origins: origins, kunci: kunciStorage };
  }
  return hasil;
}

async function ambilPengaturanSitus() {
  const data = await chrome.storage.local.get("pengaturanSitus");
  return rapikanPengaturanSitus(data.pengaturanSitus);
}

// Menyimpan semua pilihan satu situs sekaligus (cookie pilihan, kapan dihapus, data penyimpanan).
// opsi: { nama: [], semua: bool, origins: [], tabTutup: bool, browserDibuka: bool }
async function simpanPerlindunganSitus(situs, opsi) {
  situs = bersihkanDomain(situs).replace(/^www\./, "");
  if (!namaDomainValid(situs) || terlaluUmum(situs)) return false;
  const ps = await ambilPengaturanSitus();
  ps[situs] = { nama: opsi.nama || [], semua: opsi.semua === true, origins: opsi.origins || [], kunci: opsi.kunci || [] };
  const rapi = rapikanPengaturanSitus(ps);
  const tab = (await ambilHapusSaatTabTutup()).filter((x) => x !== situs);
  if (opsi.tabTutup) tab.push(situs);
  const buka = (await ambilHapusSaatBuka()).filter((x) => x.situs !== situs);
  if (opsi.browserDibuka) buka.push({ situs: situs, mode: opsi.semua ? "semua" : "sesi" });
  await chrome.storage.local.set({ pengaturanSitus: rapi, hapusSaatTabTutup: tab, hapusSaatBuka: buka });
  return true;
}

// Mengeluarkan satu situs dari semua daftar perlindungan.
async function hapusPerlindunganSitus(situs) {
  situs = bersihkanDomain(situs).replace(/^www\./, "");
  const ps = await ambilPengaturanSitus();
  delete ps[situs];
  const tab = (await ambilHapusSaatTabTutup()).filter((x) => x !== situs);
  const buka = (await ambilHapusSaatBuka()).filter((x) => x.situs !== situs);
  await chrome.storage.local.set({ pengaturanSitus: ps, hapusSaatTabTutup: tab, hapusSaatBuka: buka });
}

// Gabungan semua situs yang kamu lindungi (dari tiga sumber), untuk daftar di popup.
async function ambilSitusTerlindungi() {
  const [ps, tab, buka] = await Promise.all([ambilPengaturanSitus(), ambilHapusSaatTabTutup(), ambilHapusSaatBuka()]);
  const semuaSitus = new Set(Object.keys(ps).concat(tab, buka.map((x) => x.situs)));
  return Array.from(semuaSitus)
    .sort()
    .map((situs) => ({
      situs: situs,
      tabTutup: tab.includes(situs),
      browserDibuka: buka.some((x) => x.situs === situs),
      nama: (ps[situs] && ps[situs].nama) || [],
      semua: !!(ps[situs] && ps[situs].semua),
      origins: (ps[situs] && ps[situs].origins) || [],
      kunci: (ps[situs] && ps[situs].kunci) || [],
    }));
}

// Menilai apakah sebuah NAMA cookie mirip cookie login. Isi cookie tidak pernah dibaca.
// Hasil: "dikenal" (ada di daftar nama login), "mirip" (nama mengandung sesi/token/dst),
// "pelacak" (pelacak atau iklan yang umum), atau "lain".
const POLA_PELACAK = /^(_ga|_gid|_gat|_gcl|_fbp|_fbc|_hj|_uet|_pin_|__cf|cf_|__dcf|__sdcf|__cfruid|ajs_|amplitude|_clck|_clsk|mp_|optimizely|_scid|_tt_)/;
const POLA_MIRIP_LOGIN = /(sess|token|auth|sid|login|jwt|remember|credential|secure_id|user_id|uid)/;
function jenisNamaCookie(nama, situs, pengaturan) {
  const n = String(nama).toLowerCase();
  if (namaLoginUntuk(situs, pengaturan).includes(n)) return "dikenal";
  if (POLA_PELACAK.test(n)) return "pelacak";
  if (POLA_MIRIP_LOGIN.test(n)) return "mirip";
  return "lain";
}

// Menilai NAMA kunci localStorage: "mirip" (sesi/token/dst), "pelacak", atau "lain". Nilainya tidak pernah dibaca.
function jenisNamaKunci(nama) {
  const n = String(nama).toLowerCase();
  if (POLA_PELACAK.test(n)) return "pelacak";
  if (POLA_MIRIP_LOGIN.test(n)) return "mirip";
  return "lain";
}

// Membaca NAMA kunci localStorage dari satu tab (nilainya tidak dibaca). Butuh izin opsional "scripting".
// Mengembalikan null kalau izin belum ada atau tab tidak bisa dibaca.
async function bacaNamaKunciTab(tabId) {
  if (!chrome.scripting || typeof chrome.scripting.executeScript !== "function" || tabId == null) return null;
  try {
    const hasil = await chrome.scripting.executeScript({
      target: { tabId: tabId },
      world: "ISOLATED",
      func: () => {
        try {
          return Object.keys(localStorage).slice(0, 200).map((k) => String(k).slice(0, 200));
        } catch (e) {
          return [];
        }
      },
    });
    const r = hasil && hasil[0] && hasil[0].result;
    return Array.isArray(r) ? r : null;
  } catch (e) {
    return null;
  }
}

// Menghapus kunci localStorage yang kamu pilih, di tab situs yang SEDANG terbuka (satu tab per alamat).
// Tidak bisa jalan saat tab sudah tertutup; untuk itu pakai "hapus semua data penyimpanan".
async function hapusKunciPenyimpananSitus(situs) {
  const ps = await ambilPengaturanSitus();
  const kunci = ps[situs] ? ps[situs].kunci : [];
  if (kunci.length === 0) return 0;
  if (!chrome.scripting || typeof chrome.scripting.executeScript !== "function") return 0;
  let semuaTab = [];
  try {
    semuaTab = await chrome.tabs.query({});
  } catch (e) {
    return 0;
  }
  const sudah = new Set();
  let jumlah = 0;
  for (const tab of semuaTab) {
    if (!tab.url || tab.id == null) continue;
    let alamat;
    try {
      alamat = new URL(tab.url);
    } catch (e) {
      continue;
    }
    if (alamat.protocol !== "https:" && alamat.protocol !== "http:") continue;
    if (!cocokDomain(alamat.hostname, situs) || sudah.has(alamat.origin)) continue;
    try {
      const hasil = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        world: "ISOLATED",
        args: [kunci],
        func: (daftar) => {
          let n = 0;
          try {
            const ada = Object.keys(localStorage);
            for (const k of daftar) {
              if (ada.includes(k)) {
                localStorage.removeItem(k);
                n++;
              }
            }
          } catch (e) {}
          return n;
        },
      });
      sudah.add(alamat.origin);
      jumlah += (hasil && hasil[0] && hasil[0].result) || 0;
    } catch (e) {}
  }
  return jumlah;
}

// Menghapus data penyimpanan (localStorage) situs yang kamu izinkan. Hanya MENGHAPUS, tidak membaca.
// Butuh izin opsional "browsingData"; tanpa izin itu tidak ada yang terjadi.
// Hanya localStorage dan hanya untuk alamat yang kamu simpan; riwayat penelusuran tidak pernah disentuh.
async function hapusDataPenyimpananSitus(situs) {
  const ps = await ambilPengaturanSitus();
  const origins = ps[situs] ? ps[situs].origins : [];
  if (origins.length === 0) return 0;
  if (!chrome.browsingData || typeof chrome.browsingData.remove !== "function") return 0;
  try {
    await chrome.browsingData.remove({ origins: origins }, { localStorage: true });
    return origins.length;
  } catch (e) {
    return 0;
  }
}

// Daftar nama cookie sesi yang berlaku untuk satu situs.
// Audit atribut cookie sesi (issue #14): mengembalikan daftar kode kelemahan
// ("httponly" | "secure" | "samesite"), kosong = pengamanan cukup. Nilai cookie tidak dibaca.
// SameSite=None pada cookie terpartisi (CHIPS) memang disyaratkan Chrome dan terisolasi
// per situs penyemat, jadi tidak dihitung lemah.
function kodeAtributLemah(cookie) {
  const kode = [];
  if (!cookie || typeof cookie !== "object") return kode;
  if (!cookie.httpOnly) kode.push("httponly");
  if (!cookie.secure) kode.push("secure");
  if (cookie.sameSite === "no_restriction" && !cookie.partitionKey) kode.push("samesite");
  return kode;
}

// Cookie sesi berumur sangat panjang (issue #17): expirationDate lebih dari 1 tahun dari sekarang.
// Cookie sesi murni (tanpa expirationDate) tidak dihitung.
function cookieUmurPanjang(cookie, sekarang) {
  if (!cookie || typeof cookie.expirationDate !== "number" || !isFinite(cookie.expirationDate)) return false;
  const kini = typeof sekarang === "number" ? sekarang : Date.now();
  return cookie.expirationDate * 1000 > kini + 365 * 24 * 3600 * 1000;
}

// Menghapus SEMUA cookie milik satu domain (domain tiruan). Dipakai popup dan tombol notifikasi.
async function hapusSemuaCookieDomain(domain) {
  const bersih = bersihkanDomain(domain);
  let jumlah = 0;
  for (const cookie of await ambilCookie({ domain: bersih })) {
    try {
      if (await hapusCookie(cookie)) jumlah++;
    } catch (e) {
      // Satu cookie gagal tidak menghentikan sisanya.
    }
  }
  return jumlah;
}

function namaSesiUntuk(situs, pengaturan) {
  if (situs && pengaturan.perSitus[situs]) return NAMA_COOKIE_SESI.concat(pengaturan.perSitus[situs]);
  return NAMA_COOKIE_SESI;
}

// Daftar nama cookie LOGIN untuk satu situs (nama sesi + nama login tambahan).
function namaLoginUntuk(situs, pengaturan) {
  return namaSesiUntuk(situs, pengaturan).concat(NAMA_COOKIE_LOGIN_TAMBAHAN);
}

// Tautan halaman "keluar dari semua perangkat" per situs (tetap, dari HALAMAN_BAWAAN).
async function ambilHalamanSitus() {
  return Object.assign({}, HALAMAN_BAWAAN);
}

// ---------- Hapus cookie sesi saat browser dibuka ----------

// getAll yang ikut mengambil cookie "partitioned". Chrome lama tidak kenal partitionKey, jadi dicoba tanpa itu.
async function ambilCookie(saring) {
  try {
    return await chrome.cookies.getAll(Object.assign({ partitionKey: {} }, saring));
  } catch (e) {
    return chrome.cookies.getAll(saring);
  }
}

// Menghapus satu cookie. Chrome butuh alamat (URL) lengkap untuk menghapus.
// Mengembalikan true kalau cookie benar-benar terhapus (remove memberi null kalau tidak ada yang cocok).
async function hapusCookie(cookie) {
  const protokol = cookie.secure ? "https://" : "http://";
  const jalur = String(cookie.path || "/").replace(/\?/g, "%3F").replace(/#/g, "%23");
  const url = protokol + bersihkanDomain(cookie.domain) + (jalur.startsWith("/") ? jalur : "/" + jalur);
  const rincian = {
    url: url,
    name: cookie.nama || cookie.name,
    storeId: cookie.storeId,
  };
  // Cookie dipartisi (CHIPS) hanya bisa dihapus kalau kuncinya ikut dikirim. Untuk cookie biasa
  // (dan peringatan lama) field ini tidak dikirim sama sekali, supaya Chrome lama tidak menolaknya.
  if (cookie.partitionKey) rincian.partitionKey = cookie.partitionKey;
  const hasil = await chrome.cookies.remove(rincian);
  return hasil !== null;
}

// Daftar situs yang dibersihkan saat browser dibuka: [{ situs, mode }].
// mode "sesi"  = hanya cookie sesi login (nama dikenali)
// mode "semua" = semua cookie situs itu
// Data lama berupa teks biasa (sebelum ada mode) dianggap mode "sesi".
async function ambilHapusSaatBuka() {
  const data = await chrome.storage.local.get("hapusSaatBuka");
  const hasil = [];
  for (const x of daftarAman(data.hapusSaatBuka)) {
    const mentah = typeof x === "string" ? x : x && typeof x.situs === "string" ? x.situs : "";
    const situs = bersihkanDomain(mentah).replace(/^www\./, "");
    if (!namaDomainValid(situs) || terlaluUmum(situs) || hasil.some((y) => y.situs === situs)) continue;
    hasil.push({ situs: situs, mode: x && x.mode === "semua" ? "semua" : "sesi" });
  }
  return hasil;
}

// Catatan 8 pembersihan terakhir: [{ waktu, sumber, jumlah }], terbaru di depan.
async function ambilRiwayatBersih() {
  const data = await chrome.storage.local.get("riwayatBersih");
  return daftarAman(data.riwayatBersih).filter((x) => x && typeof x === "object" && typeof x.waktu === "number");
}

async function ambilHasilBersih() {
  const data = await chrome.storage.local.get("hasilBersih");
  return data.hasilBersih && typeof data.hasilBersih === "object" && !Array.isArray(data.hasilBersih) ? data.hasilBersih : null;
}

// Nama yang terlalu umum (co.id, github.io, appspot.com, com, ...) akan mencakup ribuan situs, jadi ditolak.
function terlaluUmum(situs) {
  const d = bersihkanDomain(String(situs || "").trim().toLowerCase());
  const bagian = d.split(".");
  if (bagian.length < 2 || bagian.some((b) => !b)) return true;
  return bagian.length === 2 && AKHIRAN_PUBLIK.has(d);
}

// Domain utama sebuah situs. "www.facebook.com" -> "facebook.com", "m.tokokita.co.id" -> "tokokita.co.id".
// Mengembalikan null untuk alamat IP, localhost, dan bentuk lain yang bukan nama situs.
function domainUtama(domain) {
  const d = bersihkanDomain(domain);
  if (!namaDomainValid(d)) return null;
  const bagian = d.split(".");
  return bagian.slice(indeksNamaUtama(bagian)).join(".");
}

// Mencari situs yang punya cookie login di browser ini. Hanya nama yang ADA di daftar nama login
// yang dikenal (atau yang kamu pilih sendiri) yang dihitung. Nama yang cuma "mirip" tidak ikut,
// karena banyak situs memasang cookie bernama sesi/token untuk pengunjung yang belum login.
// Yang dibaca hanya NAMA cookie, bukan nilainya. Hasil: [{ situs, jumlah }] diurutkan dari abjad.
async function cariSitusCookieLogin() {
  const pengaturan = await ambilPengaturanNama();
  const semua = await ambilCookie({});
  const jumlahPerSitus = {};
  for (const cookie of semua) {
    const situs = domainUtama(cookie.domain);
    if (!situs || terlaluUmum(situs)) continue;
    if (jenisNamaCookie(cookie.name, situs, pengaturan) !== "dikenal") continue;
    jumlahPerSitus[situs] = (jumlahPerSitus[situs] || 0) + 1;
  }
  return Object.keys(jumlahPerSitus)
    .sort()
    .map((situs) => ({ situs: situs, jumlah: jumlahPerSitus[situs] }));
}

// Menghapus cookie satu situs (termasuk subdomain).
// Mode "sesi" hanya menghapus cookie yang namanya ada di daftar nama sesi;
// mode "semua" menghapus semua cookie situs itu. Mengembalikan jumlah yang dihapus.
async function hapusCookieSitus(situs, mode, pengaturan, ketat) {
  situs = bersihkanDomain(situs).replace(/^www\./, "");
  if (!namaDomainValid(situs) || terlaluUmum(situs)) return 0;
  const nama = namaLoginUntuk(situs, pengaturan);
  let semua = await ambilCookie({ domain: situs });
  // Cookie sesi domain induk (.bank.com) dipakai subdomain terlindungi; ikut ambil untuk mode sesi.
  const induk = domainUtama(situs);
  if (mode === "sesi" && induk && induk !== situs) {
    try {
      const ekstra = await ambilCookie({ domain: induk });
      const kunci = new Set(semua.map((c) => [c.domain, c.name, c.path, c.storeId].join("|")));
      for (const c of ekstra) if (!kunci.has([c.domain, c.name, c.path, c.storeId].join("|"))) semua.push(c);
    } catch (e) {}
  }
  let jumlah = 0;
  let gagalHapus = 0;
  for (const cookie of semua) {
    const cocok = cocokDomain(cookie.domain, situs) || (mode === "sesi" && cocokDomain(situs, cookie.domain));
    if (!cocok) continue;
    if (mode === "sesi" && !nama.includes(String(cookie.name || "").toLowerCase())) continue;
    try {
      if (await hapusCookie(cookie)) jumlah++;
    } catch (e) {
      gagalHapus++;
      // Satu cookie gagal tidak menghentikan cookie/situs berikutnya.
    }
  }
  try { jumlah += await hapusKunciPenyimpananSitus(situs); } catch (e) {}
  try { jumlah += await hapusDataPenyimpananSitus(situs); } catch (e) {}
  if (ketat && gagalHapus > 0) throw new Error("sebagian cookie gagal dihapus");
  return jumlah;
}

// Membersihkan semua situs di daftar "hapus saat dibuka". Mengembalikan jumlah cookie yang dihapus.
// "sumber" dicatat di riwayat: "startup", "jendela", atau "manual".
async function bersihkanCookieTerpilih(sumber) {
  const daftar = await ambilHapusSaatBuka();
  if (daftar.length === 0) return 0;

  const pengaturan = await ambilPengaturanNama();
  let jumlah = 0;
  let adaGagal = false;
  for (const { situs, mode } of daftar) {
    try { jumlah += await hapusCookieSitus(situs, mode, pengaturan, true); } catch (e) { adaGagal = true; }
  }
  await catatRiwayatBersih(sumber || "manual", jumlah);
  // Pemicu otomatis memakai galat ini untuk mempertahankan penanda dan mencoba lagi;
  // situs lain tetap sudah dibersihkan sebelum galat dilempar.
  if (adaGagal && sumber !== "manual") throw new Error("sebagian situs gagal dibersihkan");
  return jumlah;
}

// Menulis satu catatan ke riwayat pembersihan (maksimal 8, terbaru di depan).
// "sumber": startup, jendela, manual, tab, atau darurat.
async function catatRiwayatBersih(sumber, jumlah) {
  const waktu = Date.now();
  const riwayat = await ambilRiwayatBersih();
  riwayat.unshift({ waktu: waktu, sumber: sumber, jumlah: jumlah });
  await chrome.storage.local.set({
    hasilBersih: { waktu: waktu, jumlah: jumlah },
    riwayatBersih: riwayat.slice(0, 8),
  });
}

// ---------- Tombol darurat ----------

// Semua situs yang akan dikeluarkan: yang terdeteksi punya cookie login, ditambah situs yang kamu lindungi.
async function daftarSitusDarurat() {
  const [terdeteksi, terlindungi] = await Promise.all([cariSitusCookieLogin(), ambilSitusTerlindungi()]);
  const semua = new Set(terdeteksi.map((x) => x.situs).concat(terlindungi.map((x) => x.situs)));
  return Array.from(semua).sort();
}

// Menghapus login SEMUA situs di daftar itu di browser ini.
// Mengembalikan { situs: jumlah situs, cookie: jumlah item yang dihapus }.
async function keluarkanSemuaLogin() {
  const [daftar, pengaturan, ps] = await Promise.all([daftarSitusDarurat(), ambilPengaturanNama(), ambilPengaturanSitus()]);
  let jumlah = 0;
  for (const situs of daftar) {
    try { jumlah += await hapusCookieSitus(situs, ps[situs] && ps[situs].semua ? "semua" : "sesi", pengaturan); } catch (e) {}
  }
  await catatRiwayatBersih("darurat", jumlah);
  return { situs: daftar.length, cookie: jumlah };
}

// ---------- Hapus cookie login saat tab situs ditutup ----------

// Daftar situs (teks domain utama) yang cookie login-nya dihapus saat tab-nya ditutup.
async function ambilHapusSaatTabTutup() {
  const data = await chrome.storage.local.get("hapusSaatTabTutup");
  return rapikanSitusTersimpan(data.hapusSaatTabTutup);
}

// Alamat tab -> domain utama situsnya, atau null kalau bukan halaman web biasa.
function situsDariAlamat(alamat) {
  try {
    const u = new URL(alamat);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    return domainUtama(u.hostname);
  } catch (e) {
    return null;
  }
}

// Situs terlindungi yang cocok dengan alamat (subdomain terlindungi ikut, terpanjang menang).
function situsTerlindungiDariAlamat(alamat, daftar) {
  try {
    const u = new URL(alamat);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    const host = bersihkanDomain(u.hostname);
    const cocok = daftarAman(daftar).filter((s) => cocokDomain(host, s));
    cocok.sort((a, b) => b.length - a.length);
    return cocok[0] || null;
  } catch (e) {
    return null;
  }
}

async function hapusSetelahTabTutup(situs, alamatTersisa) {
  situs = bersihkanDomain(situs).replace(/^www\./, "");
  if (!situs) return 0;
  const daftar = await ambilHapusSaatTabTutup();
  if (!daftar.includes(situs)) return 0;
  if (daftarAman(alamatTersisa).some((a) => situsTerlindungiDariAlamat(a, [situs]) === situs)) return 0;
  const ps = (await ambilPengaturanSitus())[situs];
  const jumlah = await hapusCookieSitus(situs, ps && ps.semua ? "semua" : "sesi", await ambilPengaturanNama());
  if (jumlah > 0) await catatRiwayatBersih("tab", jumlah);
  return jumlah;
}

// Selisih waktu yang ringkas: "baru saja", "5 menit lalu", "3 jam lalu", lalu hitungan hari.
function waktuSingkat(waktu, sekarang) {
  if (!waktu) return tr("waktu.belum");
  const menit = Math.floor((sekarang - waktu) / 60000);
  if (menit < 1) return tr("waktu.baru");
  if (menit < 60) return tr("waktu.menit", { n: menit });
  if (menit < 1440) return tr("waktu.jam", { n: Math.floor(menit / 60) });
  return waktuRelatif(waktu, sekarang);
}

// Waktu terakhir ekstensi melihat perubahan cookie (dicatat oleh background.js).
async function ambilCookieTerakhirDilihat() {
  const data = await chrome.storage.local.get("cookieTerakhirDilihat");
  return typeof data.cookieTerakhirDilihat === "number" && data.cookieTerakhirDilihat > 0 ? data.cookieTerakhirDilihat : 0;
}

function waktuRelatif(waktu, sekarang) {
  if (!waktu) return tr("waktu.belum");
  const hari = Math.floor((sekarang - waktu) / 86400000);
  if (hari <= 0) return tr("waktu.hariIni");
  if (hari === 1) return tr("waktu.kemarin");
  return tr("waktu.hariLalu", { n: hari });
}
