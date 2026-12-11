// ============================================================
// popup.js
// Mengatur tampilan saat ikon ekstensi diklik. Data dan aturan
// bersama ada di umum.js dan ekstensi.js (dimuat lebih dulu).
// ============================================================

// ---------- Fungsi bantu tampilan ----------

// Membuat satu tombol.
function buatTombol(label, kelas, aksi) {
  const tombol = document.createElement("button");
  if (kelas) tombol.className = kelas;
  tombol.textContent = label;
  tombol.addEventListener("click", aksi);
  return tombol;
}

// Membuat tulisan "kosong" berwarna abu-abu.
function buatKosong(teks) {
  const p = document.createElement("div");
  p.className = "kosong";
  p.textContent = teks;
  return p;
}

// Judul untuk domain yang mencurigakan. "ditiru" kosong kalau tidak jelas meniru siapa.
function judulDomain(ditiru, domain) {
  return ditiru
    ? tr("p.domMirip", { d: ditiru, x: domain })
    : tr("p.domCuriga", { d: domain });
}

// Membuat satu kotak item di layar.
// PENTING: kita pakai textContent (bukan innerHTML) supaya nama cookie
// atau domain yang berbahaya tidak bisa menjalankan kode di ekstensi kita.
function buatItem(judul, alasan, labelTombol, aksi, bahaya, kelasTombol) {
  const kotak = document.createElement("div");
  kotak.className = "item" + (bahaya ? " bahaya" : "");

  const elJudul = document.createElement("div");
  elJudul.className = "judul";
  elJudul.textContent = judul;

  const elAlasan = document.createElement("div");
  elAlasan.className = "alasan";
  elAlasan.textContent = alasan;

  kotak.append(elJudul, elAlasan, buatTombol(labelTombol, kelasTombol === undefined ? "hapus" : kelasTombol, aksi));
  return kotak;
}

// Membuat satu baris daftar: teks utama, teks kecil (opsional), dan tombol di kanan.
function buatChip(teksUtama, teksKecil, daftarTombol, kelasKecil) {
  const chip = document.createElement("div");
  chip.className = "chip";

  const kiri = document.createElement("div");
  kiri.className = "kiri";
  const utama = document.createElement("span");
  utama.textContent = teksUtama;
  kiri.append(utama);
  if (teksKecil) {
    const kecil = document.createElement("span");
    kecil.className = "bawaan" + (kelasKecil ? " " + kelasKecil : "");
    kecil.textContent = teksKecil;
    kiri.append(kecil);
  }

  const aksi = document.createElement("div");
  aksi.className = "aksi";
  aksi.append(...daftarTombol);

  chip.append(kiri, aksi);
  return chip;
}

// ---------- Fungsi bantu data ----------

// Merapikan teks yang diketik. "https://www.GitHub.com/abc" -> "github.com"
// Mengembalikan null kalau bentuknya bukan domain yang valid.
function rapikanNamaSitus(teks) {
  let t = teks.trim().toLowerCase();
  if (!t) return null;
  t = t.replace(/^https?:\/\//, "");
  t = t.split("/")[0].split("?")[0].split("#")[0];
  t = t.replace(/^www\./, "").replace(/^\./, "");
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(t) || t.includes("..")) return null;
  return t;
}

async function setBadge(jumlah) {
  try {
    await chrome.action.setBadgeText({ text: jumlah ? (jumlah > 99 ? "99+" : String(jumlah)) : "" });
  } catch (e) { /* badge hanya hiasan; jangan gagalkan aksi utama */ }
}

// Token generasi render: hasil render lama yang selesai belakangan dibuang,
// supaya klik/ganti bahasa beruntun tidak menggandakan isi DOM.
const generasiRender = {};
function mulaiRender(nama) { return (generasiRender[nama] = (generasiRender[nama] || 0) + 1); }
function renderTerbaru(nama, id) { return generasiRender[nama] === id; }

// Daftar tepercaya dari storage bisa rusak; saring bentuknya di sisi popup.
function rapikanTepercaya(daftar) {
  if (!Array.isArray(daftar)) return [];
  const hasil = [];
  for (const t of daftar) {
    if (!t || typeof t !== "object" || typeof t.id !== "string" || !t.id) continue;
    if (hasil.some((x) => x.id === t.id)) continue;
    hasil.push({ id: t.id, nama: typeof t.nama === "string" && t.nama ? t.nama : t.id });
    if (hasil.length >= 100) break;
  }
  return hasil;
}

// ---------- Bagian 1: Peringatan ----------

async function tampilkanPeringatan() {
  const idRender = mulaiRender("peringatan");
  const wadah = document.getElementById("peringatan");

  const [data, halaman] = await Promise.all([
    chrome.storage.local.get("peringatan"),
    ambilHalamanSitus(),
  ]);
  if (!renderTerbaru("peringatan", idRender)) return;
  wadah.textContent = "";
  const daftar = Array.isArray(data.peringatan) ? data.peringatan.filter((p) => p && typeof p === "object") : [];
  tampilkanJumlahTab(daftar.length);

  if (daftar.length === 0) {
    wadah.append(buatKosong(tr("p.kosong")));
    return;
  }

  for (const p of daftar) {
    const waktu = formatWaktu(p.waktu);

    if (p.jenis === "ekstensi") {
      const tingkat = tr(p.tinggi ? "x.tinggi" : "x.sedang");
      const item = buatItem(
        tr("p.extJudul", { n: p.nama, t: tingkat }),
        p.alasan + " (" + waktu + ")",
        tr("p.bukaExt"),
        () => {
          const tabExt = document.getElementById("tab-ekstensi");
          if (tabExt) pilihTab(tabExt);
          tampilkanEkstensi();
        },
        !!p.tinggi,
        ""
      );
      if (!p.tinggi) item.classList.add("perhatian");
      item.append(
        buatTombol(tr("p.tutup"), "kecil", async () => {
          await buangPeringatan(p);
        })
      );
      wadah.append(item);
      continue;
    }

    const mirip = p.jenis === "domain-mirip";

    const item = mirip
      ? buatItem(
          judulDomain(p.ditiru, p.situs),
          p.alasan + " (" + waktu + ")",
          tr("p.hapusDom"),
          async () => {
            // Peringatan dideduplikasi per domain utama, jadi hapus di domain utama
            // supaya cookie subdomain saudara ikut terhapus.
            const utama = domainUtama(p.domain || p.situs);
            const target = utama && !terlaluUmum(utama) ? utama : p.domain;
            if (!confirm(tr("p.konfDom", { s: target }))) return;
            let jumlah = 0;
            try {
              jumlah = await hapusSemuaCookieDomain(target);
            } catch (e) {
              jumlah = 0;
            }
            if (jumlah === 0) {
              alert(tr("p.gagalHapusDom"));
              return; // peringatan dipertahankan kalau penghapusan gagal
            }
            await buangPeringatan(p);
          },
          true
        )
      : buatItem(
          (p.jenis === "atribut"
            ? tr("b.atribut.judul", { s: p.situs })
            : p.jenis === "umur-panjang"
              ? tr("b.umur.judul", { s: p.situs })
              : p.situs) + " - " + p.nama,
          p.alasan + " (" + waktu + ")",
          tr("p.hapusCk"),
          async () => {
            if (!confirm(tr("p.konfCk", { n: p.nama, s: p.situs }))) return;
            let terhapus = false;
            try {
              terhapus = await hapusCookie(p);
            } catch (e) {
              terhapus = false;
            }
            // Peringatan hanya dibuang kalau cookie-nya benar-benar terhapus.
            if (!terhapus) {
              alert(tr("p.gagalHapusCk"));
              return;
            }
            await buangPeringatan(p);
          },
          true
        );

    // Tombol kedua: masukkan situs ini ke daftar putih. Tidak untuk
    // atribut/umur-panjang: masalahnya kualitas cookie situs sah, dan
    // mempercayai situs akan membungkam peringatan sesi/fixation berikutnya.
    if (p.jenis !== "atribut" && p.jenis !== "umur-panjang") {
      item.append(
        buatTombol(tr("p.percaya"), "percaya", async () => {
          const peringatanTambahan = mirip
            ? tr("p.perhatian") + (p.ditiru ? tr("p.meniru", { x: p.ditiru }) : "") + ". "
            : "";
          if (!confirm(peringatanTambahan + tr("p.konfPercaya", { s: p.situs }))) return;
          await tambahKeDaftarPutih(p.situs);
          tampilkanPeringatan();
        })
      );
    }

    // Tombol ketiga: buka halaman untuk keluar dari semua perangkat (kalau ada).
    // Hanya untuk cookie sesi; domain tiruan bukan situs milikmu.
    const tautan = mirip ? null : halaman[p.situs];
    if (tautan) {
      item.append(
        buatTombol(tr("p.keluarSemua"), "keamanan", () => {
          chrome.tabs.create({ url: tautan });
        })
      );
    }

    wadah.append(item);
  }
}

// Membuang satu peringatan. Dikenali lewat isinya (bukan nomor urut),
// karena daftar bisa bertambah saat popup masih terbuka.
async function buangPeringatan(p) {
  // kunci yang sama dengan background.js, supaya tidak menimpa peringatan yang baru masuk
  const sisa = await navigator.locks.request("peringatan", async () => {
    const data = await chrome.storage.local.get("peringatan");
    const partisi = (x) => (x.partitionKey && x.partitionKey.topLevelSite) || "";
    const sisaDaftar = (Array.isArray(data.peringatan) ? data.peringatan : []).filter((x) => x && typeof x === "object").filter((x) => {
      // Identitas lengkap supaya dua peringatan semilisekon yang berbeda
      // alasan/situs/kode tidak ikut terbuang bersama.
      const sama = (a, b) => (a || "") === (b || "");
      if (p.jenis === "ekstensi") {
        return !(x.jenis === "ekstensi" && x.waktu === p.waktu && sama(x.idEkstensi, p.idEkstensi) && sama(x.nama, p.nama) && sama(x.alasan, p.alasan) && !!x.tinggi === !!p.tinggi);
      }
      return !(x.jenis === p.jenis && x.waktu === p.waktu && sama(x.situs, p.situs) && sama(x.domain, p.domain) && sama(x.nama, p.nama) && sama(x.alasan, p.alasan) && sama(x.ditiru, p.ditiru) && sama((x.kodeAtribut || []).join(","), (p.kodeAtribut || []).join(",")) && partisi(x) === partisi(p));
    });
    await chrome.storage.local.set({ peringatan: sisaDaftar });
    return sisaDaftar;
  });
  await setBadge(sisa.length);
  tampilkanPeringatan();
}

// Membuang semua peringatan untuk satu id ekstensi (dipanggil setelah dinonaktifkan/dihapus/dipercayai).
async function buangPeringatanEkstensi(idEkstensi) {
  const sisa = await navigator.locks.request("peringatan", async () => {
    const data = await chrome.storage.local.get("peringatan");
    const sisaDaftar = (Array.isArray(data.peringatan) ? data.peringatan : []).filter(
      (x) => !(x && x.jenis === "ekstensi" && x.idEkstensi === idEkstensi)
    );
    await chrome.storage.local.set({ peringatan: sisaDaftar });
    return sisaDaftar;
  });
  await setBadge(sisa.length);
  tampilkanPeringatan();
}

document.getElementById("bersihkanPeringatan").addEventListener("click", async () => {
  await navigator.locks.request("peringatan", () => chrome.storage.local.set({ peringatan: [] }));
  await setBadge(0);
  tampilkanPeringatan();
});

// ---------- Bagian 2: Pemindaian ----------

// Mengembalikan daftar alasan risiko untuk satu cookie (kosong = aman).
function periksaRisiko(cookie, namaSesi) {
  const alasan = [];
  if (!namaSesi.includes(cookie.name.toLowerCase())) return alasan;

  for (const kode of kodeAtributLemah(cookie)) alasan.push(tr("r." + kode));
  return alasan;
}

document.getElementById("tombolPindai").addEventListener("click", async () => {
  const idRender = mulaiRender("pindai");
  const wadah = document.getElementById("hasilPindai");
  wadah.textContent = tr("s.memindai");

  const [daftarPutih, dipantau, pengaturan, semuaCookie] = await Promise.all([
    ambilDaftarPutih(),
    ambilSitusDipantau(),
    ambilPengaturanNama(),
    ambilCookie({}),
  ]);
  if (!renderTerbaru("pindai", idRender)) return;
  wadah.textContent = "";

  const cacheMirip = new Map(); // domain -> hasil periksaDomainMirip
  const domainMirip = new Map(); // domain -> { info, jumlah, contoh }
  const domainPerhatian = new Map(); // domain -> { alasan, jumlah }
  const berisiko = []; // { cookie, alasan }

  for (const cookie of semuaCookie) {
    // Lewati situs yang ada di daftar putih.
    if (cocokSalahSatu(cookie.domain, daftarPutih)) continue;

    // Domain yang meniru situs yang dipantau.
    const dom = bersihkanDomain(cookie.domain).toLowerCase();
    if (!cacheMirip.has(dom)) cacheMirip.set(dom, periksaDomainMirip(dom, dipantau));
    const mirip = cacheMirip.get(dom);
    if (mirip) {
      const catatan = domainMirip.get(dom) || { info: mirip, jumlah: 0, contoh: cookie };
      catatan.jumlah++;
      domainMirip.set(dom, catatan);
      continue;
    }

    // Tanda yang lebih lemah: alamat IP publik atau domain internasional (punycode).
    // Hanya dicatat; pemeriksaan cookie sesi di bawah tetap berjalan.
    const perhatian = periksaDomainPerhatian(dom);
    if (perhatian) {
      const catatan = domainPerhatian.get(dom) || { alasan: perhatian.alasan, jumlah: 0 };
      catatan.jumlah++;
      domainPerhatian.set(dom, catatan);
    }

    // Cookie sesi dengan pengaturan lemah (nama sesi bisa berbeda per situs).
    const situs = dipantau.find((s) => cocokDomain(cookie.domain, s)) || null;
    const alasan = periksaRisiko(cookie, namaSesiUntuk(situs, pengaturan));
    if (alasan.length > 0) berisiko.push({ cookie: cookie, alasan: alasan });
  }

  // Tombol "Percayai" untuk hasil pemindaian: masuk daftar putih lalu barisnya hilang.
  const tombolPercayaiDomain = (dom, item) =>
    buatTombol(tr("s.percayai"), "percaya", async () => {
      if (!confirm(tr("s.konfPercaya", { d: dom }))) return;
      if (await tambahKeDaftarPutih(dom)) item.remove();
    });

  for (const [dom, catatan] of domainMirip) {
    const item = buatItem(
      judulDomain(catatan.info.ditiru, dom),
      tr("s.isiMirip", { a: catatan.info.alasan, n: catatan.jumlah }),
      tr("p.hapusDom"),
      async () => {
        if (!confirm(tr("p.konfDom", { s: dom }))) return;
        let jumlah = 0;
        try {
          jumlah = await hapusSemuaCookieDomain(dom);
        } catch (e) {
          jumlah = 0;
        }
        if (jumlah === 0) {
          alert(tr("p.gagalHapusDom"));
          return;
        }
        item.remove();
      },
      true
    );
    item.append(tombolPercayaiDomain(dom, item));
    wadah.append(item);
  }

  for (const [dom, catatan] of domainPerhatian) {
    const item = buatItem(
      tr("s.perlu", { d: dom }),
      tr("s.tanda", { a: catatan.alasan, n: catatan.jumlah }),
      tr("p.hapusDom"),
      async () => {
        if (!confirm(tr("p.konfDom", { s: dom }))) return;
        let jumlah = 0;
        try {
          jumlah = await hapusSemuaCookieDomain(dom);
        } catch (e) {
          jumlah = 0;
        }
        if (jumlah === 0) {
          alert(tr("p.gagalHapusDom"));
          return;
        }
        item.remove();
      },
      false
    );
    item.classList.add("perhatian");
    item.append(tombolPercayaiDomain(dom, item));
    wadah.append(item);
  }

  for (const { cookie, alasan } of berisiko) {
    const item = buatItem(
      bersihkanDomain(cookie.domain) + " - " + cookie.name,
      alasan.join("; "),
      tr("s.hapus"),
      async () => {
        if (!confirm(tr("s.konfCk", { n: cookie.name }))) return;
        let terhapus = false;
        try {
          terhapus = await hapusCookie(cookie);
        } catch (e) {
          terhapus = false;
        }
        if (!terhapus) {
          alert(tr("s.gagalHapusCk"));
          return;
        }
        item.remove();
      },
      false
    );
    wadah.append(item);
  }

  if (domainMirip.size === 0 && domainPerhatian.size === 0 && berisiko.length === 0) {
    wadah.append(buatKosong(tr("s.kosong")));
  }
});

// ---------- Bagian 3: Ekstensi berizin cookies ----------

async function tambahEkstensiTepercaya(info) {
  await navigator.locks.request("ekstensiTepercaya", async () => {
    const daftar = rapikanTepercaya(await ambilEkstensiTepercaya());
    if (!daftar.some((t) => t.id === info.id)) {
      daftar.push({ id: info.id, nama: info.name });
      await chrome.storage.local.set({ ekstensiTepercaya: daftar });
    }
  });
}

// Pemeriksaan ekstensi butuh izin opsional "management". Izin itu baru diminta saat
// kamu menekan tombolnya, dan bisa dicabut lagi kapan saja.
async function tampilkanEkstensi() {
  const idRender = mulaiRender("ekstensi");
  const wadah = document.getElementById("daftarEkstensi");
  const izin = document.getElementById("izinEkstensi");

  if (!(await adaIzinManajemen())) {
    if (!renderTerbaru("ekstensi", idRender)) return;
    wadah.textContent = "";
    izin.textContent = "";
    document.getElementById("daftarEkstensiTepercaya").textContent = "";
    const pesanIzin = document.createElement("div");
    pesanIzin.className = "info";
    izin.append(
      buatKosong(tr("x.belumAktif")),
      buatTombol(tr("x.aktifkan"), "", async () => {
        let diberikan = false;
        try {
          diberikan = await chrome.permissions.request({ permissions: ["management"] });
        } catch (e) {
          diberikan = false;
        }
        if (diberikan) {
          tampilkanEkstensi();
        } else {
          pesanIzin.textContent = tr("x.ditolak");
        }
      }),
      pesanIzin
    );
    return;
  }

  if (!renderTerbaru("ekstensi", idRender)) return;
  wadah.textContent = tr("x.memeriksa");
  izin.textContent = "";

  let hasil;
  try {
    hasil = await ambilEkstensiBerisiko();
  } catch (e) {
    if (renderTerbaru("ekstensi", idRender)) wadah.textContent = tr("x.gagalBaca");
    return;
  }
  if (!renderTerbaru("ekstensi", idRender)) return;
  wadah.textContent = "";

  if (hasil.length === 0) {
    wadah.append(buatKosong(tr("x.kosong")));
  }

  for (const h of hasil) {
    const info = h.info;
    const tingkat = h.tinggi ? tr("x.tinggi") : tr("x.sedang");

    // Tombol utama: nonaktifkan (bisa diaktifkan lagi lewat halaman extensions).
    const item = buatItem(
      info.name + " (" + tingkat + ")",
      h.alasan.join("; "),
      tr("x.nonaktif"),
      async () => {
        try {
          await chrome.management.setEnabled(info.id, false);
        } catch (e) {
          alert(tr("x.gagalNonaktif"));
          return;
        }
        await buangPeringatanEkstensi(info.id);
        tampilkanEkstensi();
      },
      h.tinggi
    );

    item.append(
      buatTombol(tr("x.hapusExt"), "hapus", async () => {
        try {
          // Browser menampilkan kotak konfirmasinya sendiri.
          await chrome.management.uninstall(info.id, { showConfirmDialog: true });
        } catch (e) {
          return; // dibatalkan atau tidak bisa dihapus
        }
        await buangPeringatanEkstensi(info.id);
        tampilkanEkstensi();
      }),
      buatTombol(tr("s.percayai"), "percaya", async () => {
        if (!confirm(tr("x.konfPercaya", { n: info.name }))) return;
        await tambahEkstensiTepercaya(info);
        await buangPeringatanEkstensi(info.id);
        tampilkanEkstensi();
      })
    );
    wadah.append(item);
  }

  await tampilkanEkstensiTepercaya();
  if (!renderTerbaru("ekstensi", idRender)) return;

  izin.append(
    buatTombol(tr("x.matikan"), "kecil", async () => {
      try {
        await chrome.permissions.remove({ permissions: ["management"] });
      } catch (e) {
        // abaikan: tampilan di bawah akan memeriksa ulang izinnya
      }
      tampilkanEkstensi();
    })
  );
}

async function tampilkanEkstensiTepercaya() {
  const idRender = mulaiRender("tepercaya");
  const wadah = document.getElementById("daftarEkstensiTepercaya");

  const daftar = rapikanTepercaya(await ambilEkstensiTepercaya());
  if (!renderTerbaru("tepercaya", idRender)) return;
  wadah.textContent = "";
  if (daftar.length === 0) return;

  const judul = document.createElement("div");
  judul.className = "info";
  judul.textContent = tr("x.tepercaya");
  wadah.append(judul);

  for (const t of daftar) {
    wadah.append(
      buatChip(t.nama, null, [
        buatTombol(tr("x.keluarkan"), "", async () => {
          await navigator.locks.request("ekstensiTepercaya", async () => {
            const sisa = rapikanTepercaya(await ambilEkstensiTepercaya()).filter((x) => x.id !== t.id);
            await chrome.storage.local.set({ ekstensiTepercaya: sisa });
          });
          tampilkanEkstensi();
        }),
      ])
    );
  }
}

// ---------- Bagian 7: Daftar putih ----------

// Menambah satu situs ke daftar putih, lalu membuang peringatan lama dari situs itu.
// Mengembalikan false kalau situs tidak valid atau terlalu umum.
async function tambahKeDaftarPutih(situs) {
  const bersih = bersihkanDomain(String(situs || "").trim().toLowerCase());
  if (!entriDaftarPutihValid(bersih)) return false;

  await navigator.locks.request("daftarPutih", async () => {
    const daftar = await ambilDaftarPutih();
    if (!daftar.includes(bersih)) {
      daftar.push(bersih);
      await chrome.storage.local.set({ daftarPutih: daftar });
    }
  });

  const sisa = await navigator.locks.request("peringatan", async () => {
    const data = await chrome.storage.local.get("peringatan");
    const sisaDaftar = (Array.isArray(data.peringatan) ? data.peringatan : []).filter(
      (p) => p && (p.jenis === "ekstensi" || !p.domain || !cocokDomain(p.domain, bersih))
    );
    await chrome.storage.local.set({ peringatan: sisaDaftar });
    return sisaDaftar;
  });
  await setBadge(sisa.length);

  tampilkanPeringatan();
  tampilkanDaftarPutih();
  return true;
}

async function tampilkanDaftarPutih() {
  const idRender = mulaiRender("daftarPutih");
  const wadah = document.getElementById("daftarPutih");

  const daftar = await ambilDaftarPutih();
  if (!renderTerbaru("daftarPutih", idRender)) return;
  wadah.textContent = "";
  if (daftar.length === 0) {
    wadah.append(buatKosong(tr("w.kosong")));
    return;
  }

  for (const situs of daftar) {
    wadah.append(
      buatChip(situs, null, [
        buatTombol(tr("w.keluarkan"), "", async () => {
          await navigator.locks.request("daftarPutih", async () => {
            const sisa = (await ambilDaftarPutih()).filter((s) => s !== situs);
            await chrome.storage.local.set({ daftarPutih: sisa });
          });
          tampilkanDaftarPutih();
        }),
      ])
    );
  }
}

async function tambahDariInput() {
  const input = document.getElementById("inputSitus");
  const pesan = document.getElementById("pesanDaftarPutih");

  const situs = rapikanNamaSitus(input.value);
  if (!situs) {
    pesan.textContent = tr("w.format");
    return;
  }
  if (terlaluUmum(situs)) {
    pesan.textContent = tr("w.terlaluUmum", { s: situs });
    return;
  }

  const berhasil = await tambahKeDaftarPutih(situs);
  if (!berhasil) {
    pesan.textContent = tr("w.terlaluUmum", { s: situs });
    return;
  }
  pesan.textContent = tr("w.ditambah", { s: situs });
  input.value = "";
}

document.getElementById("tombolTambah").addEventListener("click", tambahDariInput);
document.getElementById("inputSitus").addEventListener("keydown", (e) => {
  if (e.key === "Enter") tambahDariInput();
});

// ---------- Tab ----------

const tombolTab = Array.from(document.querySelectorAll(".tab button"));

// Angka merah di tab Peringatan. Dibuat dengan textContent, bukan HTML.
function tampilkanJumlahTab(jumlah) {
  const tab = document.getElementById("tab-peringatan");
  const lama = tab.querySelector(".jumlah");
  if (lama) lama.remove();
  if (!jumlah) return;
  const angka = document.createElement("span");
  angka.className = "jumlah";
  angka.textContent = String(jumlah);
  tab.append(angka);
}

function pilihTab(tab) {
  for (const t of tombolTab) {
    const aktif = t === tab;
    t.setAttribute("aria-selected", aktif ? "true" : "false");
    t.tabIndex = aktif ? 0 : -1;
    document.getElementById(t.dataset.panel).hidden = !aktif;
  }
  try { localStorage.setItem("tabAktif", tab.id); } catch (e) { /* boleh gagal */ }
  if (tab && tab.id === "tab-peringatan") tampilkanStatus();
}

tombolTab.forEach((t, i) => {
  t.addEventListener("click", () => pilihTab(t));
  t.addEventListener("keydown", (e) => {
    if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    const baru =
      e.key === "Home" ? tombolTab[0]
      : e.key === "End" ? tombolTab[tombolTab.length - 1]
      : tombolTab[(i + (e.key === "ArrowRight" ? 1 : tombolTab.length - 1)) % tombolTab.length];
    pilihTab(baru);
    baru.focus();
  });
});

{
  let awal = tombolTab[0];
  try {
    const tersimpan = tombolTab.find((t) => t.id === localStorage.getItem("tabAktif"));
    if (tersimpan) awal = tersimpan;
  } catch (e) { /* abaikan */ }
  pilihTab(awal);
}

// ---------- Tab Bersihkan: cookie login terdeteksi otomatis ----------


// Situs dari tab yang sedang dibuka (null kalau bukan halaman web biasa).
// Tab yang sedang dibuka: { situs: domain utama, origin: alamat lengkap situs }, atau null.
async function ambilTabAktif() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.url) return null;
    const alamat = new URL(tab.url);
    if (alamat.protocol !== "https:" && alamat.protocol !== "http:") return null;
    const situs = domainUtama(alamat.hostname);
    if (!situs || terlaluUmum(situs)) return null;
    return { situs: situs, origin: alamat.origin, id: tab.id };
  } catch (e) {
    return null;
  }
}
async function ambilSitusTabAktif() {
  const tab = await ambilTabAktif();
  return tab ? tab.situs : null;
}

// Satu baris situs yang terdeteksi punya cookie login.
function barisSitusLogin(situs, jumlah, sudahOtomatis, sudahTabTutup) {
  const tombol = [];
  if (sudahTabTutup) {
    const label = document.createElement("span");
    label.className = "bawaan";
    label.textContent = tr("tabTutup.aktif");
    tombol.push(label);
  } else {
    tombol.push(
      buatTombol(tr("tabTutup.tambah"), "percaya", async () => {
        const daftar = await ambilHapusSaatTabTutup();
        if (!daftar.includes(situs)) await chrome.storage.local.set({ hapusSaatTabTutup: daftar.concat(situs) });
        document.getElementById("pesanBersih").textContent = tr("tabTutup.ditambah", { s: situs });
        tampilkanBersih();
      })
    );
  }
  if (sudahOtomatis) {
    const label = document.createElement("span");
    label.className = "bawaan";
    label.textContent = tr("bersih.otomatis");
    tombol.push(label);
  } else {
    tombol.push(
      buatTombol(tr("bersih.tambah"), "percaya", async () => {
        const daftar = await ambilHapusSaatBuka();
        if (!daftar.some((x) => x.situs === situs)) {
          await chrome.storage.local.set({ hapusSaatBuka: daftar.concat({ situs: situs, mode: "sesi" }) });
        }
        document.getElementById("pesanBersih").textContent = tr("bersih.ditambah", { s: situs });
        tampilkanBersih();
      })
    );
  }
  tombol.push(
    buatTombol(tr("bersih.hapusSekarang"), "hapus", async () => {
      if (!confirm(tr("bersih.konfSatu", { n: jumlah, s: situs }))) return;
      const dihapus = await hapusCookieSitus(situs, "sesi", await ambilPengaturanNama());
      document.getElementById("pesanBersih").textContent = tr("bersih.hasilSatu", { s: situs, n: dihapus });
      tampilkanBersih();
    })
  );
  return buatChip(situs, tr("bersih.cookieN", { n: jumlah }), tombol);
}

// ---------- Kartu "Tab ini" dan daftar situs terlindungi ----------

function buatCentang(teks, tercentang) {
  const label = document.createElement("label");
  label.className = "centang";
  const kotak = document.createElement("input");
  kotak.type = "checkbox";
  kotak.checked = !!tercentang;
  const span = document.createElement("span");
  span.textContent = teks;
  label.append(kotak, span);
  return { label: label, kotak: kotak, span: span };
}

function buatPil(teks, aktif, aksi) {
  const t = document.createElement("button");
  t.className = "pil" + (aktif ? " aktif" : "");
  t.setAttribute("aria-pressed", aktif ? "true" : "false");
  t.textContent = teks + ": " + tr(aktif ? "lindung.nyala" : "lindung.mati");
  t.addEventListener("click", aksi);
  return t;
}

// Isi panel pilihan: daftar NAMA cookie situs (isinya tidak pernah dibaca) dan kapan dihapus.
async function bangunPanelPilih(panel, tab, ada, pesan) {
  const idRender = mulaiRender("panelPilih");
  const [pengaturan, cookies] = await Promise.all([
    ambilPengaturanNama(),
    ambilCookie({ domain: tab.situs }),
  ]);
  if (!renderTerbaru("panelPilih", idRender)) return;
  panel.textContent = "";
  const tampil = new Map();
  for (const c of cookies) {
    if (!cocokDomain(c.domain, tab.situs)) continue;
    const kunci = c.name.toLowerCase();
    if (!tampil.has(kunci)) tampil.set(kunci, c.name);
  }
  // Nama kustom tersimpan tetap ditampilkan walau cookie-nya sedang tidak ada
  // (mis. sedang logout), supaya menyimpan ulang tidak menghapusnya.
  for (const nama of ada ? ada.nama : []) {
    const kunci = String(nama).toLowerCase();
    if (!tampil.has(kunci)) tampil.set(kunci, nama);
  }
  const urutan = { dikenal: 0, mirip: 1, lain: 2, pelacak: 3 };
  const daftar = Array.from(tampil.keys())
    .map((n) => ({ nama: n, asli: tampil.get(n), jenis: jenisNamaCookie(n, tab.situs, pengaturan) }))
    .sort((a, b) => urutan[a.jenis] - urutan[b.jenis] || a.nama.localeCompare(b.nama));
  const adaLogin = daftar.some((x) => x.jenis === "dikenal" || x.jenis === "mirip");

  const judul = document.createElement("strong");
  judul.textContent = tr("pilih.judul", { s: tab.situs });
  const info = document.createElement("p");
  info.className = "info";
  info.textContent = tr("pilih.info");
  panel.append(judul, info);

  if (!adaLogin && !ada) {
    const peringatan = document.createElement("div");
    peringatan.className = "peringatan-kuning";
    const t = document.createElement("strong");
    t.textContent = tr("pilih.tidakAdaJudul");
    const isi = document.createElement("div");
    isi.textContent = tr("pilih.tidakAdaIsi");
    peringatan.append(t, isi);
    panel.append(peringatan);
  }
  if (daftar.length === 0) panel.append(buatKosong(tr("pilih.kosongCookie")));

  const kotakNama = [];
  for (const c of daftar) {
    const tercentang = ada ? ada.nama.includes(c.nama) : c.jenis === "dikenal" || c.jenis === "mirip";
    const cb = buatCentang(c.asli, tercentang);
    cb.span.className = "kode";
    const ket = document.createElement("small");
    if (c.jenis !== "lain") ket.textContent = tr("pilih." + c.jenis);
    cb.label.append(ket);
    panel.append(cb.label);
    kotakNama.push({ nama: c.nama, kotak: cb.kotak });
  }

  // Data penyimpanan situs (localStorage): hanya NAMA kunci yang dibaca, lalu kamu pilih mana yang dihapus.
  const kunciJudul = document.createElement("strong");
  kunciJudul.textContent = tr("kunci.judul");
  const kunciInfo = document.createElement("p");
  kunciInfo.className = "info";
  kunciInfo.textContent = tr("kunci.info");
  const wadahKunci = document.createElement("div");
  const kotakKunci = [];
  const isiKunci = async () => {
    wadahKunci.textContent = "";
    kotakKunci.length = 0;
    const terbaca = await bacaNamaKunciTab(tab.id);
    if (!renderTerbaru("panelPilih", idRender)) return;
    const tersimpan = ada ? ada.kunci : [];
    const gabung = (terbaca || []).concat(tersimpan.filter((k) => !(terbaca || []).includes(k)));
    const urutKunci = { mirip: 0, lain: 1, pelacak: 2 };
    const daftarKunci = gabung
      .map((k) => ({ nama: k, jenis: jenisNamaKunci(k) }))
      .sort((a, b) => urutKunci[a.jenis] - urutKunci[b.jenis] || a.nama.localeCompare(b.nama));
    if (terbaca === null) {
      const tombolIzin = buatTombol(tr("kunci.tombolIzin"), "percaya", async () => {
        let boleh = false;
        try {
          boleh = await chrome.permissions.request({ permissions: ["scripting"] });
        } catch (e) {
          boleh = false;
        }
        if (boleh) await isiKunci();
        else pesan.textContent = tr("kunci.ditolak");
      });
      tombolIzin.id = "tombolBacaKunci";
      const catatanIzin = document.createElement("p");
      catatanIzin.className = "info";
      catatanIzin.textContent = tr("kunci.catatanIzin");
      wadahKunci.append(tombolIzin, catatanIzin);
    } else if (daftarKunci.length === 0) {
      wadahKunci.append(buatKosong(tr("kunci.kosong")));
    }
    for (const k of daftarKunci) {
      const tercentang = ada ? tersimpan.includes(k.nama) : k.jenis === "mirip";
      const cb = buatCentang(k.nama, tercentang);
      cb.span.className = "kode";
      const ket = document.createElement("small");
      if (k.jenis === "mirip") ket.textContent = tr("kunci.mirip");
      else if (k.jenis === "pelacak") ket.textContent = tr("kunci.pelacak");
      cb.label.append(ket);
      wadahKunci.append(cb.label);
      kotakKunci.push({ nama: k.nama, kotak: cb.kotak });
    }
  };
  await isiKunci();
  panel.append(kunciJudul, kunciInfo, wadahKunci);

  const kapan = document.createElement("strong");
  kapan.textContent = tr("pilih.kapan");
  const cbTab = buatCentang(tr("pilih.tab"), ada ? ada.tabTutup : true);
  const cbBuka = buatCentang(tr("pilih.buka"), ada ? ada.browserDibuka : true);
  const cbSemua = buatCentang(tr("pilih.semua"), ada ? ada.semua : false);
  const cbData = buatCentang(tr("pilih.data", { o: tab.origin }), ada ? ada.origins.includes(tab.origin) : !adaLogin);
  panel.append(kapan, cbTab.label, cbBuka.label, cbSemua.label, cbData.label);

  const aksi = document.createElement("div");
  aksi.className = "baris";
  const simpan = buatTombol(tr("pilih.simpan"), "percaya", async () => {
    // Permintaan izin harus langsung dari klik, jadi dilakukan paling awal.
    const nama = kotakNama.filter((x) => x.kotak.checked).map((x) => x.nama);
    const kunci = kotakKunci.filter((x) => x.kotak.checked).map((x) => x.nama);
    const semua = cbSemua.kotak.checked;
    if (nama.length === 0 && kunci.length === 0 && !semua && !cbData.kotak.checked) {
      pesan.textContent = tr("pilih.kosongPilihan");
      return;
    }
    // Izin diminta satu per satu supaya penolakan satu izin tidak
    // membatalkan izin lain yang sudah diberikan.
    const mintaIzin = async (izin, tersedia) => {
      if (tersedia) return true;
      try {
        return await chrome.permissions.request({ permissions: [izin] });
      } catch (e) {
        return false;
      }
    };
    let catatan = "";
    // Origin subdomain lain dipertahankan; hanya origin tab ini yang diubah.
    let origins = (ada ? ada.origins : []).filter((o) => o !== tab.origin);
    if (cbData.kotak.checked) {
      if (await mintaIzin("browsingData", !!chrome.browsingData)) origins.push(tab.origin);
      else catatan += " " + tr("pilih.izinDataDitolak");
    }
    let kunciFinal = kunci;
    if (kunci.length > 0 && !(await mintaIzin("scripting", !!chrome.scripting))) {
      kunciFinal = [];
      catatan += " " + tr("pilih.izinKunciDitolak");
    }
    if (nama.length === 0 && kunciFinal.length === 0 && !semua && origins.length === 0) {
      pesan.textContent = tr("pilih.kosongPilihan") + catatan;
      return; // jangan tandai "Dilindungi" kalau tidak ada yang benar-benar disimpan
    }
    await simpanPerlindunganSitus(tab.situs, {
      nama: nama,
      semua: semua,
      origins: origins,
      kunci: kunciFinal,
      tabTutup: cbTab.kotak.checked,
      browserDibuka: cbBuka.kotak.checked,
    });
    panel.hidden = true;
    // Pesan di kotak bersama bawah, karena kartu ini digambar ulang setelah disimpan.
    document.getElementById("pesanBersih").textContent = tr("pilih.tersimpan", { s: tab.situs }) + catatan;
    tampilkanBersih();
  });
  simpan.id = "tombolSimpanLindungi";
  const batal = buatTombol(tr("pilih.batal"), "kecil", () => {
    panel.hidden = true;
  });
  aksi.append(simpan, batal);
  panel.append(aksi);
}

async function tampilkanKartuTab(kotak, tab, terlindungi) {
  kotak.textContent = "";
  if (!tab) return;
  const ada = terlindungi.find((x) => x.situs === tab.situs) || null;
  const judul = document.createElement("h3");
  judul.textContent = tr("bersih.tabIni");
  const kartu = document.createElement("div");
  kartu.className = "kartu-tab";

  const kepala = document.createElement("div");
  kepala.className = "kartu-kepala";
  const huruf = document.createElement("div");
  huruf.className = "huruf";
  huruf.setAttribute("aria-hidden", "true");
  huruf.textContent = tab.situs.charAt(0).toUpperCase();
  const nama = document.createElement("div");
  nama.className = "kartu-nama";
  const n1 = document.createElement("strong");
  n1.textContent = tab.situs;
  const n2 = document.createElement("small");
  n2.textContent = tr("tabIni.terbaca");
  nama.append(n1, n2);
  const status = document.createElement("span");
  status.className = "lencana " + (ada ? "ok" : "awas");
  status.textContent = tr(ada ? "tabIni.sudah" : "tabIni.belum");
  kepala.append(huruf, nama, status);

  const pesan = document.createElement("div");
  pesan.className = "info";
  const panel = document.createElement("div");
  panel.className = "panel-pilih";
  panel.hidden = true;
  const tombol = buatTombol(tr(ada ? "tabIni.atur" : "tabIni.tombol"), "percaya", async () => {
    if (panel.hidden) {
      await bangunPanelPilih(panel, tab, ada, pesan);
      panel.hidden = false;
    } else {
      panel.hidden = true;
    }
  });
  tombol.id = "tombolLindungi";
  tombol.classList.add("lebar-penuh");
  kartu.append(kepala, tombol, panel, pesan);
  kotak.append(judul, kartu);
}

function tampilkanDaftarLindungi(wadah, daftar) {
  wadah.textContent = "";
  if (daftar.length === 0) wadah.append(buatKosong(tr("lindung.kosong")));
  const pesan = document.getElementById("pesanBersih");
  for (const item of daftar) {
    const kartu = document.createElement("div");
    kartu.className = "kartu-lindung";
    const atas = document.createElement("div");
    atas.className = "kartu-kepala";
    const nama = document.createElement("div");
    nama.className = "kartu-nama";
    const n1 = document.createElement("strong");
    n1.textContent = item.situs;
    const n2 = document.createElement("small");
    let sub = item.semua
      ? tr("lindung.subSemua")
      : item.nama.length > 0
        ? tr("lindung.subNama", { n: item.nama.length })
        : tr("lindung.subOtomatis");
    if (item.origins.length > 0) sub += " · " + tr("lindung.subData");
    if (item.kunci.length > 0) sub += " · " + tr("lindung.subKunci", { n: item.kunci.length });
    n2.textContent = sub;
    nama.append(n1, n2);
    const sekarang = buatTombol(tr("bersih.hapusSekarang"), "hapus", async () => {
      if (!confirm(tr("lindung.konfSekarang", { s: item.situs }))) return;
      const dihapus = await hapusCookieSitus(item.situs, item.semua ? "semua" : "sesi", await ambilPengaturanNama());
      pesan.textContent = tr("bersih.hasilSatu", { s: item.situs, n: dihapus });
      tampilkanBersih();
    });
    atas.append(nama, sekarang);

    const pil = document.createElement("div");
    pil.className = "pil-baris";
    pil.append(
      buatPil(tr("lindung.pilTab"), item.tabTutup, async () => {
        const sisa = (await ambilHapusSaatTabTutup()).filter((x) => x !== item.situs);
        if (!item.tabTutup) sisa.push(item.situs);
        await chrome.storage.local.set({ hapusSaatTabTutup: sisa });
        tampilkanBersih();
      }),
      buatPil(tr("lindung.pilBuka"), item.browserDibuka, async () => {
        const sisa = (await ambilHapusSaatBuka()).filter((x) => x.situs !== item.situs);
        if (!item.browserDibuka) sisa.push({ situs: item.situs, mode: item.semua ? "semua" : "sesi" });
        await chrome.storage.local.set({ hapusSaatBuka: sisa });
        tampilkanBersih();
      })
    );
    const keluarkan = buatTombol(tr("lindung.hapusDaftar"), "", async () => {
      await hapusPerlindunganSitus(item.situs);
      pesan.textContent = tr("lindung.dikeluarkan", { s: item.situs });
      tampilkanBersih();
    });
    keluarkan.classList.add("kecil");
    kartu.append(atas, pil, keluarkan);
    wadah.append(kartu);
  }
}

// ulangPanel: dipakai saat bahasa diganti, supaya panel Lindungi yang terbuka ikut digambar ulang.
async function tampilkanBersih(ulangPanel) {
  const idRender = mulaiRender("bersih");
  const [daftarOto, daftarTab, terdeteksi, tab, terlindungi] = await Promise.all([
    ambilHapusSaatBuka(),
    ambilHapusSaatTabTutup(),
    cariSitusCookieLogin(),
    ambilTabAktif(),
    ambilSitusTerlindungi(),
  ]);
  if (!renderTerbaru("bersih", idRender)) return;
  const otomatis = new Set(daftarOto.map((x) => x.situs));
  const tabTutup = new Set(daftarTab);

  // 1. Situs di tab yang sedang dibuka, paling atas. Panel yang sedang terbuka tidak ditutup paksa.
  const kotakTab = document.getElementById("tabIniBersih");
  const panelTerbuka = kotakTab.querySelector(".panel-pilih:not([hidden])");
  if (!panelTerbuka || ulangPanel) {
    await tampilkanKartuTab(kotakTab, tab, terlindungi);
    if (panelTerbuka && tab) {
      const tombolBuka = document.getElementById("tombolLindungi");
      if (tombolBuka) tombolBuka.click();
    }
  }
  const lewati = tab ? tab.situs : null;

  // 2. Semua situs lain yang cookie login-nya terdeteksi.
  const wadahDeteksi = document.getElementById("daftarDeteksi");
  wadahDeteksi.textContent = "";
  const lain = terdeteksi.filter((x) => x.situs !== lewati);
  if (lain.length === 0) wadahDeteksi.append(buatKosong(tr("bersih.deteksiKosong")));
  for (const { situs, jumlah } of lain) {
    wadahDeteksi.append(barisSitusLogin(situs, jumlah, otomatis.has(situs), tabTutup.has(situs)));
  }

  // 3. Semua situs yang kamu lindungi, dengan pilihan kapan login dihapus.
  tampilkanDaftarLindungi(document.getElementById("daftarLindungi"), terlindungi);

  const hasil = await ambilHasilBersih();
  if (!renderTerbaru("bersih", idRender)) return;
  document.getElementById("statusBersih").textContent = hasil
    ? tr("bersih.status", { w: formatWaktu(hasil.waktu), n: hasil.jumlah })
    : tr("bersih.belum");
  document.getElementById("tombolBersihkanSekarang").disabled = daftarOto.length === 0;

  // Riwayat: bukti bahwa pembersihan otomatis benar-benar berjalan.
  const kotakRiwayat = document.getElementById("riwayatBersih");
  kotakRiwayat.textContent = "";
  const riwayat = await ambilRiwayatBersih();
  if (!renderTerbaru("bersih", idRender)) return;
  if (riwayat.length === 0) {
    kotakRiwayat.textContent = tr("bersih.riwayatKosong");
  } else {
    const judulRiwayat = document.createElement("div");
    judulRiwayat.textContent = tr("bersih.riwayat");
    kotakRiwayat.append(judulRiwayat);
    for (const r of riwayat.slice(0, 5)) {
      const baris = document.createElement("div");
      baris.textContent =
        "• " + formatWaktu(r.waktu) + " · " + tr("bersih.sumber." + r.sumber) + " · " + tr("bersih.cookieDihapus", { n: r.jumlah });
      kotakRiwayat.append(baris);
    }
  }
  tampilkanStatus();
}

document.getElementById("tombolBersihkanSekarang").addEventListener("click", async () => {
  const daftar = await ambilHapusSaatBuka();
  if (daftar.length === 0) return;
  const peringatan = daftar.some((x) => x.mode === "semua") ? tr("bersih.konfSemua") : "";
  if (!confirm(tr("bersih.konf", { n: daftar.length }) + peringatan)) return;
  const jumlah = await bersihkanCookieTerpilih("manual");
  document.getElementById("pesanBersih").textContent = tr("bersih.hasil", { n: jumlah });
  tampilkanBersih();
});

document.getElementById("tombolDarurat").addEventListener("click", async () => {
  const terdeteksi = await daftarSitusDarurat();
  const pesan = document.getElementById("pesanBersih");
  if (terdeteksi.length === 0) {
    pesan.textContent = tr("darurat.kosong");
    return;
  }
  if (!confirm(tr("darurat.konf", { n: terdeteksi.length }))) return;
  const hasil = await keluarkanSemuaLogin();
  pesan.textContent = tr("darurat.hasil", { c: hasil.cookie, n: hasil.situs });
  tampilkanBersih();
});

// ---------- Kartu status pemantauan ----------

// keadaan: "ok" (hijau ✓), "belum" (abu-abu ○, belum ada data), atau "awas" (oranye !).
function barisStatus(keadaan, teks) {
  const tingkat = keadaan === true || keadaan === "ok" ? "ok" : keadaan === "belum" ? "belum" : "awas";
  const ikon = tingkat === "ok" ? "✓" : tingkat === "belum" ? "○" : "!";
  const baris = document.createElement("div");
  baris.className = "status-baris " + tingkat;
  const tanda = document.createElement("span");
  tanda.className = "tanda";
  tanda.setAttribute("aria-hidden", "true");
  tanda.textContent = ikon;
  const isi = document.createElement("span");
  isi.textContent = teks;
  baris.append(tanda, isi);
  return baris;
}

async function tampilkanStatus() {
  const idRender = mulaiRender("status");
  const wadah = document.getElementById("barisStatus");
  const kartu = wadah.closest ? wadah.closest("section.status") : wadah.parentElement;
  const sekarang = Date.now();

  const [dilihat, terdeteksi, daftarOto, daftarTabTutup, izinNotif] = await Promise.all([
    ambilCookieTerakhirDilihat(),
    cariSitusCookieLogin(),
    ambilHapusSaatBuka(),
    ambilHapusSaatTabTutup(),
    chrome.notifications.getPermissionLevel().catch(() => "granted"),
  ]);
  if (!renderTerbaru("status", idRender)) return;
  const jumlahOto = new Set(daftarOto.map((x) => x.situs).concat(daftarTabTutup)).size;

  const adaData = dilihat > 0;
  if (kartu) {
    kartu.className = "status " + (izinNotif === "denied" ? "awas" : adaData ? "ok" : "belum");
  }

  wadah.textContent = "";
  wadah.append(barisStatus(adaData ? "ok" : "belum", adaData ? tr("status.aktif") : tr("status.belumData")));
  wadah.append(
    adaData
      ? barisStatus("ok", tr("status.cookieDilihat", { w: waktuSingkat(dilihat, sekarang) }))
      : barisStatus("belum", tr("status.cookieBelum"))
  );

  const jumlahCookie = terdeteksi.reduce((total, x) => total + x.jumlah, 0);
  wadah.append(
    barisStatus(
      adaData || jumlahCookie > 0 ? "ok" : "belum",
      tr("status.login", { n: jumlahCookie, m: terdeteksi.length })
    )
  );
  wadah.append(
    jumlahOto > 0
      ? barisStatus("ok", tr("status.oto", { k: jumlahOto }))
      : barisStatus("belum", tr("status.otoMati"))
  );

  wadah.append(
    izinNotif === "denied"
      ? barisStatus("awas", tr("status.notifBlokir"))
      : barisStatus("ok", tr("status.notifOk"))
  );
}

// ---------- Bahasa ----------

// Mengisi semua teks tetap di popup.html sesuai bahasa aktif (pakai textContent).
function terapkanTeksStatis() {
  document.documentElement.lang = bahasaAktif;
  for (const el of document.querySelectorAll("[data-i18n]")) el.textContent = tr(el.dataset.i18n);
  for (const el of document.querySelectorAll("[data-i18n-placeholder]")) el.placeholder = tr(el.dataset.i18nPlaceholder);
  for (const el of document.querySelectorAll("[data-i18n-aria]")) el.setAttribute("aria-label", tr(el.dataset.i18nAria));
  for (const el of document.querySelectorAll("[data-bahasa]")) {
    el.setAttribute("aria-pressed", el.dataset.bahasa === bahasaAktif ? "true" : "false");
  }
}

// Menggambar ulang semua bagian yang isinya dibuat oleh kode.
function renderSemua() {
  terapkanTeksStatis();
  tampilkanStatus();
  tampilkanPeringatan();
  tampilkanEkstensi();
  tampilkanBersih(true);
  tampilkanDaftarPutih();
}

for (const tombol of document.querySelectorAll("[data-bahasa]")) {
  tombol.addEventListener("click", async () => {
    if (tombol.dataset.bahasa === bahasaAktif) return;
    await simpanBahasa(tombol.dataset.bahasa);
    // Pesan dan hasil pemindaian lama masih memakai bahasa sebelumnya, jadi dikosongkan.
    for (const id of ["pesanBersih", "pesanDaftarPutih", "hasilPindai"]) {
      document.getElementById(id).textContent = "";
    }
    renderSemua();
  });
}

// ---------- Jalankan saat popup dibuka ----------

muatBahasa().then(renderSemua);
