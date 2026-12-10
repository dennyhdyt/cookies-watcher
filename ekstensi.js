// ============================================================
// ekstensi.js
// Fungsi bersama untuk memeriksa ekstensi browser lain.
// Dipakai oleh background.js (lewat importScripts) dan popup.html
// (lewat tag <script>), supaya aturannya cukup ditulis satu kali.
// ============================================================

// Apakah pola alamat ini berarti "semua situs"?
function hostMencakupSemuaSitus(host) {
  return host.some(
    (h) =>
      h === "<all_urls>" ||
      h === "*://*/*" ||
      h === "http://*/*" ||
      h === "https://*/*"
  );
}

// Memeriksa izin satu ekstensi. Hasilnya:
//   alasan: daftar kalimat penjelasan (kosong = tidak ada yang perlu dicurigai)
//   tinggi: true kalau risikonya tinggi
function periksaEkstensi(info) {
  const izin = info.permissions || [];
  const host = (info.hostPermissions || []).filter((h) => typeof h === "string" && h.trim() !== "");
  const semuaSitus = hostMencakupSemuaSitus(host);
  const adaHost = host.length > 0;

  const alasan = [];
  let tinggi = false;

  // Cara ekstensi masuk ke browser. "sideload" = dipasang oleh program lain di komputer
  // (lewat berkas/registry, bukan dari toko resmi); "admin" = dipasang lewat kebijakan
  // sistem (Group Policy/registry di Windows); "development" = dimuat tanpa paket dalam
  // mode pengembang (Load unpacked, tidak melewati pemeriksaan toko resmi).
  if (info.installType === "sideload") {
    alasan.push(tr("e.sideload"));
    tinggi = true;
  } else if (info.installType === "admin") {
    alasan.push(tr("e.admin"));
    tinggi = true;
  } else if (info.installType === "development") {
    alasan.push(tr("e.development"));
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

  // Izin cookies tanpa host permission sama sekali tidak bisa membaca cookie situs mana pun.
  if (izin.includes("cookies")) {
    if (semuaSitus) {
      alasan.push(tr("e.semua"));
      tinggi = true;
    } else if (adaHost) {
      alasan.push(tr("e.tertentu"));
    }
  }

  if (izin.includes("webRequest") || izin.includes("webRequestBlocking")) {
    if (semuaSitus) {
      alasan.push(tr("e.lalulintas"));
      tinggi = true;
    } else if (adaHost) {
      alasan.push(tr("e.lalulintasTertentu"));
    }
  }

  if (izin.includes("scripting") && semuaSitus) {
    alasan.push(tr("e.scripting"));
    tinggi = true;
  }

  if ((izin.includes("declarativeNetRequest") || izin.includes("declarativeNetRequestWithHostAccess")) && semuaSitus) {
    alasan.push(tr("e.dnr"));
    tinggi = true;
  }

  return { alasan: alasan, tinggi: tinggi };
}

// Hanya ekstensi biasa yang aktif dan bukan ekstensi ini sendiri yang diperiksa.
function bisaDiperiksa(info) {
  return (
    info.type === "extension" &&
    info.enabled &&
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
async function ambilEkstensiTepercaya() {
  const data = await chrome.storage.local.get("ekstensiTepercaya");
  return data.ekstensiTepercaya || [];
}

// Mengambil semua ekstensi aktif yang mencurigakan (di luar yang tepercaya).
async function ambilEkstensiBerisiko() {
  if (!chrome.management || typeof chrome.management.getAll !== "function") throw new Error("Izin management belum diberikan");
  const semua = await chrome.management.getAll();
  const tepercaya = await ambilEkstensiTepercaya();

  return semua
    .filter(bisaDiperiksa)
    .filter((info) => !tepercaya.some((t) => t.id === info.id))
    .map((info) => ({ info: info, ...periksaEkstensi(info) }))
    .filter((hasil) => hasil.alasan.length > 0);
}
