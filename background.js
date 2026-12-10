// ============================================================
// background.js
// Berjalan di latar belakang. Tugasnya: memantau setiap perubahan
// cookies, memantau ekstensi baru, dan membersihkan cookie login.
// ============================================================

// Memuat data dan fungsi bersama (lihat umum.js dan ekstensi.js).
importScripts("bahasa.js", "umum.js", "ekstensi.js");
muatBahasa();

// ---------- Fungsi bantu ----------

// Lencana angka merah di ikon toolbar = jumlah peringatan yang belum dibersihkan.
async function perbaruiLencana() {
  try {
    const data = await chrome.storage.local.get("peringatan");
    const jumlah = (Array.isArray(data.peringatan) ? data.peringatan.filter((x) => x && typeof x === "object") : []).length;
    await chrome.action.setBadgeText({ text: jumlah === 0 ? "" : jumlah > 99 ? "99+" : String(jumlah) });
    await chrome.action.setBadgeBackgroundColor({ color: "#d93025" });
  } catch (e) {
    // Lencana hanya tampilan; kalau gagal, peringatan tetap tersimpan.
  }
}
// Lencana tidak bertahan setelah browser ditutup, jadi dipasang lagi tiap ekstensi mulai.
perbaruiLencana();

// Mencatat waktu terakhir ada perubahan cookie, sebagai bukti bahwa pemantauan hidup.
// Ditulis paling sering sekali per menit supaya tidak membebani penyimpanan.
let terakhirCatatDilihat = 0;
async function catatCookieDilihat() {
  const sekarang = Date.now();
  if (sekarang - terakhirCatatDilihat < 60000) return;
  terakhirCatatDilihat = sekarang;
  try {
    await chrome.storage.local.set({ cookieTerakhirDilihat: sekarang });
  } catch (e) {
    // Abaikan.
  }
}

// Batas laju: paling banyak 5 notifikasi per jam per jenis (sesi, domain-mirip, ekstensi).
// Jatah dipisah per jenis supaya banjir cookie tidak menelan notifikasi ekstensi dan sebaliknya.
// Kalau penyimpanan sesi gagal, dipakai penghitung memori cadangan dengan batas yang sama
// (bukan lolos tak terbatas, namun peringatan awal tetap tersampaikan).
const BATAS_NOTIFIKASI_PER_JAM = 5;
const cadanganNotifJam = Object.create(null);

function ambilJatahNotif(peta, jenis, sekarang) {
  const kunci = typeof jenis === "string" && jenis ? jenis : "umum";
  const lama = Object.prototype.hasOwnProperty.call(peta, kunci) ? peta[kunci] : null;
  let waktu = [];
  if (lama && Array.isArray(lama.waktu)) waktu = lama.waktu.filter((t) => typeof t === "number");
  else if (lama && typeof lama.mulai === "number" && typeof lama.jumlah === "number") {
    waktu = Array.from({ length: Math.min(lama.jumlah, BATAS_NOTIFIKASI_PER_JAM) }, () => lama.mulai);
  }
  waktu = waktu.filter((t) => t <= sekarang && sekarang - t < 3600000);
  if (waktu.length >= BATAS_NOTIFIKASI_PER_JAM) {
    peta[kunci] = { waktu: waktu };
    return false;
  }
  waktu.push(sekarang);
  peta[kunci] = { waktu: waktu };
  return true;
}

// Dikunci supaya banyak peristiwa yang datang bersamaan tidak sama-sama lolos hitungan.
function bolehNotifikasi(jenis) {
  return navigator.locks.request("notifikasi", async () => {
    const sekarang = Date.now();
    const kunci = typeof jenis === "string" && jenis ? jenis : "umum";
    try {
      if (!chrome.storage.session) throw new Error("storage.session tidak tersedia");
      const data = await chrome.storage.session.get("notifJam");
      const mentah =
        data && data.notifJam && typeof data.notifJam === "object" && !Array.isArray(data.notifJam)
          ? data.notifJam
          : {};
      const peta = Object.assign(Object.create(null), mentah);
      const boleh = ambilJatahNotif(peta, kunci, sekarang);
      const simpan = {};
      for (const k of Object.keys(peta)) {
        if (peta[k] && Array.isArray(peta[k].waktu)) simpan[k] = peta[k];
      }
      await chrome.storage.session.set({ notifJam: simpan });
      cadanganNotifJam[kunci] = peta[kunci];
      return boleh;
    } catch (e) {
      // Penyimpanan sesi gagal: pakai penghitung memori cadangan dengan batas 5/jam/jenis yang sama.
      return ambilJatahNotif(cadanganNotifJam, kunci, sekarang);
    }
  });
}

async function kirimNotifikasi(judul, pesan, jenis) {
  if (!(await bolehNotifikasi(jenis))) return;
  try {
    await chrome.notifications.create({
      type: "basic",
      iconUrl: "icon128.png",
      title: judul,
      message: pesan,
    });
  } catch (e) {
    // Gagal kirim tidak mengonsumsi jatah: kembalikan satu slot terakhir jenis ini.
    try {
      await navigator.locks.request("notifikasi", async () => {
        const kunci = typeof jenis === "string" && jenis ? jenis : "umum";
        const potong = (catatan) => {
          if (catatan && Array.isArray(catatan.waktu) && catatan.waktu.length) catatan.waktu.pop();
        };
        potong(cadanganNotifJam[kunci]);
        if (chrome.storage.session) {
          const data = await chrome.storage.session.get("notifJam");
          const peta = data && data.notifJam && typeof data.notifJam === "object" ? data.notifJam : {};
          potong(peta[kunci]);
          await chrome.storage.session.set({ notifJam: peta });
        }
      });
    } catch (e2) {}
  }
}

// Cache pengaturan baca-saja untuk mengurangi pembacaan storage.local di setiap event cookies.onChanged.
// Diinvalidasi lewat storage.onChanged setiap kali kunci terkait berubah di area "local".
const KUNCI_CACHE_PANTAU = ["daftarPutih", "pengaturanSitus", "hapusSaatTabTutup", "hapusSaatBuka", "bahasa"];
let cachePengaturan = null;
let muatCacheBerjalan = null;
let versiCache = 0;

function kosongkanCachePengaturan() {
  versiCache++;
  cachePengaturan = null;
  muatCacheBerjalan = null;
}

async function ambilPengaturanPantau() {
  if (cachePengaturan) return cachePengaturan;
  if (muatCacheBerjalan) return muatCacheBerjalan;
  const versiAwal = versiCache;
  const janji = (async () => {
    const [daftarPutih, dipantau, pengaturanNama] = await Promise.all([
      ambilDaftarPutih(),
      ambilSitusDipantau(),
      ambilPengaturanNama(),
      muatBahasa(),
    ]);
    const hasil = {
      daftarPutih: daftarPutih,
      dipantau: dipantau,
      pengaturanNama: pengaturanNama,
    };
    // Hanya simpan ke cache kalau tidak ada perubahan storage selama pembacaan berlangsung.
    if (versiCache === versiAwal) cachePengaturan = hasil;
    if (muatCacheBerjalan === janji) muatCacheBerjalan = null;
    return hasil;
  })();
  muatCacheBerjalan = janji;
  try {
    return await janji;
  } catch (e) {
    if (muatCacheBerjalan === janji) muatCacheBerjalan = null;
    throw e;
  }
}

// Cek apakah domain ada di daftar putih (situs yang kamu percaya).
async function dalamDaftarPutih(domain) {
  return cocokSalahSatu(domain, await ambilDaftarPutih());
}

// Cek apakah ada tab yang sedang membuka situs tersebut.
async function adaTabTerbuka(situs, storeId) {
  const semuaTab = await chrome.tabs.query({});
  return semuaTab.some((tab) => {
    if (storeId === "0" && tab.incognito) return false;
    if (storeId === "1" && tab.incognito === false) return false;
    if (tab.cookieStoreId && storeId && String(tab.cookieStoreId) !== String(storeId)) return false;
    return [tab.url, tab.pendingUrl].some((alamat) => {
      try {
        return cocokDomain(new URL(alamat).hostname, situs);
      } catch (e) {
        return false;
      }
    });
  });
}

// ---------- Menyimpan peringatan ----------

// Beberapa cookie bisa berubah hampir bersamaan, dan popup juga menulis daftar ini.
// Kunci "peringatan" membuat semua penulisan (latar belakang dan popup) antre satu per satu.
function tambahPeringatan(peringatan) {
  return navigator.locks.request("peringatan", () => catatPeringatan(peringatan));
}

// Situs tingkat atas dari kunci partisi (cookie CHIPS), atau "" kalau cookie tidak dipartisi.
// Peringatan lama (tanpa partitionKey) sama dengan cookie tidak dipartisi.
function situsPartisi(p) {
  return p && p.partitionKey && typeof p.partitionKey.topLevelSite === "string" ? p.partitionKey.topLevelSite : "";
}

// Merapikan partitionKey bawaan Chrome ({ topLevelSite, hasCrossSiteAncestor }) sebelum disimpan.
// Mengembalikan null kalau cookie tidak dipartisi, supaya tidak ada field kosong di peringatan.
function rapikanPartitionKey(kunci) {
  if (!kunci || typeof kunci !== "object" || typeof kunci.topLevelSite !== "string" || !kunci.topLevelSite.trim()) return null;
  const hasil = { topLevelSite: pangkasTeks(kunci.topLevelSite, 2048) };
  if (typeof kunci.hasCrossSiteAncestor === "boolean") hasil.hasCrossSiteAncestor = kunci.hasCrossSiteAncestor;
  return hasil;
}

// Mengembalikan true kalau peringatan baru dicatat, false kalau sudah ada.
async function catatPeringatan(peringatan) {
  const data = await chrome.storage.local.get("peringatan");
  const daftar = (Array.isArray(data.peringatan) ? data.peringatan : []).filter((x) => x && typeof x === "object" && !Array.isArray(x));

  // Cookie sesi yang sama dari situs yang sama tidak dicatat ulang dalam 10 menit.
  // Cookie dipartisi dan tidak dipartisi dengan nama yang sama adalah dua cookie berbeda.
  if (peringatan.jenis === "sesi") {
    const baruSaja = daftar.some(
      (p) =>
        p.jenis === "sesi" &&
        p.situs === peringatan.situs &&
        p.nama === peringatan.nama &&
        situsPartisi(p) === situsPartisi(peringatan) &&
        typeof p.waktu === "number" && peringatan.waktu - p.waktu >= 0 && peringatan.waktu - p.waktu < 10 * 60 * 1000
    );
    if (baruSaja) return false;
  }

  // Satu situs tiruan cukup satu peringatan, walau cookie-nya banyak dan subdomainnya berganti-ganti.
  if (peringatan.jenis === "domain-mirip") {
    const sudahAda = daftar.some(
      (p) => p.jenis === "domain-mirip" && bersihkanDomain(p.domain) === bersihkanDomain(peringatan.domain) && (p.ditiru || null) === (peringatan.ditiru || null)
    );
    if (sudahAda) return false;
  }

  // Satu ekstensi berisiko cukup satu peringatan per id ekstensi selama alasan & tingkat risikonya sama.
  // Kalau izin/host permission berubah saat ekstensi diperbarui atau diaktifkan ulang (mis. risiko naik
  // dari sedang ke tinggi), perbarui catatan peringatan dan izinkan notifikasi baru.
  if (peringatan.jenis === "ekstensi") {
    const idxLama = daftar.findIndex((p) => p.jenis === "ekstensi" && p.idEkstensi === peringatan.idEkstensi);
    if (idxLama >= 0) {
      const lama = daftar[idxLama];
      if (lama.alasan === peringatan.alasan && !!lama.tinggi === !!peringatan.tinggi) return false;
      daftar.splice(idxLama, 1);
    }
  }

  daftar.unshift(peringatan);

  // Simpan maksimal 50 peringatan, dan paling banyak 20 di antaranya domain mirip,
  // supaya banjir domain tiruan tidak mendorong keluar peringatan cookie sesi.
  let jumlahMirip = 0;
  const dipangkas = daftar.filter((p) => p.jenis !== "domain-mirip" || ++jumlahMirip <= 20).slice(0, 50);
  await chrome.storage.local.set({ peringatan: dipangkas });
  await perbaruiLencana();
  return true;
}

// Peringatan jenis "sesi": cookie sesi berubah padahal situsnya tidak dibuka.
async function simpanPeringatan(cookie, situs) {
  await muatBahasa();
  const peringatan = {
    jenis: "sesi",
    waktu: Date.now(),
    situs: situs,
    domain: pangkasTeks(cookie.domain, 2048),
    nama: pangkasTeks(cookie.name, 2048),
    path: pangkasTeks(cookie.path, 4096),
    secure: cookie.secure,
    storeId: pangkasTeks(cookie.storeId, 200),
    alasan: tr("b.sesi.alasan", { s: situs }),
  };
  // Cookie dipartisi (CHIPS): simpan kuncinya supaya tombol hapus bisa menargetkan cookie yang tepat.
  const kunciPartisi = rapikanPartitionKey(cookie.partitionKey);
  if (kunciPartisi) peringatan.partitionKey = kunciPartisi;
  const baru = await tambahPeringatan(peringatan);

  if (baru) {
    await kirimNotifikasi(
      tr("b.sesi.judul", { s: bersihkanTeksNotifikasi(situs, 80) }),
      tr("b.sesi.isi", { n: kutipNotifikasi(cookie.name) }),
      "sesi"
    );
  }
}

// Peringatan jenis "domain-mirip": domain yang meniru situs yang dipantau.
async function simpanPeringatanDomain(cookie, mirip) {
  await muatBahasa();
  const domain = bersihkanDomain(cookie.domain);
  const peringatanDom = {
    jenis: "domain-mirip",
    waktu: Date.now(),
    situs: domain,
    ditiru: mirip.ditiru,
    domain: pangkasTeks(cookie.domain, 2048),
    nama: pangkasTeks(cookie.name, 2048),
    path: pangkasTeks(cookie.path, 4096),
    secure: cookie.secure,
    storeId: pangkasTeks(cookie.storeId, 200),
    alasan: tr("b.dom.alasan", { a: mirip.alasan }),
  };
  const kunciPartisiDom = rapikanPartitionKey(cookie.partitionKey);
  if (kunciPartisiDom) peringatanDom.partitionKey = kunciPartisiDom;
  const baru = await tambahPeringatan(peringatanDom);

  if (baru) {
    await kirimNotifikasi(
      tr("p.domCuriga", { d: bersihkanTeksNotifikasi(domain, 80) }),
      tr("b.dom.isi", { a: mirip.alasan }),
      "domain-mirip"
    );
  }
}

// ---------- Pemantauan cookies ----------

// Apakah cookie ini dipartisi (CHIPS) di bawah situs tingkat atas yang berbeda (embed pihak ketiga)?
// Cookie embed lintas situs terisolasi pada situs penyemat dan tidak dipakai sebagai sesi utama situs ini.
function partisiLintasSitus(cookie, situs) {
  const kunci = cookie && cookie.partitionKey;
  if (!kunci) return false;
  if (typeof kunci === "object" && kunci.hasCrossSiteAncestor === true) return true;
  const asal = typeof kunci === "string" ? kunci : typeof kunci.topLevelSite === "string" ? kunci.topLevelSite : "";
  if (!asal) return false;
  try {
    const host = new URL(asal).hostname;
    return !!host && !cocokDomain(host, situs);
  } catch (e) {
    return !cocokDomain(asal, situs);
  }
}

// Ini bagian utama: dipanggil setiap kali ada cookie yang berubah di browser.
async function tanganiPerubahanCookie(info) {
  try {
    catatCookieDilihat();

    // Kita hanya peduli saat cookie dibuat/diperbarui, bukan dihapus.
    if (!info || info.removed || !info.cookie) return;

    const cookie = info.cookie;
    const { daftarPutih, dipantau, pengaturanNama } = await ambilPengaturanPantau();

    // Situs yang sudah kamu percaya (daftar putih) selalu dilewati.
    if (cocokSalahSatu(cookie.domain, daftarPutih)) return;

    // Pemeriksaan A: apakah domain ini meniru situs yang dipantau?
    const mirip = periksaDomainMirip(cookie.domain, dipantau);
    if (mirip) {
      await simpanPeringatanDomain(cookie, mirip);
      return;
    }

    // Pemeriksaan B: apakah ini cookie sesi dari situs yang dipantau?
    const situs = dipantau.find((s) => cocokDomain(cookie.domain, s));
    if (!situs) return;

    const namaSesi = namaSesiUntuk(situs, pengaturanNama);
    if (!namaSesi.includes(cookie.name.toLowerCase())) return;

    // Cookie dipartisi dari embed lintas situs (CHIPS) berubah tanpa interaksi pengguna di situs tersebut
    // dan tidak memengaruhi sesi halaman utama, sehingga diredam agar tidak memicu peringatan palsu.
    if (partisiLintasSitus(cookie, situs)) return;

    // Kalau kamu sedang membuka situs itu, perubahan cookie wajar (misalnya login).
    if (await adaTabTerbuka(situs, cookie.storeId)) return;

    // Selain itu: mencurigakan! Catat dan beri peringatan.
    await simpanPeringatan(cookie, situs);
  } catch (e) {
    // Tangkap galat supaya tidak membuang event berikutnya atau menjadi unhandled rejection.
  }
}

chrome.cookies.onChanged.addListener(tanganiPerubahanCookie);

// ---------- Pemantauan ekstensi lain ----------

// Dipanggil saat ada ekstensi baru dipasang atau diaktifkan.
// Kalau ekstensi itu berisiko, catat ke daftar peringatan (jenis "ekstensi") dan kirim notifikasi.
async function periksaEkstensiBaru(info) {
  try {
    if (!bisaDiperiksa(info)) return;

    const tepercaya = await ambilEkstensiTepercaya();
    if (tepercaya.some((t) => t.id === info.id)) return;

    await muatBahasa();
    const hasil = periksaEkstensi(info);
    if (hasil.alasan.length === 0) return;

    const nama = pangkasTeks(info.name || info.id, 200);
    const alasanTeks = hasil.alasan.join("; ");
    const baru = await tambahPeringatan({
      jenis: "ekstensi",
      waktu: Date.now(),
      idEkstensi: pangkasTeks(info.id, 100),
      nama: nama,
      tinggi: hasil.tinggi,
      alasan: alasanTeks,
    });

    if (baru) {
      await kirimNotifikasi(
        hasil.tinggi ? tr("b.ext.tinggi") : tr("b.ext.sedang"),
        tr("b.ext.isi", { n: kutipNotifikasi(info.name || info.id), a: alasanTeks }),
        "ekstensi"
      );
    }
  } catch (e) {
    // Tangkap galat supaya pendengar ekstensi tidak menjadi unhandled rejection.
  }
}

// Izin "management" bersifat opsional. Kalau belum diberikan, chrome.management
// tidak ada, jadi pendengarnya hanya dipasang kalau tersedia. Fungsi ini aman
// dipanggil berulang kali (pendengar yang sama tidak terpasang dua kali).
function pasangSatuPendengar(event, fn) {
  if (!event || typeof event.addListener !== "function") return;
  if (typeof event.hasListener === "function" && event.hasListener(fn)) return;
  event.addListener(fn);
}

function pasangPendengarEkstensi() {
  if (!chrome.management) return;
  pasangSatuPendengar(chrome.management.onInstalled, periksaEkstensiBaru);
  pasangSatuPendengar(chrome.management.onEnabled, periksaEkstensiBaru);
}

pasangPendengarEkstensi();

// Saat izinnya baru saja diberikan lewat popup, langsung pasang pendengarnya.
chrome.permissions.onAdded.addListener((izin) => {
  if ((izin.permissions || []).includes("management")) pasangPendengarEkstensi();
});

// ---------- Bersihkan cookie login saat browser dibuka ----------
//
// Ada dua pemicu, karena browser sering tetap berjalan di latar belakang setelah jendela
// terakhir ditutup (Chrome/Edge "lanjutkan menjalankan aplikasi latar belakang", Startup boost).
// Dalam kasus itu "browser mulai" tidak pernah terjadi, tetapi jendela baru tetap dibuat.
//   1. onStartup: prosesnya benar-benar mulai dari awal.
//   2. Semua jendela ditutup (onRemoved) lalu ada jendela baru (onCreated).
// Keduanya bisa terjadi berurutan, jadi pembersihan otomatis dibatasi satu kali per 20 detik.

async function jalankanBersihOtomatis(sumber) {
  return navigator.locks.request("bersihOtomatis", async () => {
    try {
      let penandaJendela = null;
      if (sumber === "jendela") {
        const data = await chrome.storage.local.get("jendelaTertutup");
        penandaJendela = data.jendelaTertutup || null;
        if (!penandaJendela) return false;
      }
      if ((await ambilHapusSaatBuka()).length === 0) {
        if (penandaJendela) await chrome.storage.local.remove("jendelaTertutup");
        return false;
      }
      if (chrome.storage.session) {
        try {
          const sesi = await chrome.storage.session.get("bersihOtomatisTerakhir");
          if (sesi.bersihOtomatisTerakhir && Date.now() - sesi.bersihOtomatisTerakhir < 20000) {
            if (penandaJendela) await chrome.storage.local.remove("jendelaTertutup");
            return false;
          }
        } catch (e) {
          // Lanjut membersihkan walau storage sesi gagal dibaca.
        }
      }
      await bersihkanCookieTerpilih(sumber);
      // Penanda dan throttle baru dicatat setelah pembersihan benar-benar berhasil.
      if (chrome.storage.session) {
        try {
          await chrome.storage.session.set({ bersihOtomatisTerakhir: Date.now() });
        } catch (e) {}
      }
      await chrome.storage.local.remove("jendelaTertutup");
      return true;
    } catch (e) {
      // Kalau gagal, jendelaTertutup dan throttle tidak diubah supaya pemicu berikutnya mencoba lagi.
      return false;
    }
  });
}

async function saatBrowserDibuka() {
  await jalankanBersihOtomatis("startup");
}
chrome.runtime.onStartup.addListener(saatBrowserDibuka);

// Menandai bahwa jendela biasa terakhir sudah ditutup. Dikunci bersama saatJendelaDibuat
// supaya jendela baru yang muncul di tengah pembacaan tidak membuat penanda hilang/nyangkut.
async function tandaiJendelaTertutup() {
  try {
    await navigator.locks.request("jendelaBersih", async () => {
      const jendela = await chrome.windows.getAll({ windowTypes: ["normal"] });
      if (jendela.length === 0) await chrome.storage.local.set({ jendelaTertutup: Date.now() });
      else await chrome.storage.local.remove("jendelaTertutup");
    });
  } catch (e) {}
}

async function saatJendelaDibuat() {
  try {
    const ada = await navigator.locks.request("jendelaBersih", async () => {
      const data = await chrome.storage.local.get("jendelaTertutup");
      return !!data.jendelaTertutup;
    });
    if (ada) await jalankanBersihOtomatis("jendela");
  } catch (e) {}
}
chrome.windows.onRemoved.addListener(tandaiJendelaTertutup);
chrome.windows.onCreated.addListener(saatJendelaDibuat);

// ---------- Hapus cookie login saat tab situs ditutup ----------
//
// Setelah tab ditutup, alamatnya tidak bisa dibaca lagi. Jadi kita mencatat tabId -> daftar situs
// terlindungi yang pernah dibuka tab itu (di memori sesi, hilang saat browser ditutup).
// Jika tab berpindah ke situs lain (misalnya OAuth/SSO atau situs biasa), situs terlindungi yang
// pernah dikunjungi tetap diingat dan dibersihkan saat tab ditutup (selama tidak ada tab lain yang
// masih membuka situs tersebut). Alamat lengkap tidak pernah disimpan atau dikirim ke mana pun.
// Membaca alamat tab memakai izin situs (host) yang sudah ada, bukan izin "tabs".

let antrianTab = Promise.resolve();
function urutkanTab(kerja) {
  antrianTab = antrianTab.then(kerja, kerja).catch(() => {});
  return antrianTab;
}

function daftarSitusTab(nilai) {
  if (typeof nilai === "string") return nilai ? [nilai] : [];
  if (!Array.isArray(nilai)) return [];
  return nilai.filter((x, i, a) => typeof x === "string" && x && a.indexOf(x) === i);
}

async function ambilPetaTab() {
  if (!chrome.storage.session) return {};
  const d = await chrome.storage.session.get("petaTab");
  return d.petaTab && typeof d.petaTab === "object" && !Array.isArray(d.petaTab) ? d.petaTab : {};
}

async function catatTab(idTab, alamat) {
  if (!chrome.storage.session || typeof alamat !== "string") return;
  const [peta, daftar] = await Promise.all([ambilPetaTab(), ambilHapusSaatTabTutup()]);
  const situs = situsTerlindungiDariAlamat(alamat, daftar);
  if (!situs) return;
  const ada = daftarSitusTab(peta[idTab]);
  if (!ada.includes(situs)) {
    ada.push(situs);
    peta[idTab] = ada;
    await chrome.storage.session.set({ petaTab: peta });
  }
}

// Mencatat semua tab yang sudah terbuka (dipanggil saat service worker menyala dan saat daftar berubah).
async function sinkronTab() {
  if (!chrome.storage.session) return;
  const [tabs, peta, daftar] = await Promise.all([
    chrome.tabs.query({}),
    ambilPetaTab(),
    ambilHapusSaatTabTutup(),
  ]);
  const baru = {};
  // Entri tab yang sudah tidak terbuka TIDAK dibuang di sini: service worker bisa bangun
  // karena tabs.onRemoved dan sinkronTab antre sebelum saatTabDitutup. Membuangnya membuat
  // hapus-saat-tab-tutup gagal diam-diam. saatTabDitutup yang membersihkan entrinya.
  for (const id of Object.keys(peta)) {
    const sisa = daftarSitusTab(peta[id]).filter((x) => daftar.includes(x));
    if (sisa.length > 0) baru[id] = sisa;
  }
  for (const t of tabs) {
    if (t.id == null) continue;
    for (const alamat of [t.url, t.pendingUrl]) {
      if (typeof alamat !== "string") continue;
      const situs = situsTerlindungiDariAlamat(alamat, daftar);
      if (!situs) continue;
      const ada = daftarSitusTab(baru[t.id]);
      if (!ada.includes(situs)) ada.push(situs);
      baru[t.id] = ada;
    }
  }
  await chrome.storage.session.set({ petaTab: baru });
}

async function saatTabDitutup(idTab) {
  const peta = await ambilPetaTab();
  const daftarSitus = daftarSitusTab(peta[idTab]);
  if (daftarSitus.length === 0) return;
  delete peta[idTab];
  await chrome.storage.session.set({ petaTab: peta });
  const tersisa = (await chrome.tabs.query({})).flatMap((t) => [t.url, t.pendingUrl]).filter(Boolean);
  for (const situs of daftarSitus) {
    try {
      await hapusSetelahTabTutup(situs, tersisa);
    } catch (e) {
      // Lanjutkan membersihkan situs lain di tab yang sama walau satu situs gagal.
    }
  }
}

chrome.tabs.onUpdated.addListener((idTab, perubahan, tab) => {
  const alamat = perubahan.url || (perubahan.status === "complete" && tab ? tab.url || tab.pendingUrl : null);
  if (alamat) urutkanTab(() => catatTab(idTab, alamat));
});
if (chrome.tabs.onCreated) {
  chrome.tabs.onCreated.addListener((tab) => {
    const alamat = tab && (tab.url || tab.pendingUrl);
    if (tab && tab.id != null && alamat) urutkanTab(() => catatTab(tab.id, alamat));
  });
}
chrome.tabs.onReplaced.addListener((idBaru, idLama) =>
  urutkanTab(async () => {
    const peta = await ambilPetaTab();
    const lama = daftarSitusTab(peta[idLama]);
    if (lama.length > 0) {
      const gabung = daftarSitusTab(peta[idBaru]);
      for (const s of lama) if (!gabung.includes(s)) gabung.push(s);
      peta[idBaru] = gabung;
      delete peta[idLama];
      await chrome.storage.session.set({ petaTab: peta });
    }
  })
);
chrome.tabs.onRemoved.addListener((idTab) => urutkanTab(() => saatTabDitutup(idTab)));
urutkanTab(sinkronTab);

// Kalau pengaturan diubah dari popup, cache, tampilan, dan pemantauan langsung disesuaikan.
chrome.storage.onChanged.addListener((perubahan, area) => {
  if (area === "local") {
    if (KUNCI_CACHE_PANTAU.some((k) => k in perubahan)) kosongkanCachePengaturan();
    if (perubahan.peringatan) perbaruiLencana();
    if (perubahan.hapusSaatTabTutup) urutkanTab(sinkronTab);
  }
});
