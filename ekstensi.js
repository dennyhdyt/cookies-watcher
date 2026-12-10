// ============================================================
// ekstensi.js
// Fungsi bersama untuk memeriksa ekstensi browser lain.
// Dipakai oleh background.js (lewat importScripts) dan popup.html
// (lewat tag <script>), supaya aturannya cukup ditulis satu kali.
// ============================================================

// Mengurai pola host permission, misal "https://*.google.com/*".
// Hasilnya nama host-nya saja (huruf kecil, tanpa port), atau null
// kalau polanya tidak dikenali.
function hostDariPola(pola) {
  const p = String(pola).trim().toLowerCase();
  if (p === "<all_urls>") return "*";
  const cocok = p.match(/^(?:\*|https?|ftp|file|ws|wss):\/\/([^/]+)/);
  if (!cocok) return null;
  return cocok[1].replace(/:\d+$/, "");
}

// Apakah pola alamat ini berarti "semua situs" atau hampir semua situs?
// Termasuk wildcard akhiran publik seperti "*.com" dan "*.co.id",
// yang mencakup praktis seluruh web walau bukan pola semua-situs persis.
function polaHostSangatLebar(pola) {
  const host = hostDariPola(pola);
  if (!host) return false;
  if (host === "*") return true;
  if (host.startsWith("*.")) {
    const sisa = host.slice(2);
    // "*.com" (1 label) dan "*.co.id"/"*.google.com" (2 label) sama-sama
    // menjangkau wilayah yang sangat luas. Yang 2 label ditangani juga
    // sebagai target situs terpantau di bawah; di sini cukup akhiran
    // publik yang jelas: label terakhir pendek dan label sebelumnya
    // adalah akhiran tingkat dua yang umum.
    const label = sisa.split(".");
    if (label.length === 1) return true;
    if (label.length === 2 && label[1].length === 2 &&
        ["co", "com", "net", "org", "ac", "go", "sch", "or", "my", "web", "biz", "info"].includes(label[0])) return true;
  }
  return false;
}

function hostMencakupSemuaSitus(host) {
  return host.some(polaHostSangatLebar);
}

// Apakah pola host ini menarget situs penting yang dipantau
// (facebook.com, google.com, dan kawan-kawannya di SITUS_BAWAAN)?
// Ekstensi yang hanya menarget situs-situs itu tetap berbahaya,
// karena di sanalah sesi login yang dijaga ekstensi ini berada.
function polaHostMenargetTerpantau(pola) {
  if (typeof SITUS_BAWAAN === "undefined") return false;
  const host = hostDariPola(pola);
  if (!host || host === "*") return false;
  const dasar = host.startsWith("*.") ? host.slice(2) : host;
  return SITUS_BAWAAN.some(
    (s) => dasar === s || dasar.endsWith("." + s) || s.endsWith("." + dasar)
  );
}

// Memeriksa izin satu ekstensi. Hasilnya:
//   alasan: daftar kalimat penjelasan (kosong = tidak ada yang perlu dicurigai)
//   tinggi: true kalau risikonya tinggi
function periksaEkstensi(info) {
  info = info && typeof info === "object" ? info : {};
  const izin = (Array.isArray(info.permissions) ? info.permissions : [])
    .filter((i) => typeof i === "string");
  const host = (Array.isArray(info.hostPermissions) ? info.hostPermissions : [])
    .filter((h) => typeof h === "string" && h.trim() !== "");
  const semuaSitus = hostMencakupSemuaSitus(host);
  const targetTerpantau = !semuaSitus && host.some(polaHostMenargetTerpantau);
  // "Luas" = semua situs, atau khusus menarget situs terpantau.
  // Keduanya diperlakukan setara untuk izin yang membaca sesi/lalu lintas.
  const luas = semuaSitus || targetTerpantau;
  const adaHost = host.length > 0;

  const alasan = [];
  let tinggi = false;
  let alasanHost = false; // sudah ada alasan yang menjelaskan jangkauan host

  // Cara ekstensi masuk ke browser. "sideload" = dipasang oleh program lain di komputer
  // (lewat berkas/registry, bukan dari toko resmi); "admin" = dipasang lewat kebijakan
  // sistem (Group Policy/registry di Windows); "development" = dimuat tanpa paket dalam
  // mode pengembang (Load unpacked, tidak melewati pemeriksaan toko resmi).
  // "other" dan kategori tak dikenal lain juga bukan pemasangan normal dari toko resmi.
  if (info.installType === "sideload") {
    alasan.push(tr("e.sideload"));
    tinggi = true;
  } else if (info.installType === "admin") {
    alasan.push(tr("e.admin"));
    tinggi = true;
  } else if (info.installType === "development") {
    alasan.push(tr("e.development"));
  } else if (typeof info.installType === "string" && info.installType !== "" && info.installType !== "normal") {
    alasan.push(tr("e.installLain"));
  }

  // Ekstensi yang bisa bicara dengan program di komputer (jembatan ke aplikasi desktop).
  if (izin.includes("nativeMessaging")) {
    alasan.push(tr("e.native"));
  }

  // Izin debugger memberi kendali penuh atas tab, termasuk membaca cookie HttpOnly dan jaringan.
  if (izin.includes("debugger")) {
    alasan.push(tr("e.debugger"));
    tinggi = true;
  }

  // Izin proxy dapat mengarahkan seluruh lalu lintas jaringan browser ke server lain.
  if (izin.includes("proxy")) {
    alasan.push(tr("e.proxy"));
    tinggi = true;
  }

  // userScripts menjalankan skrip pengguna di halaman web, setara menyuntikkan
  // kode ke situs yang dikunjungi.
  if (izin.includes("userScripts")) {
    alasan.push(tr("e.userScripts"));
    tinggi = true;
  }

  // Menangkap isi tab/layar bisa membocorkan apa pun yang sedang tampil,
  // termasuk kode sekali pakai dan isi pesan.
  if (izin.includes("tabCapture") || izin.includes("desktopCapture")) {
    alasan.push(tr("e.tangkap"));
    tinggi = true;
  }

  if (izin.includes("clipboardRead")) {
    alasan.push(tr("e.clipboard"));
  }

  if (izin.includes("history")) {
    alasan.push(tr("e.history"));
  }

  if (izin.includes("downloads")) {
    alasan.push(tr("e.downloads"));
  }

  // Izin management bisa menonaktifkan atau menghapus ekstensi lain,
  // termasuk ekstensi penjaga seperti yang ini.
  if (izin.includes("management")) {
    alasan.push(tr("e.management"));
  }

  // Izin cookies tanpa host permission sama sekali tidak bisa membaca cookie situs mana pun.
  if (izin.includes("cookies") && adaHost) {
    alasanHost = true;
    if (semuaSitus) {
      alasan.push(tr("e.semua"));
      tinggi = true;
    } else if (targetTerpantau) {
      alasan.push(tr("e.target", { n: "cookies" }));
      tinggi = true;
    } else {
      alasan.push(tr("e.tertentu"));
    }
  }

  if ((izin.includes("webRequest") || izin.includes("webRequestBlocking")) && adaHost) {
    alasanHost = true;
    if (semuaSitus) {
      alasan.push(tr("e.lalulintas"));
      tinggi = true;
    } else if (targetTerpantau) {
      alasan.push(tr("e.target", { n: "webRequest" }));
      tinggi = true;
    } else {
      alasan.push(tr("e.lalulintasTertentu"));
    }
  }

  if (izin.includes("scripting") && adaHost) {
    alasanHost = true;
    if (semuaSitus) {
      alasan.push(tr("e.scripting"));
      tinggi = true;
    } else if (targetTerpantau) {
      alasan.push(tr("e.target", { n: "scripting" }));
      tinggi = true;
    }
    // scripting ke situs tertentu yang tidak terpantau tidak ditandai:
    // itu pola wajar ekstensi satu situs.
  }

  if ((izin.includes("declarativeNetRequest") || izin.includes("declarativeNetRequestWithHostAccess")) && adaHost) {
    alasanHost = true;
    if (semuaSitus) {
      alasan.push(tr("e.dnr"));
      tinggi = true;
    } else if (targetTerpantau) {
      alasan.push(tr("e.target", { n: "declarativeNetRequest" }));
      tinggi = true;
    }
  }

  // Jangkauan host yang luas tanpa izin di atas tetap berarti content script
  // bisa berjalan di halaman: membaca isi halaman, cookie non-HttpOnly,
  // penyimpanan lokal situs, dan isian formulir login.
  if (!alasanHost && semuaSitus) {
    alasan.push(tr("e.konten"));
    tinggi = true;
  } else if (!alasanHost && targetTerpantau) {
    alasan.push(tr("e.kontenTertentu"));
  }

  // Ekstensi nonaktif yang berisiko tetap ditampilkan, ditandai nonaktif,
  // supaya daftar tidak memberi kesan bersih padahal tinggal diaktifkan lagi.
  // Penanda ini hanya menempel kalau memang ada alasan risiko lain.
  if (info.enabled === false && alasan.length > 0) {
    alasan.push(tr("e.nonaktif"));
  }

  return { alasan: alasan, tinggi: tinggi };
}

// Hanya ekstensi biasa dan bukan ekstensi ini sendiri yang diperiksa.
// Yang nonaktif tetap diperiksa (ditandai nonaktif di periksaEkstensi).
function bisaDiperiksa(info) {
  return (
    !!info &&
    info.type === "extension" &&
    info.id !== chrome.runtime.id
  );
}

// Izin "management" bersifat opsional: baru diminta saat kamu menyalakan pemeriksaan
// ekstensi lewat popup, dan bisa dicabut kapan saja. Fungsi ini mengecek apakah
// izinnya sedang aktif.
async function adaIzinManajemen() {
  try {
    return await chrome.permissions.contains({ permissions: ["management"] });
  } catch (e) {
    return false;
  }
}

// Daftar ekstensi tepercaya, disimpan sebagai [{ id, nama }].
// Bentuknya divalidasi: data rusak/non-array/entri bukan objek dibuang,
// supaya render dan pencocokan tidak gagal karena storage yang korup.
async function ambilEkstensiTepercaya() {
  let data;
  try {
    data = await chrome.storage.local.get("ekstensiTepercaya");
  } catch (e) {
    return [];
  }
  const mentah = data && Array.isArray(data.ekstensiTepercaya) ? data.ekstensiTepercaya : [];
  const bersih = [];
  for (const t of mentah) {
    if (!t || typeof t !== "object" || typeof t.id !== "string" || t.id === "") continue;
    if (bersih.some((b) => b.id === t.id)) continue;
    bersih.push({ id: t.id, nama: typeof t.nama === "string" && t.nama !== "" ? t.nama : t.id });
  }
  return bersih;
}

// Mengambil semua ekstensi yang mencurigakan (di luar yang tepercaya),
// termasuk yang sedang nonaktif.
async function ambilEkstensiBerisiko() {
  if (!chrome.management || typeof chrome.management.getAll !== "function") throw new Error("Izin management belum diberikan");
  const semua = await chrome.management.getAll();
  const tepercaya = await ambilEkstensiTepercaya();

  return (Array.isArray(semua) ? semua : [])
    .filter(bisaDiperiksa)
    .filter((info) => !tepercaya.some((t) => t.id === info.id))
    .map((info) => ({ info: info, ...periksaEkstensi(info) }))
    .filter((hasil) => hasil.alasan.length > 0);
}
