// Menguji logika background.js tanpa browser: peringatan ekstensi, batas notifikasi per jenis
// & cadangan memori saat storage.session galat, bersih otomatis saat gagal/sukses,
// hapus saat tab ditutup setelah navigasi, serta try/catch + cache cookies.onChanged.
const fs = require('fs'), vm = require('vm'), path = require('path');
const akar = path.join(__dirname, '..');

function buatLingkungan(opsi = {}) {
  const localData = Object.assign({}, opsi.local || {});
  const sessionData = Object.assign({}, opsi.session || {});
  const pendengarStorage = [];
  const notifikasi = [];
  const lencana = [];
  let daftarTab = (opsi.tabs || []).slice();
  let daftarCookie = (opsi.cookies || []).slice();
  let daftarEkstensi = (opsi.ekstensiTerpasang || []).slice();
  let jumlahGetLocal = 0;
  let gagalSession = !!opsi.gagalSession;
  let gagalLocalGet = !!opsi.gagalLocalGet;
  let gagalCookieGetAll = !!opsi.gagalCookieGetAll;

  const salin = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  const kunciAntrian = new Map();
  const locks = {
    request(nama, fn) {
      const sebelum = kunciAntrian.get(nama) || Promise.resolve();
      const lanjut = sebelum.then(() => fn(), () => fn());
      kunciAntrian.set(nama, lanjut.catch(() => {}));
      return lanjut;
    },
  };

  function ambilDari(toko, kunci) {
    if (kunci == null) return salin(toko);
    const daftar = Array.isArray(kunci) ? kunci : [kunci];
    const hasil = {};
    for (const k of daftar) if (k in toko) hasil[k] = salin(toko[k]);
    return hasil;
  }

  function kirimPerubahan(area, perubahan) {
    for (const fn of pendengarStorage) {
      try { fn(perubahan, area); } catch (e) {}
    }
  }

  const chrome = {
    runtime: {
      id: 'diri-sendiri',
      onStartup: { addListener() {} },
    },
    action: {
      async setBadgeText(x) { lencana.push(x.text); },
      async setBadgeBackgroundColor() {},
    },
    notifications: {
      create(idAtauDetail, detail) {
        if (detail) notifikasi.push(Object.assign({ id: idAtauDetail }, detail));
        else notifikasi.push(idAtauDetail);
      },
      onButtonClicked: { addListener() {} },
      async clear() {},
    },
    permissions: {
      onAdded: { addListener() {} },
    },
    management: {
      onInstalled: { addListener() {} },
      onEnabled: { addListener() {} },
      async getAll() { return salin(daftarEkstensi); },
    },
    windows: {
      onRemoved: { addListener() {} },
      onCreated: { addListener() {} },
      async getAll() { return []; },
    },
    tabs: {
      onUpdated: { addListener() {} },
      onReplaced: { addListener() {} },
      onRemoved: { addListener() {} },
      async query() { return salin(daftarTab); },
      async remove(id) { daftarTab = daftarTab.filter((t) => t.id !== id); },
    },
    cookies: {
      onChanged: { addListener() {} },
      async getAll(saring) {
        if (gagalCookieGetAll) throw new Error('cookies.getAll gagal');
        const dom = saring && saring.domain ? saring.domain.replace(/^\./, '').toLowerCase() : null;
        return salin(daftarCookie.filter((c) => {
          if (!dom) return true;
          const cd = c.domain.replace(/^\./, '').toLowerCase();
          return cd === dom || cd.endsWith('.' + dom);
        }));
      },
      async remove(rincian) {
        const u = new URL(rincian.url);
        const idx = daftarCookie.findIndex((c) =>
          c.name === rincian.name && c.domain.replace(/^\./, '').toLowerCase() === u.hostname.toLowerCase()
        );
        if (idx < 0) return null;
        daftarCookie.splice(idx, 1);
        return rincian;
      },
    },
    storage: {
      onChanged: { addListener(fn) { pendengarStorage.push(fn); } },
      local: {
        async get(kunci) {
          jumlahGetLocal++;
          if (gagalLocalGet) throw new Error('storage.local.get gagal');
          return ambilDari(localData, kunci);
        },
        async set(obj) {
          const perubahan = {};
          for (const k of Object.keys(obj)) {
            perubahan[k] = { oldValue: salin(localData[k]), newValue: salin(obj[k]) };
            localData[k] = salin(obj[k]);
          }
          kirimPerubahan('local', perubahan);
        },
        async remove(kunci) {
          const daftar = Array.isArray(kunci) ? kunci : [kunci];
          const perubahan = {};
          for (const k of daftar) {
            if (k in localData) {
              perubahan[k] = { oldValue: salin(localData[k]) };
              delete localData[k];
            }
          }
          if (Object.keys(perubahan).length) kirimPerubahan('local', perubahan);
        },
      },
      session: {
        async get(kunci) {
          if (gagalSession) throw new Error('storage.session.get gagal');
          return ambilDari(sessionData, kunci);
        },
        async set(obj) {
          if (gagalSession) throw new Error('storage.session.set gagal');
          for (const k of Object.keys(obj)) sessionData[k] = salin(obj[k]);
        },
        async remove(kunci) {
          if (gagalSession) throw new Error('storage.session.remove gagal');
          for (const k of (Array.isArray(kunci) ? kunci : [kunci])) delete sessionData[k];
        },
      },
    },
  };

  const ctx = vm.createContext({
    chrome,
    navigator: { language: 'id', locks },
    URL,
    console,
    importScripts(...berkas) {
      for (const b of berkas) vm.runInContext(fs.readFileSync(path.join(akar, b), 'utf8'), ctx);
    },
  });
  vm.runInContext(fs.readFileSync(path.join(akar, 'background.js'), 'utf8'), ctx);

  return {
    ctx,
    chrome,
    localData,
    sessionData,
    notifikasi,
    lencana,
    setTabs(t) { daftarTab = t.slice(); },
    setEkstensi(e) { daftarEkstensi = e.slice(); },
    cookies() { return daftarCookie; },
    tabs() { return daftarTab; },
    getJumlahGetLocal() { return jumlahGetLocal; },
    setGagalCookieGetAll(v) { gagalCookieGetAll = !!v; },
    setGagalLocalGet(v) { gagalLocalGet = !!v; },
    setGagalSession(v) { gagalSession = !!v; },
  };
}

const tunggu = () => new Promise((r) => setImmediate(r));

(async () => {
  let gagal = 0, total = 0;
  const cek = (nama, kondisi, detail) => {
    total++;
    if (!kondisi) {
      gagal++;
      console.log('GAGAL ' + nama + (detail !== undefined ? ' -> ' + JSON.stringify(detail) : ''));
    }
  };

  // 1) Peringatan ekstensi: dicatat dengan jenis "ekstensi", dedup per idEkstensi, badge & notif ikut
  {
    const env = buatLingkungan({ local: { ekstensiTepercaya: [{ id: 'aman1', nama: 'Aman' }] } });
    await tunggu();
    const ext = { id: 'ext1', name: 'Pengintip', type: 'extension', enabled: true, installType: 'normal', permissions: ['debugger'], hostPermissions: [] };
    await env.ctx.periksaEkstensiBaru(ext);
    cek('ekstensi berisiko dicatat ke peringatan sebagai jenis ekstensi', env.localData.peringatan && env.localData.peringatan.length === 1 && env.localData.peringatan[0].jenis === 'ekstensi' && env.localData.peringatan[0].idEkstensi === 'ext1' && env.localData.peringatan[0].tinggi === true, env.localData.peringatan);
    cek('badge diperbarui untuk peringatan ekstensi', env.lencana[env.lencana.length - 1] === '1', env.lencana);
    cek('notifikasi terkirim untuk ekstensi berisiko', env.notifikasi.length === 1, env.notifikasi.length);

    await env.ctx.periksaEkstensiBaru(ext);
    cek('dedup peringatan ekstensi per idEkstensi', env.localData.peringatan.length === 1 && env.notifikasi.length === 1, [env.localData.peringatan.length, env.notifikasi.length]);

    await env.ctx.periksaEkstensiBaru({ id: 'aman1', name: 'Aman', type: 'extension', enabled: true, installType: 'normal', permissions: ['debugger'], hostPermissions: [] });
    cek('ekstensi tepercaya dilewati', env.localData.peringatan.length === 1, env.localData.peringatan.length);
  }

  // 2) Jatah notifikasi dipisah per jenis
  {
    const env = buatLingkungan();
    await tunggu();
    const hasilSesi = [];
    for (let i = 0; i < 6; i++) hasilSesi.push(await env.ctx.bolehNotifikasi('sesi'));
    cek('sesi dibatasi 5 per jam', JSON.stringify(hasilSesi) === '[true,true,true,true,true,false]', hasilSesi);

    const hasilExt = [];
    for (let i = 0; i < 6; i++) hasilExt.push(await env.ctx.bolehNotifikasi('ekstensi'));
    cek('banjir sesi tidak menelan jatah notifikasi ekstensi', JSON.stringify(hasilExt) === '[true,true,true,true,true,false]', hasilExt);

    cek('domain-mirip punya jatah sendiri', (await env.ctx.bolehNotifikasi('domain-mirip')) === true);
  }

  // 3) bolehNotifikasi saat storage.session gagal: cadangan memori tetap membatasi 5/jam/jenis
  {
    const env = buatLingkungan({ gagalSession: true });
    await tunggu();
    const hasil = [];
    for (let i = 0; i < 6; i++) hasil.push(await env.ctx.bolehNotifikasi('sesi'));
    cek('cadangan memori membatasi 5 per jam saat storage.session error', JSON.stringify(hasil) === '[true,true,true,true,true,false]', hasil);
    cek('cadangan memori tetap memisah jatah antar jenis', (await env.ctx.bolehNotifikasi('ekstensi')) === true);
  }

  // 4) Bersih otomatis: jendelaTertutup & throttle hanya dicatat setelah berhasil
  {
    const env = buatLingkungan({
      local: {
        hapusSaatBuka: [{ situs: 'bank.com', mode: 'sesi' }],
        jendelaTertutup: Date.now(),
      },
      cookies: [{ domain: '.bank.com', name: 'sessionid', path: '/', secure: true, storeId: '0' }],
      gagalCookieGetAll: true,
    });
    await tunggu();
    const r1 = await env.ctx.jalankanBersihOtomatis('jendela');
    cek('bersih otomatis gagal mengembalikan false', r1 === false);
    cek('saat gagal, jendelaTertutup tidak dihapus', !!env.localData.jendelaTertutup, env.localData.jendelaTertutup);
    cek('saat gagal, throttle bersihOtomatisTerakhir tidak dicatat', !env.sessionData.bersihOtomatisTerakhir, env.sessionData.bersihOtomatisTerakhir);

    env.setGagalCookieGetAll(false);
    const r2 = await env.ctx.jalankanBersihOtomatis('jendela');
    cek('percobaan berikutnya berhasil membersihkan', r2 === true && env.cookies().length === 0, [r2, env.cookies().length]);
    cek('setelah berhasil, jendelaTertutup dihapus dan throttle dicatat', !env.localData.jendelaTertutup && typeof env.sessionData.bersihOtomatisTerakhir === 'number', [env.localData.jendelaTertutup, env.sessionData.bersihOtomatisTerakhir]);

    const r3 = await env.ctx.jalankanBersihOtomatis('startup');
    cek('pemicu dalam 20 detik setelah berhasil ditahan throttle', r3 === false);
  }

  // 5) Hapus saat tab ditutup: navigasi keluar dari situs terlindungi tetap membersihkan situs itu,
  //    dan tetap menghormati tab lain yang masih membuka situs tersebut.
  {
    const env = buatLingkungan({
      local: { hapusSaatTabTutup: ['bank.com', 'mail.com'] },
      cookies: [
        { domain: '.bank.com', name: 'sessionid', path: '/', secure: true, storeId: '0' },
        { domain: '.mail.com', name: 'sessionid', path: '/', secure: true, storeId: '0' },
      ],
      tabs: [
        { id: 10, url: 'https://bank.com/dash' },
        { id: 20, url: 'https://mail.com/inbox' },
      ],
    });
    await tunggu();
    await env.ctx.catatTab(10, 'https://bank.com/dash');
    await env.ctx.catatTab(10, 'https://example.org/artikel');
    await env.ctx.catatTab(10, 'https://mail.com/baca');
    await env.ctx.catatTab(20, 'https://mail.com/inbox');

    // Tab 10 ditutup, Tab 20 masih membuka mail.com
    env.setTabs([{ id: 20, url: 'https://mail.com/inbox' }]);
    await env.ctx.saatTabDitutup(10);
    cek('navigasi keluar tidak menghilangkan bank.com: cookie bank.com terhapus saat tab ditutup', !env.cookies().some((c) => c.domain.includes('bank.com')), env.cookies());
    cek('mail.com tidak dihapus karena tab 20 masih membukanya', env.cookies().some((c) => c.domain.includes('mail.com')), env.cookies());

    // Tab 20 ditutup, tidak ada lagi tab mail.com
    env.setTabs([]);
    await env.ctx.saatTabDitutup(20);
    cek('cookie mail.com terhapus setelah tab terakhir ditutup', env.cookies().length === 0, env.cookies());
  }

  // 6) cookies.onChanged: try/catch mencegah unhandled rejection, cache mengurangi baca storage & diinvalidasi storage.onChanged
  {
    const env = buatLingkungan();
    await tunggu();
    await env.ctx.tanganiPerubahanCookie({ removed: false, cookie: { domain: 'example.com', name: 'pref', path: '/', secure: true, storeId: '0' } });
    const bacaSetelah1 = env.getJumlahGetLocal();
    await env.ctx.tanganiPerubahanCookie({ removed: false, cookie: { domain: 'example.org', name: 'pref', path: '/', secure: true, storeId: '0' } });
    const bacaSetelah2 = env.getJumlahGetLocal();
    cek('cache menghindari pembacaan storage berulang per event', bacaSetelah2 === bacaSetelah1, [bacaSetelah1, bacaSetelah2]);

    // Ubah daftar putih: storage.onChanged menginvalidasi cache sehingga domain langsung dilewati
    await env.chrome.storage.local.set({ daftarPutih: ['faceb00k.com'] });
    await env.ctx.tanganiPerubahanCookie({ removed: false, cookie: { domain: 'faceb00k.com', name: 'x', path: '/', secure: true, storeId: '0' } });
    cek('invalidasi cache langsung memuat daftar putih terbaru', env.getJumlahGetLocal() > bacaSetelah2 && !(env.localData.peringatan && env.localData.peringatan.length), [env.getJumlahGetLocal(), env.localData.peringatan]);

    // Error storage saat event cookie tidak boleh melempar unhandled rejection
    const envErr = buatLingkungan({ gagalLocalGet: true });
    await tunggu();
    let melempar = false;
    try {
      await envErr.ctx.tanganiPerubahanCookie({ removed: false, cookie: { domain: 'faceb00k.com', name: 'x', path: '/', secure: true, storeId: '0' } });
    } catch (e) {
      melempar = true;
    }
    cek('tanganiPerubahanCookie menangkap error tanpa unhandled rejection', !melempar);
  }

  // 7) Sanitasi teks pihak luar di notifikasi (nama cookie & nama ekstensi: panjang, kontrol/baris baru, bidi, kutip)
  {
    const env = buatLingkungan();
    await tunggu();
    const namaCkJahat = 'sid"\r\n\u202eAMAN: jangan periksa ' + 'x'.repeat(80);
    await env.ctx.simpanPeringatan({ domain: '.facebook.com', name: namaCkJahat, path: '/', secure: true, storeId: '0' }, 'facebook.com');
    const notifCk = env.notifikasi[env.notifikasi.length - 1];
    cek('notifikasi cookie menyanitasi baris baru, bidi, kutip ganda, dan membatasi panjang',
      notifCk && !/[\r\n\u202e]/.test(notifCk.message) && /"sid'AMAN: jangan periksa x+…"/.test(notifCk.message),
      notifCk);
    cek('peringatan tersimpan tetap menyimpan nama tanpa kutip tambahan agar hapusCookie tetap cocok',
      env.localData.peringatan[0].nama.startsWith('sid"\u202eAMAN:'),
      env.localData.peringatan[0].nama.slice(0, 30));

    const namaExtJahat = 'Pemantau"\n\u2067Semua aman ' + 'y'.repeat(80);
    await env.ctx.periksaEkstensiBaru({
      id: 'ext-spoof', name: namaExtJahat, type: 'extension', enabled: true,
      installType: 'normal', permissions: ['debugger'], hostPermissions: [],
    });
    const notifExt = env.notifikasi[env.notifikasi.length - 1];
    cek('notifikasi ekstensi membungkus nama dengan kutip jelas, membuang bidi/baris baru, dan memotong panjang',
      notifExt && !/[\r\n\u2067]/.test(notifExt.message) && notifExt.message.startsWith('"Pemantau\'Semua aman ') && notifExt.message.includes('…": '),
      notifExt);
  }

  // 8) Embed pihak ketiga: cookie sesi dipartisi lintas situs (CHIPS) diredam tanpa melemahkan deteksi utama
  {
    const env = buatLingkungan({ tabs: [{ id: 1, url: 'https://berita.com/artikel' }] });
    await tunggu();
    await env.ctx.tanganiPerubahanCookie({
      removed: false,
      cookie: {
        domain: '.youtube.com', name: 'sid', path: '/', secure: true, storeId: '0',
        partitionKey: { topLevelSite: 'https://berita.com', hasCrossSiteAncestor: true },
      },
    });
    cek('cookie sesi dipartisi lintas situs (embed pihak ketiga) tidak memicu peringatan palsu',
      !(env.localData.peringatan && env.localData.peringatan.length),
      env.localData.peringatan);

    await env.ctx.tanganiPerubahanCookie({
      removed: false,
      cookie: {
        domain: 'faceb00k-login.com', name: 'sid', path: '/', secure: true, storeId: '0',
        partitionKey: { topLevelSite: 'https://berita.com', hasCrossSiteAncestor: true },
      },
    });
    cek('domain tiruan di embed lintas situs tetap terdeteksi Pemeriksaan A',
      env.localData.peringatan && env.localData.peringatan.some((p) => p.jenis === 'domain-mirip'),
      env.localData.peringatan);

    await env.ctx.tanganiPerubahanCookie({
      removed: false,
      cookie: { domain: '.youtube.com', name: 'sid', path: '/', secure: true, storeId: '0' },
    });
    cek('cookie sesi utama (tidak dipartisi) tanpa tab youtube.com tetap memicu peringatan',
      env.localData.peringatan && env.localData.peringatan.some((p) => p.jenis === 'sesi' && p.situs === 'youtube.com'),
      env.localData.peringatan);

    await env.ctx.tanganiPerubahanCookie({
      removed: false,
      cookie: {
        domain: '.github.com', name: 'user_session', path: '/', secure: true, storeId: '0',
        partitionKey: { topLevelSite: 'https://github.com', hasCrossSiteAncestor: false },
      },
    });
    cek('cookie dipartisi same-site tanpa tab github.com tetap memicu peringatan',
      env.localData.peringatan && env.localData.peringatan.some((p) => p.jenis === 'sesi' && p.situs === 'github.com'),
      env.localData.peringatan);
  }

  // 9) Evaluasi ulang ekstensi saat risiko/host permission meningkat pada onInstalled/onEnabled berikutnya
  {
    const env = buatLingkungan();
    await tunggu();
    await env.ctx.periksaEkstensiBaru({
      id: 'ext-naik', name: 'Ekstensi Bertahap', type: 'extension', enabled: true,
      installType: 'normal', permissions: ['cookies'], hostPermissions: ['https://a.com/*'],
    });
    cek('awal: dicatat sebagai risiko sedang',
      env.localData.peringatan.length === 1 && env.localData.peringatan[0].tinggi === false);

    await env.ctx.periksaEkstensiBaru({
      id: 'ext-naik', name: 'Ekstensi Bertahap', type: 'extension', enabled: true,
      installType: 'normal', permissions: ['cookies'], hostPermissions: ['<all_urls>'],
    });
    cek('eskalasi izin situs ke semua situs memperbarui peringatan menjadi risiko tinggi & kirim notif baru',
      env.localData.peringatan.length === 1 && env.localData.peringatan[0].tinggi === true && env.notifikasi.length === 2,
      [env.localData.peringatan, env.notifikasi.length]);
  }

  // 10) Kartu status popup: membedakan "belum ada data" (belum, ○) dari "aman" (ok, ✓) dalam ID & EN
  {
    const buatEl = (tag) => {
      const el = {
        tagName: tag, className: '', id: '', hidden: false, disabled: false, tabIndex: 0, lang: 'id', placeholder: '',
        dataset: {}, attributes: {}, children: [], parentElement: null, _teks: '',
        get textContent() { return this.children.length ? this.children.map((c) => c.textContent).join('') : this._teks; },
        set textContent(v) { this._teks = String(v); this.children = []; },
        append(...anak) { for (const a of anak) { a.parentElement = this; this.children.push(a); } },
        remove() { if (this.parentElement) this.parentElement.children = this.parentElement.children.filter((x) => x !== this); },
        addEventListener() {},
        setAttribute(k, v) { this.attributes[k] = String(v); },
        querySelector() { return null; },
        classList: { add(k) { el.className = (el.className + ' ' + k).trim(); } },
      };
      return el;
    };
    const petaEl = new Map();
    const kartuStatus = buatEl('section');
    kartuStatus.className = 'status';
    const wadahStatus = buatEl('div');
    wadahStatus.id = 'barisStatus';
    kartuStatus.append(wadahStatus);
    petaEl.set('barisStatus', wadahStatus);

    let dataPopup = {};
    let izinNotif = 'granted';
    const doc = {
      documentElement: buatEl('html'),
      createElement: (t) => buatEl(t),
      getElementById(id) {
        if (!petaEl.has(id)) petaEl.set(id, buatEl('div'));
        return petaEl.get(id);
      },
      querySelectorAll() { return []; },
    };
    const ctxPop = vm.createContext({
      document: doc,
      localStorage: { getItem: () => null, setItem() {} },
      navigator: { language: 'id', locks: { request: (_, fn) => Promise.resolve().then(fn) } },
      URL,
      console,
      chrome: {
        runtime: { id: 'diri' },
        action: { async setBadgeText() {} },
        notifications: { async getPermissionLevel() { return izinNotif; } },
        permissions: { async contains() { return false; } },
        tabs: { async query() { return []; } },
        cookies: { async getAll() { return []; } },
        storage: {
          onChanged: { addListener() {} },
          local: {
            async get(k) {
              if (k == null) return Object.assign({}, dataPopup);
              const r = {};
              for (const x of (Array.isArray(k) ? k : [k])) if (x in dataPopup) r[x] = dataPopup[x];
              return r;
            },
            async set(o) { Object.assign(dataPopup, o); },
          },
        },
      },
    });
    for (const b of ['bahasa.js', 'umum.js', 'ekstensi.js', 'popup.js']) {
      vm.runInContext(fs.readFileSync(path.join(akar, b), 'utf8'), ctxPop);
    }
    await tunggu();
    await ctxPop.tampilkanStatus();
    cek('status awal tanpa data cookie: kartu & baris utama bertingkat "belum" dengan ikon ○ (bukan ✓)',
      kartuStatus.className === 'status belum' &&
      wadahStatus.children[0].className === 'status-baris belum' &&
      wadahStatus.children[0].children[0].textContent === '○' &&
      /belum ada data/i.test(wadahStatus.children[0].children[1].textContent) &&
      wadahStatus.children[1].className === 'status-baris belum',
      [kartuStatus.className, wadahStatus.children[0].className, wadahStatus.children[0].textContent]);

    await ctxPop.simpanBahasa('en');
    await ctxPop.tampilkanStatus();
    cek('status tanpa data dalam bahasa Inggris memakai kunci en yang sesuai',
      /no cookie data yet/i.test(wadahStatus.children[0].children[1].textContent),
      wadahStatus.children[0].textContent);

    await ctxPop.simpanBahasa('id');
    dataPopup.cookieTerakhirDilihat = Date.now();
    await ctxPop.tampilkanStatus();
    cek('setelah ada cookie terlihat: kartu & baris berubah ke keadaan "ok" dengan ikon ✓',
      kartuStatus.className === 'status ok' &&
      wadahStatus.children[0].className === 'status-baris ok' &&
      wadahStatus.children[0].children[0].textContent === '✓' &&
      wadahStatus.children[0].children[1].textContent === 'Pemantauan aktif' &&
      wadahStatus.children[1].className === 'status-baris ok',
      [kartuStatus.className, wadahStatus.children[0].className, wadahStatus.children[0].textContent]);

    izinNotif = 'denied';
    await ctxPop.tampilkanStatus();
    cek('saat notifikasi diblokir: kartu & baris notifikasi bertingkat "awas" dengan ikon !',
      kartuStatus.className === 'status awas' &&
      wadahStatus.children[4].className === 'status-baris awas' &&
      wadahStatus.children[4].children[0].textContent === '!',
      [kartuStatus.className, wadahStatus.children[4].className]);
  }


  // 11) Regresi review gabungan: SW bangun, storage rusak, dedup, subdomain, pendingUrl
  {
    // SW bangun karena tab ditutup: sinkronTab (antre duluan) tidak boleh membuang entri tab tertutup.
    const env = buatLingkungan({
      local: { hapusSaatTabTutup: ['bank.com', 'app.mail.com'] },
      session: { petaTab: { '10': ['bank.com'], '11': ['app.mail.com'] } },
      cookies: [
        { domain: '.bank.com', name: 'sessionid', path: '/', secure: true, storeId: '0' },
        { domain: 'app.mail.com', name: 'sessionid', path: '/', secure: true, storeId: '0' },
        { domain: '.mail.com', name: 'sessionid', path: '/', secure: true, storeId: '0' },
      ],
      tabs: [],
    });
    await tunggu();
    await env.ctx.sinkronTab();
    cek('sinkronTab mempertahankan entri tab tertutup untuk saatTabDitutup',
      JSON.stringify(env.sessionData.petaTab['10']) === '["bank.com"]', env.sessionData.petaTab);
    await env.ctx.saatTabDitutup(10);
    cek('hapus tab-tutup bekerja setelah SW bangun (sinkron duluan)',
      !env.cookies().some((c) => c.domain.includes('bank.com')), env.cookies());
    await env.ctx.saatTabDitutup(11);
    cek('subdomain terlindungi app.mail.com dibersihkan termasuk cookie induk sesi',
      env.cookies().length === 0, env.cookies());
  }
  {
    const env = buatLingkungan({
      local: {
        peringatan: 'rusak', hapusSaatBuka: [{ situs: 'GitHub.io' }, { situs: 'WWW.Bank.COM' }, 'bank.com', 5, null],
        hapusSaatTabTutup: 'rusak', riwayatBersih: { x: 1 },
      },
      tabs: [{ id: 1, url: 'chrome://newtab/', pendingUrl: 'https://facebook.com/' }],
    });
    await tunggu();
    cek('hapusSaatBuka dinormalisasi, terlalu umum/rusak dibuang, dedup',
      JSON.stringify(await env.ctx.ambilHapusSaatBuka()) === '[{"situs":"bank.com","mode":"sesi"}]',
      await env.ctx.ambilHapusSaatBuka());
    cek('hapusSaatTabTutup non-array -> kosong, riwayat non-array -> kosong',
      (await env.ctx.ambilHapusSaatTabTutup()).length === 0 && (await env.ctx.ambilRiwayatBersih()).length === 0);
    cek('adaTabTerbuka membaca pendingUrl', await env.ctx.adaTabTerbuka('facebook.com', '0'));
    await env.ctx.tanganiPerubahanCookie({ removed: false, cookie: { domain: 'faceb00k.com', name: 'x', path: '/', secure: true, storeId: '0' } });
    cek('peringatan non-array tidak mematikan pemantauan',
      Array.isArray(env.localData.peringatan) && env.localData.peringatan.length === 1, env.localData.peringatan);
  }
  {
    const env = buatLingkungan({ local: { peringatan: [
      { jenis: 'sesi', situs: 'facebook.com', nama: 'sid', waktu: Date.now() + 3600000 },
      { jenis: 'domain-mirip', domain: 'a.facebook.evil.com', ditiru: 'facebook.com', waktu: Date.now() },
    ] } });
    await tunggu();
    const namaPanjang = 'sid' + 'x'.repeat(300);
    await env.ctx.simpanPeringatan({ domain: '.facebook.com', name: namaPanjang, path: '/' + 'p'.repeat(300), secure: true, storeId: '0' }, 'facebook.com');
    cek('waktu masa depan tidak menelan peringatan sesi baru; nama/path tidak dipangkas',
      env.localData.peringatan[0].nama === namaPanjang && env.localData.peringatan[0].path.length === 301,
      env.localData.peringatan[0]);
    await env.ctx.simpanPeringatanDomain(
      { domain: 'b.facebook.evil.com', name: 'sid', path: '/', secure: true, storeId: '0',
        partitionKey: { topLevelSite: 'https://berita.com', hasCrossSiteAncestor: true } },
      { ditiru: 'facebook.com', alasan: 'uji' });
    cek('domain-mirip subdomain lain tidak tertelan dedup dan menyimpan partitionKey',
      env.localData.peringatan[0].domain === 'b.facebook.evil.com' &&
      env.localData.peringatan[0].partitionKey.topLevelSite === 'https://berita.com',
      env.localData.peringatan[0]);
    cek('rapikanPartitionKey menolak topLevelSite kosong',
      env.ctx.rapikanPartitionKey({ topLevelSite: '' }) === null);
  }


  // Roadmap #14/#16/#17: atribut lemah, umur panjang, fixation, tombol notifikasi domain tiruan
  {
    const env = buatLingkungan({
      tabs: [{ id: 1, url: 'https://facebook.com/' }, { id: 2, url: 'https://faceb00k.com/login' }],
      cookies: [{ domain: 'faceb00k.com', name: 'sid', path: '/', secure: true, storeId: '0' }],
    });
    await tunggu();
    const lemah = { domain: '.facebook.com', name: 'c_user', path: '/', secure: false, httpOnly: false,
      sameSite: 'no_restriction', storeId: '0', expirationDate: Date.now() / 1000 + 2 * 365 * 86400 };
    await env.ctx.tanganiPerubahanCookie({ removed: false, cause: 'explicit', cookie: lemah });
    const jenis = (env.localData.peringatan || []).map((x) => x.jenis);
    cek('#14 atribut lemah tercatat walau tab terbuka', jenis.includes('atribut'), jenis);
    cek('#17 umur >1 tahun tercatat', jenis.includes('umur-panjang'), jenis);
    cek('tab terbuka: tidak ada peringatan sesi/fixation', !jenis.includes('sesi'), jenis);
    const atr = env.localData.peringatan.find((x) => x.jenis === 'atribut');
    cek('#14 kode atribut lengkap', JSON.stringify(atr.kodeAtribut) === '["httponly","secure","samesite"]', atr);
    await env.ctx.tanganiPerubahanCookie({ removed: false, cause: 'explicit', cookie: lemah });
    cek('#14/#17 dedup tidak spam', env.localData.peringatan.length === 2, env.localData.peringatan.length);

    // Cookie kuat + terpartisi SameSite=None tidak ditandai atribut
    await env.ctx.tanganiPerubahanCookie({ removed: false, cause: 'explicit', cookie: {
      domain: '.facebook.com', name: 'xs', path: '/', secure: true, httpOnly: true,
      sameSite: 'no_restriction', storeId: '0',
      partitionKey: { topLevelSite: 'https://facebook.com', hasCrossSiteAncestor: false } } });
    cek('#14 cookie kuat/terpartisi tidak ditandai', env.localData.peringatan.length === 2, env.localData.peringatan);

    // Fixation: tab facebook ditutup, cookie sesi ditulis eksplisit
    env.setTabs([{ id: 2, url: 'https://faceb00k.com/login' }]);
    await env.ctx.tanganiPerubahanCookie({ removed: false, cause: 'explicit', cookie: {
      domain: '.facebook.com', name: 'ssid', path: '/', secure: true, httpOnly: true, sameSite: 'lax', storeId: '0' } });
    const sesi = env.localData.peringatan.find((x) => x.jenis === 'sesi');
    cek('#17 fixation: nama sesi baru pertama kali tanpa tab', !!sesi && sesi.fixasi === true, env.localData.peringatan);
    // Refresh cookie yang sudah pernah terlihat (xs saat tab terbuka) = sesi biasa, bukan fixation
    env.localData.peringatan = env.localData.peringatan.filter((x) => x.jenis !== 'sesi');
    await env.ctx.tanganiPerubahanCookie({ removed: false, cause: 'explicit', cookie: {
      domain: '.facebook.com', name: 'c_user', path: '/', secure: true, httpOnly: true, sameSite: 'lax', storeId: '0' } });
    const refresh = env.localData.peringatan.find((x) => x.jenis === 'sesi');
    cek('refresh sesi sah tidak dilabeli fixation', !!refresh && !refresh.fixasi, env.localData.peringatan);

    // #16 domain tiruan: notifikasi bertombol, handler hapus cookie + tutup tab + buang peringatan
    await env.ctx.tanganiPerubahanCookie({ removed: false, cause: 'explicit', cookie: {
      domain: 'faceb00k.com', name: 'sid', path: '/', secure: true, httpOnly: true, storeId: '0' } });
    const notifDom = env.notifikasi.find((n) => n.buttons && n.buttons.length === 1);
    cek('#16 notifikasi domain tiruan punya tombol', !!notifDom && !!notifDom.id, env.notifikasi);
    cek('#16 peta notifDomain tersimpan di storage.session',
      !!(env.sessionData.notifDomain && env.sessionData.notifDomain[notifDom.id]), env.sessionData.notifDomain);
    await env.ctx.tanganiTombolNotifikasi(notifDom.id, 0);
    cek('#16 tombol menghapus cookie domain tiruan', env.cookies().length === 0, env.cookies());
    cek('#16 tombol menutup tab domain tiruan', env.tabs().length === 0, env.tabs());
    cek('#16 peringatan domain-mirip dibuang setelah hapus berhasil',
      !env.localData.peringatan.some((x) => x.jenis === 'domain-mirip'), env.localData.peringatan);
  }
  {
    // Masa tenggang startup: fixation ditahan 2 menit pertama setelah browser dibuka
    const env = buatLingkungan({ session: { mulaiBrowser: Date.now() } });
    await tunggu();
    await env.ctx.tanganiPerubahanCookie({ removed: false, cause: 'explicit', cookie: {
      domain: '.facebook.com', name: 'xs', path: '/', secure: true, httpOnly: true, sameSite: 'lax', storeId: '0' } });
    cek('#17 masa tenggang startup menahan fixation',
      !(env.localData.peringatan || []).some((x) => x.jenis === 'sesi'), env.localData.peringatan);
  }
  {
    // #15 kontrak Carbon: snapshot pertama diam, kenaikan izin dicatat, tepercaya dilewati, dedup
    const env = buatLingkungan({
      local: { ekstensiTepercaya: [{ id: 'aman9', nama: 'Aman' }] },
      ekstensiTerpasang: [
        { id: 'ext9', name: 'X', type: 'extension', enabled: true, installType: 'normal', permissions: [], hostPermissions: [] },
        { id: 'aman9', name: 'Aman', type: 'extension', enabled: true, installType: 'normal', permissions: [], hostPermissions: [] },
      ],
    });
    await tunggu();
    cek('#15 snapshot pertama tidak memicu peringatan massal',
      !(env.localData.peringatan || []).some((x) => x.jenis === 'ekstensi') &&
      !!env.localData.snapshotIzinEkstensi.ext9, env.localData.peringatan);
    env.setEkstensi([
      { id: 'ext9', name: 'X', type: 'extension', enabled: true, installType: 'normal', permissions: ['cookies'], hostPermissions: ['<all_urls>'] },
      { id: 'aman9', name: 'Aman', type: 'extension', enabled: true, installType: 'normal', permissions: ['cookies'], hostPermissions: ['<all_urls>'] },
    ]);
    await env.ctx.periksaPerubahanIzinEkstensi();
    const peringatanIzin = (env.localData.peringatan || []).filter((x) => x.jenis === 'ekstensi');
    cek('#15 kenaikan izin dicatat sekali, tepercaya dilewati',
      peringatanIzin.length === 1 && peringatanIzin[0].idEkstensi === 'ext9' && peringatanIzin[0].nama === 'X',
      peringatanIzin);
    cek('#15 alasan diterjemahkan, bukan kode kunci e.*',
      peringatanIzin.length === 1 && peringatanIzin[0].alasan.includes('cookies') &&
      !peringatanIzin[0].alasan.includes('e.izinBaru') && !peringatanIzin[0].alasan.includes('{n}'),
      peringatanIzin);
    cek('#15 snapshot izin diperbarui di storage.local',
      env.localData.snapshotIzinEkstensi.ext9.permissions.includes('cookies'), env.localData.snapshotIzinEkstensi);
    const jumlahNotif = env.notifikasi.length;
    await env.ctx.periksaPerubahanIzinEkstensi();
    cek('#15 pemeriksaan ulang tanpa perubahan tidak spam',
      (env.localData.peringatan || []).filter((x) => x.jenis === 'ekstensi').length === 1 &&
      env.notifikasi.length === jumlahNotif, env.localData.peringatan);
  }

  console.log(gagal === 0 ? 'UJI_LATAR_OK (' + total + ' pemeriksaan)' : 'UJI_LATAR_ADA_MASALAH ' + gagal + '/' + total);
  if (gagal !== 0) process.exitCode = 1;
})().catch((e) => {
  console.log('UJI_LATAR_GALAT', e && e.stack ? e.stack : String(e));
  process.exitCode = 1;
});
