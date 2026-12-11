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
    if (typeof AKHIRAN_PUBLIK !== "undefined" && AKHIRAN_PUBLIK.has(sisa)) return true;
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

// ---------- Snapshot dan pembanding perubahan izin (murni) ----------

// Daftar izin berbahaya yang kenaikannya pada ekstensi lama wajib diperingatkan.
const IZIN_BERBAHAYA = [
  "cookies",
  "scripting",
  "userScripts",
  "tabCapture",
  "desktopCapture",
  "clipboardRead",
  "history",
  "downloads",
  "management",
  "debugger",
  "proxy",
  "webRequest",
  "webRequestBlocking",
  "nativeMessaging",
  "declarativeNetRequest",
  "declarativeNetRequestWithHostAccess",
];

const IZIN_SELALU_TINGGI = [
  "debugger",
  "proxy",
  "userScripts",
  "tabCapture",
  "desktopCapture",
];

const IZIN_TINGGI_HOST_LUAS = [
  "cookies",
  "scripting",
  "webRequest",
  "webRequestBlocking",
  "declarativeNetRequest",
  "declarativeNetRequestWithHostAccess",
];

// Mengurai pola host permission menjadi { skema, host, jalur }, atau null bila tidak sah.
function uraikanPolaHost(pola) {
  if (typeof pola !== "string") return null;
  const p = pola.trim().toLowerCase();
  if (!p) return null;
  if (p === "<all_urls>") return { skema: "all", host: "*", jalur: "/*" };
  const cocok = p.match(/^(\*|https?|ftp|file|ws|wss):\/\/([^/]+)(\/.*)?$/);
  if (!cocok) return null;
  const host = cocok[2].replace(/:\d+$/, "");
  if (!host) return null;
  return { skema: cocok[1], host: host, jalur: cocok[3] || "/*" };
}

function hostPolaTercakup(hostLama, hostBaru) {
  if (hostLama === "*" || hostLama === hostBaru) return true;
  if (!hostLama.startsWith("*.") || hostBaru === "*") return false;
  const dasarLama = hostLama.slice(2);
  const dasarBaru = hostBaru.startsWith("*.") ? hostBaru.slice(2) : hostBaru;
  return dasarBaru === dasarLama || dasarBaru.endsWith("." + dasarLama);
}

function jalurPolaTercakup(jalurLama, jalurBaru) {
  if (jalurLama === "/*" || jalurLama === jalurBaru) return true;
  if (!jalurLama.endsWith("*")) return false;
  return jalurBaru.startsWith(jalurLama.slice(0, -1));
}

// Memeriksa apakah jangkauan polaBaru sudah tercakup oleh daftar pola host lama.
// Penyempitan izin (misal dari <all_urls> ke satu situs) dianggap sudah tercakup.
function polaHostTercakup(polaBaru, daftarPolaLama) {
  if (!Array.isArray(daftarPolaLama) || daftarPolaLama.length === 0) return false;
  const normBaru = typeof polaBaru === "string" ? polaBaru.trim().toLowerCase() : "";
  if (!normBaru) return true;
  if (daftarPolaLama.some((p) => typeof p === "string" && p.trim().toLowerCase() === normBaru)) return true;
  const baru = uraikanPolaHost(normBaru);
  if (!baru) return false;
  const lamaUrai = daftarPolaLama.map(uraikanPolaHost).filter(Boolean);
  const skemaTercakup = (skema) =>
    lamaUrai.some((l) => {
      const cocokSkema =
        l.skema === "all" ||
        l.skema === skema ||
        (l.skema === "*" && (skema === "http" || skema === "https"));
      return cocokSkema && hostPolaTercakup(l.host, baru.host) && jalurPolaTercakup(l.jalur, baru.jalur);
    });
  if (baru.skema === "all") {
    return lamaUrai.some(
      (l) => l.skema === "all" && hostPolaTercakup(l.host, baru.host) && jalurPolaTercakup(l.jalur, baru.jalur)
    );
  }
  if (baru.skema === "*") {
    return skemaTercakup("http") && skemaTercakup("https");
  }
  return skemaTercakup(baru.skema);
}

function polaHostMenargetDaftar(pola, daftarSitus) {
  const sumber = Array.isArray(daftarSitus)
    ? daftarSitus
    : typeof SITUS_BAWAAN !== "undefined" && Array.isArray(SITUS_BAWAAN)
    ? SITUS_BAWAAN
    : [];
  if (sumber.length === 0) return false;
  const host = hostDariPola(pola);
  if (!host || host === "*" || polaHostSangatLebar(pola)) return false;
  const berWildcard = host.startsWith("*.");
  const dasar = berWildcard ? host.slice(2) : host;
  return sumber.some((s) => {
    if (typeof s !== "string") return false;
    const situs = s.trim().toLowerCase().replace(/^\./, "").replace(/\.+$/, "");
    if (!situs) return false;
    return dasar === situs || dasar.endsWith("." + situs) || (berWildcard && situs.endsWith("." + dasar));
  });
}

// Mengelompokkan risiko sebuah pola host: "semua", "lebar", "target", atau null.
function jenisRisikoHost(pola, daftarSitus) {
  const host = hostDariPola(pola);
  if (!host) return null;
  if (host === "*") return "semua";
  if (polaHostSangatLebar(pola)) return "lebar";
  if (polaHostMenargetDaftar(pola, daftarSitus)) return "target";
  return null;
}

function idEkstensiAman(id) {
  if (typeof id !== "string") return "";
  const bersih = id.trim();
  if (!bersih || bersih === "__proto__" || bersih === "constructor" || bersih === "prototype") return "";
  return bersih;
}

// Mengambil sidik izin murni dari satu ExtensionInfo (permissions, hostPermissions,
// installType, enabled). Mengembalikan null bila masukannya bukan objek yang sah.
function sidikIzinEkstensi(info) {
  if (!info || typeof info !== "object" || Array.isArray(info)) return null;
  const izin = [];
  for (const item of Array.isArray(info.permissions) ? info.permissions : []) {
    if (typeof item !== "string") continue;
    const bersih = item.trim();
    if (bersih && !izin.includes(bersih)) izin.push(bersih);
  }
  izin.sort();

  const host = [];
  for (const item of Array.isArray(info.hostPermissions) ? info.hostPermissions : []) {
    if (typeof item !== "string") continue;
    const bersih = item.trim().toLowerCase();
    if (bersih && !host.includes(bersih)) host.push(bersih);
  }
  host.sort();

  const jenisMentah = typeof info.installType === "string" ? info.installType.trim() : "";
  const installType = jenisMentah !== "" ? jenisMentah : "normal";
  const enabled = info.enabled !== false;

  return {
    permissions: izin,
    hostPermissions: host,
    installType: installType,
    enabled: enabled,
  };
}

// Membuat peta snapshot { [id]: sidik } dari daftar ExtensionInfo tanpa memanggil API Chrome.
// idAbaikan opsional untuk mengecualikan id ekstensi ini sendiri.
function buatSnapshotIzin(daftarInfo, idAbaikan) {
  const hasil = {};
  if (!Array.isArray(daftarInfo)) return hasil;
  const abaikan = typeof idAbaikan === "string" ? idAbaikan.trim() : "";
  for (const info of daftarInfo) {
    if (!info || typeof info !== "object" || Array.isArray(info)) continue;
    if (info.type !== undefined && info.type !== "extension") continue;
    const id = idEkstensiAman(info.id);
    if (!id || (abaikan && id === abaikan)) continue;
    const sidik = sidikIzinEkstensi(info);
    if (sidik) hasil[id] = sidik;
  }
  return hasil;
}

// Membersihkan peta snapshot izin mentah (misal dari penyimpanan) agar entri rusak terbuang.
function rapikanSnapshotIzin(mentah) {
  const hasil = {};
  if (!mentah || typeof mentah !== "object" || Array.isArray(mentah)) return hasil;
  for (const kunci of Object.keys(mentah)) {
    const id = idEkstensiAman(kunci);
    if (!id) continue;
    const entri = mentah[kunci];
    if (!entri || typeof entri !== "object" || Array.isArray(entri)) continue;
    if (entri.type !== undefined && entri.type !== "extension") continue;
    const sidik = sidikIzinEkstensi(entri);
    if (sidik) hasil[id] = sidik;
  }
  return hasil;
}

// Membandingkan sidik izin lama vs baru untuk satu ekstensi.
// Hanya melaporkan kenaikan risiko; penurunan izin atau ekstensi tanpa snapshot lama diabaikan.
function bandingkanSidikIzin(lama, baru, daftarSitus) {
  const kosong = {
    naik: false,
    tinggi: false,
    alasan: [],
    izinBaru: [],
    hostBaru: [],
    installTypeBaru: null,
  };
  const sLama = sidikIzinEkstensi(lama);
  const sBaru = sidikIzinEkstensi(baru);
  if (!sLama || !sBaru) return kosong;

  const adaTr = typeof tr === "function";
  const alasan = [];
  let tinggi = false;

  const izinBaru = sBaru.permissions.filter(
    (i) => IZIN_BERBAHAYA.includes(i) && !sLama.permissions.includes(i)
  );

  const baruSemuaAtauLebar = hostMencakupSemuaSitus(sBaru.hostPermissions);
  const baruTargetTerpantau =
    !baruSemuaAtauLebar && sBaru.hostPermissions.some((h) => polaHostMenargetDaftar(h, daftarSitus));
  const baruHostLuas = baruSemuaAtauLebar || baruTargetTerpantau;

  if (izinBaru.length > 0) {
    const daftarTeks = izinBaru.join(", ");
    alasan.push(adaTr ? tr("e.izinBaru", { n: daftarTeks }) : "e.izinBaru");
    if (izinBaru.some((i) => IZIN_SELALU_TINGGI.includes(i))) tinggi = true;
    if (baruHostLuas && izinBaru.some((i) => IZIN_TINGGI_HOST_LUAS.includes(i))) tinggi = true;
  }

  const hostSemuaBaru = [];
  const hostLebarBaru = [];
  const hostTargetBaru = [];
  const hostBaru = [];

  for (const h of sBaru.hostPermissions) {
    if (polaHostTercakup(h, sLama.hostPermissions)) continue;
    const jenis = jenisRisikoHost(h, daftarSitus);
    if (jenis === "semua") {
      hostSemuaBaru.push(h);
      hostBaru.push(h);
    } else if (jenis === "lebar") {
      hostLebarBaru.push(h);
      hostBaru.push(h);
    } else if (jenis === "target") {
      hostTargetBaru.push(h);
      hostBaru.push(h);
    }
  }

  if (hostSemuaBaru.length > 0) {
    const teksSemua = hostSemuaBaru.join(", ");
    alasan.push(adaTr ? tr("e.hostSemuaBaru", { n: teksSemua }) : "e.hostSemuaBaru");
    tinggi = true;
  }
  if (hostLebarBaru.length > 0) {
    const teksLebar = hostLebarBaru.join(", ");
    alasan.push(adaTr ? tr("e.hostLebarBaru", { n: teksLebar }) : "e.hostLebarBaru");
    tinggi = true;
  }
  if (hostTargetBaru.length > 0) {
    const teksTarget = hostTargetBaru.join(", ");
    alasan.push(adaTr ? tr("e.hostTargetBaru", { n: teksTarget }) : "e.hostTargetBaru");
    if (
      sBaru.permissions.some(
        (i) =>
          IZIN_TINGGI_HOST_LUAS.includes(i) ||
          i === "declarativeNetRequest" ||
          i === "declarativeNetRequestWithHostAccess"
      )
    ) {
      tinggi = true;
    }
  }

  // Ekstensi berisiko yang diaktifkan lagi adalah kenaikan risiko nyata,
  // walau izinnya tidak berubah. Dinilai murni dari sidik (tanpa tr/periksaEkstensi
  // yang butuh bahasa), sejajar aturan periksaEkstensi.
  if (!sLama.enabled && sBaru.enabled) {
    const butuhHost = ["cookies", "scripting", "webRequest", "webRequestBlocking", "declarativeNetRequest", "declarativeNetRequestWithHostAccess"];
    const adaHostBaru = sBaru.hostPermissions.length > 0;
    const berisiko =
      sBaru.installType !== "normal" ||
      baruHostLuas ||
      sBaru.permissions.some((i) => IZIN_BERBAHAYA.includes(i) && (!butuhHost.includes(i) || adaHostBaru));
    if (berisiko) {
      alasan.push(adaTr ? tr("e.aktifLagi") : "e.aktifLagi");
      if (
        sBaru.installType === "sideload" || sBaru.installType === "admin" ||
        sBaru.permissions.some((i) => IZIN_SELALU_TINGGI.includes(i)) ||
        (baruHostLuas && sBaru.permissions.some((i) => IZIN_TINGGI_HOST_LUAS.includes(i) || i === "cookies"))
      ) tinggi = true;
    }
  }

  let installTypeBaru = null;
  if (sBaru.installType !== "normal" && sBaru.installType !== sLama.installType) {
    installTypeBaru = sBaru.installType;
    alasan.push(adaTr ? tr("e.installBerubah", { n: sBaru.installType }) : "e.installBerubah");
    if (sBaru.installType === "sideload" || sBaru.installType === "admin") {
      tinggi = true;
    }
  }

  return {
    naik: alasan.length > 0,
    tinggi: alasan.length > 0 ? tinggi : false,
    alasan: alasan,
    izinBaru: izinBaru,
    hostBaru: hostBaru,
    installTypeBaru: installTypeBaru,
  };
}

// Membandingkan peta snapshot lama dengan kondisi baru (daftar ExtensionInfo atau peta snapshot),
// lalu mengembalikan daftar ekstensi yang mengalami kenaikan risiko saja.
// Ekstensi baru yang belum punya snapshot lama dilewati (sudah ditangani jalur pemasangan).
function bandingkanSnapshotIzin(snapshotLama, snapshotBaru, opsi) {
  const petaLama = rapikanSnapshotIzin(snapshotLama);
  if (Object.keys(petaLama).length === 0 || !snapshotBaru || typeof snapshotBaru !== "object") return [];

  const situsDipantau = Array.isArray(opsi)
    ? opsi
    : opsi && typeof opsi === "object" && Array.isArray(opsi.situsDipantau)
    ? opsi.situsDipantau
    : undefined;
  const abaikan =
    opsi && typeof opsi === "object" && typeof opsi.idAbaikan === "string" ? opsi.idAbaikan.trim() : "";
  const idTepercaya = new Set();
  if (opsi && typeof opsi === "object" && Array.isArray(opsi.tepercaya)) {
    for (const t of opsi.tepercaya) {
      const idT = typeof t === "string" ? idEkstensiAman(t) : t && typeof t === "object" ? idEkstensiAman(t.id) : "";
      if (idT) idTepercaya.add(idT);
    }
  }

  const kandidat = [];
  const sudah = new Set();
  if (Array.isArray(snapshotBaru)) {
    for (const info of snapshotBaru) {
      if (!info || typeof info !== "object" || Array.isArray(info)) continue;
      if (info.type !== undefined && info.type !== "extension") continue;
      const id = idEkstensiAman(info.id);
      if (!id || sudah.has(id) || (abaikan && id === abaikan) || idTepercaya.has(id)) continue;
      const sidik = sidikIzinEkstensi(info);
      if (!sidik) continue;
      sudah.add(id);
      const nama = typeof info.name === "string" && info.name.trim() !== "" ? info.name.trim() : id;
      kandidat.push({ id: id, nama: nama, sidik: sidik });
    }
  } else {
    for (const kunci of Object.keys(snapshotBaru)) {
      const id = idEkstensiAman(kunci);
      if (!id || sudah.has(id) || (abaikan && id === abaikan) || idTepercaya.has(id)) continue;
      const entri = snapshotBaru[kunci];
      if (!entri || typeof entri !== "object" || Array.isArray(entri)) continue;
      if (entri.type !== undefined && entri.type !== "extension") continue;
      const sidik = sidikIzinEkstensi(entri);
      if (!sidik) continue;
      sudah.add(id);
      const nama =
        typeof entri.name === "string" && entri.name.trim() !== ""
          ? entri.name.trim()
          : typeof entri.nama === "string" && entri.nama.trim() !== ""
          ? entri.nama.trim()
          : id;
      kandidat.push({ id: id, nama: nama, sidik: sidik });
    }
  }

  const kenaikan = [];
  for (const item of kandidat) {
    if (!Object.prototype.hasOwnProperty.call(petaLama, item.id)) continue;
    const hasil = bandingkanSidikIzin(petaLama[item.id], item.sidik, situsDipantau);
    if (!hasil.naik) continue;
    kenaikan.push({
      id: item.id,
      nama: item.nama,
      tinggi: hasil.tinggi,
      alasan: hasil.alasan,
      izinBaru: hasil.izinBaru,
      hostBaru: hasil.hostBaru,
      installTypeBaru: hasil.installTypeBaru,
      sidik: item.sidik,
    });
  }
  return kenaikan;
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
