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
      create(detail) { notifikasi.push(detail); },
    },
    permissions: {
      onAdded: { addListener() {} },
    },
    management: {
      onInstalled: { addListener() {} },
      onEnabled: { addListener() {} },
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
    cookies() { return daftarCookie; },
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

  console.log(gagal === 0 ? 'UJI_LATAR_OK (' + total + ' pemeriksaan)' : 'UJI_LATAR_ADA_MASALAH ' + gagal + '/' + total);
  if (gagal !== 0) process.exitCode = 1;
})().catch((e) => {
  console.log('UJI_LATAR_GALAT', e && e.stack ? e.stack : String(e));
  process.exitCode = 1;
});
