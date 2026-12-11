// Menguji aturan penilaian ekstensi lain (periksaEkstensi) serta snapshot & pembanding izin tanpa browser.
const fs = require('fs'), vm = require('vm'), path = require('path');
const akar = path.join(__dirname, '..');
const kodeBahasa = fs.readFileSync(path.join(akar, 'bahasa.js'), 'utf8');
const kodeUmum = fs.readFileSync(path.join(akar, 'umum.js'), 'utf8');
const kodeEkstensi = fs.readFileSync(path.join(akar, 'ekstensi.js'), 'utf8');
const ctx = { chrome: { runtime: { id: 'diri' }, storage: { local: { get: async () => ({}), set() {} }, onChanged: { addListener() {} } } }, navigator: { language: 'id' } };
vm.createContext(ctx);
vm.runInContext(
  kodeBahasa + kodeUmum + kodeEkstensi +
  ';this.P = periksaEkstensi; this.B = bisaDiperiksa; this.T = ambilEkstensiTepercaya;' +
  'this.S = sidikIzinEkstensi; this.BS = buatSnapshotIzin; this.RS = rapikanSnapshotIzin;' +
  'this.BD = bandingkanSidikIzin; this.BSI = bandingkanSnapshotIzin; this.K = KAMUS;',
  ctx
);
let gagal = 0, total = 0;
const cek = (nama, kondisi, d) => { total++; if (!kondisi) { gagal++; console.log('GAGAL ' + nama + ' -> ' + JSON.stringify(d)); } };
const p = (info) => ctx.P(Object.assign({ permissions: [], hostPermissions: [], installType: 'normal' }, info));

cek('biasa tanpa izin: aman', p({}).alasan.length === 0);
cek('cookies tanpa host permission: bukan risiko (false positive)', (() => { const h = p({ permissions: ['cookies'], hostPermissions: [] }); return h.alasan.length === 0 && !h.tinggi; })());
cek('cookies + semua situs: tinggi', p({ permissions: ['cookies'], hostPermissions: ['<all_urls>'] }).tinggi === true);
cek('cookies situs tertentu: sedang', (() => { const h = p({ permissions: ['cookies'], hostPermissions: ['https://a.com/*'] }); return h.alasan.length === 1 && !h.tinggi; })());
cek('debugger: tinggi (tanpa host sekalipun)', (() => { const h = p({ permissions: ['debugger'] }); return h.alasan.length === 1 && h.tinggi && /debugger/.test(h.alasan[0]); })());
cek('proxy: tinggi (tanpa host sekalipun)', (() => { const h = p({ permissions: ['proxy'] }); return h.alasan.length === 1 && h.tinggi && /proxy/.test(h.alasan[0]); })());
cek('scripting + semua situs: tinggi', (() => { const h = p({ permissions: ['scripting'], hostPermissions: ['<all_urls>'] }); return h.alasan.length === 1 && h.tinggi; })());
cek('scripting tanpa semua situs: tidak ditandai', p({ permissions: ['scripting'], hostPermissions: ['https://a.com/*'] }).alasan.length === 0 && p({ permissions: ['scripting'] }).alasan.length === 0);
cek('declarativeNetRequest + semua situs: tinggi', (() => { const h = p({ permissions: ['declarativeNetRequest'], hostPermissions: ['*://*/*'] }); return h.alasan.length === 1 && h.tinggi; })());
cek('declarativeNetRequestWithHostAccess + semua situs: tinggi', (() => { const h = p({ permissions: ['declarativeNetRequestWithHostAccess'], hostPermissions: ['https://*/*'] }); return h.alasan.length === 1 && h.tinggi; })());
cek('declarativeNetRequest tanpa semua situs: tidak ditandai', p({ permissions: ['declarativeNetRequest'], hostPermissions: ['https://a.com/*'] }).alasan.length === 0 && p({ permissions: ['declarativeNetRequestWithHostAccess'] }).alasan.length === 0);
cek('webRequest + semua situs: tinggi', (() => { const h = p({ permissions: ['webRequest'], hostPermissions: ['<all_urls>'] }); return h.alasan.length === 1 && h.tinggi; })());
cek('webRequest situs tertentu: sedang', (() => { const h = p({ permissions: ['webRequest'], hostPermissions: ['https://a.com/*'] }); return h.alasan.length === 1 && !h.tinggi; })());
cek('webRequestBlocking situs tertentu: sedang', (() => { const h = p({ permissions: ['webRequestBlocking'], hostPermissions: ['https://a.com/*'] }); return h.alasan.length === 1 && !h.tinggi; })());
cek('webRequest tanpa host permission: tidak ditandai', p({ permissions: ['webRequest'] }).alasan.length === 0);
cek('sideload: tinggi', (() => { const h = p({ installType: 'sideload' }); return h.tinggi && /program lain/.test(h.alasan[0]); })());
cek('admin/kebijakan: tinggi', (() => { const h = p({ installType: 'admin' }); return h.tinggi && /kebijakan/.test(h.alasan[0]); })());
cek('nativeMessaging: sedang', (() => { const h = p({ permissions: ['nativeMessaging'] }); return h.alasan.length === 1 && !h.tinggi && /nativeMessaging/.test(h.alasan[0]); })());
cek('development (Load unpacked): ditandai sebagai risiko sedang', (() => { const h = p({ installType: 'development' }); return h.alasan.length === 1 && !h.tinggi && /pengembang|unpacked/i.test(h.alasan[0]); })());
cek('development + cookies semua situs: 2 alasan & risiko tinggi', (() => { const h = p({ installType: 'development', permissions: ['cookies'], hostPermissions: ['<all_urls>'] }); return h.alasan.length === 2 && h.tinggi; })());
cek('other: ditandai sedang', (() => { const h = p({ installType: 'other' }); return h.alasan.length === 1 && !h.tinggi; })());
cek('installType tak dikenal: ditandai sedang', (() => { const h = p({ installType: 'entah' }); return h.alasan.length === 1 && !h.tinggi; })());
cek('normal: tidak ditandai', p({ installType: 'normal' }).alasan.length === 0);
cek('gabungan: sideload + native + cookies semua = 3 alasan', (() => { const h = p({ installType: 'sideload', permissions: ['nativeMessaging', 'cookies'], hostPermissions: ['*://*/*'] }); return h.alasan.length === 3 && h.tinggi; })());
cek('ekstensi ini sendiri tidak diperiksa, yang nonaktif tetap diperiksa', !ctx.B({ type: 'extension', enabled: true, id: 'diri' }) && ctx.B({ type: 'extension', enabled: false, id: 'x' }) && ctx.B({ type: 'extension', enabled: true, id: 'x' }) && !ctx.B(null));

// --- Regresi issue #10 ---
cek('content script semua situs tanpa cookies/scripting: tinggi', (() => { const h = p({ hostPermissions: ['<all_urls>'] }); return h.alasan.length === 1 && h.tinggi && /SEMUA situs/.test(h.alasan[0]); })());
cek('host *.com/* setara semua situs (scripting): tinggi', p({ permissions: ['scripting'], hostPermissions: ['https://*.com/*'] }).tinggi === true);
cek('host *.co.id/* setara semua situs (cookies): tinggi', p({ permissions: ['cookies'], hostPermissions: ['*://*.co.id/*'] }).tinggi === true);
cek('host *.com/* tanpa izin lain: konten tinggi', (() => { const h = p({ hostPermissions: ['https://*.com/*'] }); return h.tinggi && h.alasan.length === 1; })());
cek('scripting target situs terpantau: tinggi', (() => { const h = p({ permissions: ['scripting'], hostPermissions: ['https://*.facebook.com/*'] }); return h.tinggi && /scripting/.test(h.alasan[0]); })());
cek('cookies target situs terpantau persis: tinggi', p({ permissions: ['cookies'], hostPermissions: ['https://google.com/*'] }).tinggi === true);
cek('webRequest target subdomain terpantau: tinggi', p({ permissions: ['webRequest'], hostPermissions: ['https://mail.google.com/*'] }).tinggi === true);
cek('declarativeNetRequest target terpantau: tinggi', p({ permissions: ['declarativeNetRequestWithHostAccess'], hostPermissions: ['https://*.youtube.com/*'] }).tinggi === true);
cek('content script target terpantau saja: sedang', (() => { const h = p({ hostPermissions: ['https://*.instagram.com/*'] }); return h.alasan.length === 1 && !h.tinggi; })());
cek('host mirip tapi bukan terpantau: tidak salah tandai', p({ hostPermissions: ['https://evilfacebook.com/*'] }).alasan.length === 0 && p({ permissions: ['scripting'], hostPermissions: ['https://facebook.com.evil.com/*'] }).alasan.length === 0);
cek('userScripts: tinggi', (() => { const h = p({ permissions: ['userScripts'] }); return h.tinggi && /userScripts/.test(h.alasan[0]); })());
cek('tabCapture: tinggi', p({ permissions: ['tabCapture'] }).tinggi === true);
cek('desktopCapture: tinggi', p({ permissions: ['desktopCapture'] }).tinggi === true);
cek('clipboardRead: sedang', (() => { const h = p({ permissions: ['clipboardRead'] }); return h.alasan.length === 1 && !h.tinggi; })());
cek('history: sedang', (() => { const h = p({ permissions: ['history'] }); return h.alasan.length === 1 && !h.tinggi; })());
cek('downloads: sedang', (() => { const h = p({ permissions: ['downloads'] }); return h.alasan.length === 1 && !h.tinggi; })());
cek('management: sedang', (() => { const h = p({ permissions: ['management'] }); return h.alasan.length === 1 && !h.tinggi; })());
cek('nonaktif berisiko: tetap muncul + penanda nonaktif', (() => { const h = p({ enabled: false, permissions: ['cookies'], hostPermissions: ['<all_urls>'] }); return h.tinggi && h.alasan.length === 2 && /nonaktif/.test(h.alasan[1]); })());
cek('nonaktif tanpa risiko lain: tidak ditandai', p({ enabled: false }).alasan.length === 0);
cek('info rusak: tidak meledak', ctx.P(null).alasan.length === 0 && ctx.P({ permissions: 'cookies', hostPermissions: [42, null] }).alasan.length === 0);

// --- Issue #15: fungsi murni snapshot izin & pembanding perubahan izin ---

// 1) Kemurnian penuh: berjalan tanpa objek chrome, bahasa.js, maupun umum.js
(() => {
  const murni = {};
  vm.createContext(murni);
  vm.runInContext(
    kodeEkstensi + ';this.S = sidikIzinEkstensi; this.BS = buatSnapshotIzin; this.BSI = bandingkanSnapshotIzin;',
    murni
  );
  const lama = murni.BS([{ id: 'ext1', permissions: ['storage'], hostPermissions: [], installType: 'normal', enabled: true }]);
  const baru = [{ id: 'ext1', permissions: ['storage', 'cookies'], hostPermissions: ['<all_urls>'], installType: 'normal', enabled: true }];
  const naik = murni.BSI(lama, baru, ['google.com']);
  cek('murni tanpa chrome API: berjalan dan mendeteksi kenaikan', naik.length === 1 && naik[0].id === 'ext1' && naik[0].tinggi === true, naik);
})();

// 2) Sidik izin satu ekstensi (sidikIzinEkstensi)
(() => {
  const s1 = ctx.S({
    permissions: ['scripting', 'cookies', 'cookies', '', 42, '  storage '],
    hostPermissions: ['HTTPS://*.Google.com/*', ' <ALL_URLS> ', null, 'https://*.google.com/*'],
    installType: ' development ',
    enabled: false,
  });
  const s2 = ctx.S({
    permissions: ['storage', 'cookies', 'scripting'],
    hostPermissions: ['<all_urls>', 'https://*.google.com/*'],
    installType: 'development',
    enabled: false,
  });
  cek(
    'sidikIzinEkstensi: normalisasi, dedup, urut deterministik, enabled false',
    JSON.stringify(s1) === JSON.stringify(s2) &&
      s1.permissions.join(',') === 'cookies,scripting,storage' &&
      s1.hostPermissions.join(',') === '<all_urls>,https://*.google.com/*' &&
      s1.installType === 'development' &&
      s1.enabled === false,
    s1
  );
  const sDefault = ctx.S({ permissions: 'rusak', hostPermissions: 99, installType: '' });
  cek(
    'sidikIzinEkstensi: bawaan aman saat field rusak/kosong',
    sDefault.permissions.length === 0 && sDefault.hostPermissions.length === 0 && sDefault.installType === 'normal' && sDefault.enabled === true,
    sDefault
  );
  cek(
    'sidikIzinEkstensi: input bukan objek menghasilkan null',
    ctx.S(null) === null && ctx.S(undefined) === null && ctx.S('teks') === null && ctx.S(123) === null && ctx.S([]) === null
  );
  cek('sidikIzinEkstensi: idempoten', JSON.stringify(ctx.S(s1)) === JSON.stringify(s1));
})();

// 3) Peta snapshot & pembersihan storage (buatSnapshotIzin, rapikanSnapshotIzin)
(() => {
  const daftar = [
    { id: 'diri', type: 'extension', permissions: ['cookies'] },
    { id: 'tema1', type: 'theme', permissions: [] },
    { id: 'app1', type: 'hosted_app', permissions: [] },
    { id: 'extA', type: 'extension', permissions: ['storage'], hostPermissions: ['https://a.com/*'], installType: 'normal', enabled: true },
    { id: 'extB', permissions: ['history'], enabled: false },
    { id: '__proto__', permissions: ['debugger'] },
    { id: 'constructor', permissions: ['debugger'] },
    null,
    'rusak',
  ];
  const snap = ctx.BS(daftar, 'diri');
  cek(
    'buatSnapshotIzin: saring diri/theme/app/kunci prototipe',
    Object.keys(snap).sort().join(',') === 'extA,extB' && snap.extB.enabled === false,
    snap
  );
  const rapi = ctx.RS({
    extA: { permissions: ['cookies'], hostPermissions: [], installType: 'normal', enabled: true },
    rusak1: null,
    rusak2: [1, 2],
    tema: { type: 'theme', permissions: [] },
    __proto__: { permissions: ['debugger'] },
  });
  cek('rapikanSnapshotIzin: buang entri korup', Object.keys(rapi).join(',') === 'extA' && ctx.RS('korup') && Object.keys(ctx.RS('korup')).length === 0, rapi);
})();

// 4) Semua izin berbahaya baru wajib terdeteksi, izin biasa tidak memicu peringatan
(() => {
  const dasar = { permissions: ['storage'], hostPermissions: [], installType: 'normal', enabled: true };
  const selaluTinggi = ['debugger', 'proxy', 'userScripts', 'tabCapture', 'desktopCapture'];
  const sedangTanpaHost = ['cookies', 'scripting', 'clipboardRead', 'history', 'downloads', 'management', 'webRequest', 'webRequestBlocking'];
  for (const izin of selaluTinggi) {
    const h = ctx.BD(dasar, { permissions: ['storage', izin], hostPermissions: [], installType: 'normal', enabled: true });
    cek('izin berbahaya baru (tinggi): ' + izin, h.naik === true && h.tinggi === true && h.izinBaru.length === 1 && h.izinBaru[0] === izin && h.alasan.length === 1, h);
  }
  for (const izin of sedangTanpaHost) {
    const h = ctx.BD(dasar, { permissions: ['storage', izin], hostPermissions: [], installType: 'normal', enabled: true });
    cek('izin berbahaya baru (sedang tanpa host luas): ' + izin, h.naik === true && h.tinggi === false && h.izinBaru.length === 1 && h.izinBaru[0] === izin && h.alasan.length === 1, h);
  }
  for (const izin of ['cookies', 'scripting', 'webRequest']) {
    const lamaHostLuas = { permissions: [], hostPermissions: ['<all_urls>'], installType: 'normal', enabled: true };
    const baruHostLuas = { permissions: [izin], hostPermissions: ['<all_urls>'], installType: 'normal', enabled: true };
    const h = ctx.BD(lamaHostLuas, baruHostLuas);
    cek('izin berbahaya baru di ekstensi yang sudah ber-host semua situs jadi tinggi: ' + izin, h.naik === true && h.tinggi === true && h.izinBaru[0] === izin && h.hostBaru.length === 0, h);
  }
  const hAman = ctx.BD(dasar, { permissions: ['storage', 'alarms', 'notifications', 'activeTab', 'contextMenus', 'idle'], hostPermissions: [], installType: 'normal', enabled: true });
  cek('izin baru tidak berbahaya: tidak diperingatkan', hAman.naik === false && hAman.alasan.length === 0, hAman);
})();

// 5) Host baru: semua-situs, pola lebar, dan target terpantau
(() => {
  const lamaSempit = { permissions: [], hostPermissions: ['https://contoh.org/*'], installType: 'normal', enabled: true };

  const hSemua = ctx.BD(lamaSempit, { permissions: [], hostPermissions: ['https://contoh.org/*', '<all_urls>'] });
  cek('host baru <all_urls>: naik & tinggi', hSemua.naik && hSemua.tinggi && hSemua.hostBaru.includes('<all_urls>'), hSemua);

  const hBintang = ctx.BD(lamaSempit, { permissions: [], hostPermissions: ['*://*/*'] });
  cek('host baru *://*/*: naik & tinggi', hBintang.naik && hBintang.tinggi && hBintang.hostBaru.includes('*://*/*'), hBintang);

  const hHttpKeHttps = ctx.BD({ permissions: [], hostPermissions: ['http://*/*'] }, { permissions: [], hostPermissions: ['http://*/*', 'https://*/*'] });
  cek('host melebar dari http://*/* ke https://*/*: naik & tinggi', hHttpKeHttps.naik && hHttpKeHttps.tinggi && hHttpKeHttps.hostBaru.includes('https://*/*'), hHttpKeHttps);

  const hSetaraSkema = ctx.BD({ permissions: [], hostPermissions: ['http://*/*', 'https://*/*'] }, { permissions: [], hostPermissions: ['*://*/*'] });
  cek('gabungan http+https menjadi *://*/* setara: tidak diperingatkan', !hSetaraSkema.naik && hSetaraSkema.alasan.length === 0, hSetaraSkema);

  const hLebarCom = ctx.BD(lamaSempit, { permissions: [], hostPermissions: ['https://*.com/*'] });
  cek('host pola lebar baru *.com: naik & tinggi', hLebarCom.naik && hLebarCom.tinggi && hLebarCom.hostBaru.includes('https://*.com/*'), hLebarCom);

  const hLebarCoId = ctx.BD(lamaSempit, { permissions: [], hostPermissions: ['*://*.co.id/*'] });
  cek('host pola lebar baru *.co.id: naik & tinggi', hLebarCoId.naik && hLebarCoId.tinggi && hLebarCoId.hostBaru.includes('*://*.co.id/*'), hLebarCoId);

  const hLebarHosting = ctx.BD(lamaSempit, { permissions: [], hostPermissions: ['https://*.vercel.app/*'] });
  cek('host pola lebar akhiran publik *.vercel.app: naik & tinggi', hLebarHosting.naik && hLebarHosting.tinggi, hLebarHosting);

  const hTargetKonten = ctx.BD(lamaSempit, { permissions: [], hostPermissions: ['https://*.google.com/*'] });
  cek('host baru target terpantau tanpa izin baca sesi: naik & sedang', hTargetKonten.naik && !hTargetKonten.tinggi && hTargetKonten.hostBaru.includes('https://*.google.com/*'), hTargetKonten);

  const hTargetCookies = ctx.BD({ permissions: ['cookies'], hostPermissions: ['https://contoh.org/*'] }, { permissions: ['cookies'], hostPermissions: ['https://*.facebook.com/*'] });
  cek('host baru target terpantau dengan izin cookies lama: naik & tinggi', hTargetCookies.naik && hTargetCookies.tinggi, hTargetCookies);

  const hSubKeWildcard = ctx.BD({ permissions: [], hostPermissions: ['https://mail.google.com/*'] }, { permissions: [], hostPermissions: ['https://*.google.com/*'] });
  cek('host melebar dari mail.google.com ke *.google.com: naik', hSubKeWildcard.naik && hSubKeWildcard.hostBaru.includes('https://*.google.com/*'), hSubKeWildcard);

  const hJalurMelebar = ctx.BD({ permissions: [], hostPermissions: ['https://google.com/about/*'] }, { permissions: [], hostPermissions: ['https://google.com/*'] });
  cek('jalur host terpantau melebar /about/* ke /*: naik', hJalurMelebar.naik && hJalurMelebar.hostBaru.includes('https://google.com/*'), hJalurMelebar);

  const hSitusKustom = ctx.BD(lamaSempit, { permissions: ['cookies'], hostPermissions: ['https://*.bankku.co.id/*'] }, ['bankku.co.id']);
  cek('host baru menarget situs kustom yang dipantau: naik & tinggi', hSitusKustom.naik && hSitusKustom.tinggi, hSitusKustom);

  const hHostBiasa = ctx.BD(lamaSempit, { permissions: [], hostPermissions: ['https://contoh.org/*', 'https://tokolain.net/*', 'https://evilfacebook.com/*', 'https://facebook.com.evil.com/*'] });
  cek('host baru situs biasa / domain mirip bukan terpantau: tidak diperingatkan', !hHostBiasa.naik && hHostBiasa.alasan.length === 0, hHostBiasa);
})();

// 6) Perubahan installType ke development / sideload / admin / other
(() => {
  const dasar = { permissions: [], hostPermissions: [], installType: 'normal', enabled: true };
  const keDev = ctx.BD(dasar, { installType: 'development' });
  const keSideload = ctx.BD(dasar, { installType: 'sideload' });
  const keAdmin = ctx.BD(dasar, { installType: 'admin' });
  const keOther = ctx.BD(dasar, { installType: 'other' });
  const devKeSideload = ctx.BD({ installType: 'development' }, { installType: 'sideload' });
  cek('installType normal -> development: naik sedang', keDev.naik && !keDev.tinggi && keDev.installTypeBaru === 'development', keDev);
  cek('installType normal -> sideload: naik tinggi', keSideload.naik && keSideload.tinggi && keSideload.installTypeBaru === 'sideload', keSideload);
  cek('installType normal -> admin: naik tinggi', keAdmin.naik && keAdmin.tinggi && keAdmin.installTypeBaru === 'admin', keAdmin);
  cek('installType normal -> other: naik sedang', keOther.naik && !keOther.tinggi && keOther.installTypeBaru === 'other', keOther);
  cek('installType development -> sideload: naik tinggi', devKeSideload.naik && devKeSideload.tinggi && devKeSideload.installTypeBaru === 'sideload', devKeSideload);
})();

// 7) Penurunan izin, tetap sama, dan ekstensi baru tanpa snapshot lama TIDAK diperingatkan
(() => {
  const penuh = {
    permissions: ['cookies', 'debugger', 'proxy', 'history'],
    hostPermissions: ['<all_urls>'],
    installType: 'sideload',
    enabled: true,
  };
  cek('snapshot identik (beda urutan/huruf besar host): tidak naik', !ctx.BD(penuh, {
    permissions: ['history', 'proxy', 'cookies', 'debugger'],
    hostPermissions: ['<ALL_URLS>'],
    installType: 'sideload',
    enabled: true,
  }).naik);
  cek('penurunan izin berbahaya: tidak diperingatkan', !ctx.BD(penuh, {
    permissions: ['cookies'],
    hostPermissions: ['<all_urls>'],
    installType: 'sideload',
  }).naik);
  cek('penyempitan host <all_urls> ke *.com atau *.google.com: tidak diperingatkan',
    !ctx.BD(penuh, { permissions: ['cookies'], hostPermissions: ['https://*.com/*'], installType: 'sideload' }).naik &&
    !ctx.BD(penuh, { permissions: ['cookies'], hostPermissions: ['https://*.google.com/*'], installType: 'sideload' }).naik
  );
  cek('penyempitan host *.google.com ke mail.google.com/mail/*: tidak diperingatkan', !ctx.BD(
    { permissions: ['cookies'], hostPermissions: ['https://*.google.com/*'], installType: 'normal' },
    { permissions: ['cookies'], hostPermissions: ['https://mail.google.com/mail/*'], installType: 'normal' }
  ).naik);
  cek('installType kembali ke normal: tidak diperingatkan', !ctx.BD(penuh, {
    permissions: ['cookies'],
    hostPermissions: ['<all_urls>'],
    installType: 'normal',
  }).naik);
  cek('enabled true->false: tidak diperingatkan', !ctx.BD(penuh, Object.assign({}, penuh, { enabled: false })).naik);
  cek('enabled false->true ekstensi berisiko: diperingatkan tinggi', (() => { const h = ctx.BD(Object.assign({}, penuh, { enabled: false }), penuh); return h.naik && h.tinggi && h.alasan.some((a) => /diaktifkan lagi/.test(a)); })());
  cek('enabled false->true ekstensi aman: tidak diperingatkan', !ctx.BD({ permissions: ['storage'], enabled: false }, { permissions: ['storage'], enabled: true }).naik);
  cek('izin baru nativeMessaging: naik sedang', (() => { const h = ctx.BD({ permissions: [] }, { permissions: ['nativeMessaging'] }); return h.naik && !h.tinggi && h.izinBaru.includes('nativeMessaging'); })());
  cek('izin baru declarativeNetRequest tanpa host luas: naik sedang', (() => { const h = ctx.BD({ permissions: [] }, { permissions: ['declarativeNetRequest'] }); return h.naik && !h.tinggi; })());
  cek('izin baru declarativeNetRequestWithHostAccess + host luas: naik tinggi', (() => { const h = ctx.BD({ permissions: [], hostPermissions: ['<all_urls>'] }, { permissions: ['declarativeNetRequestWithHostAccess'], hostPermissions: ['<all_urls>'] }); return h.naik && h.tinggi; })());
  cek('popup: Percayai tidak untuk atribut/umur, refresh setelah percayai, identitas hapus lengkap', (() => { const pop = fs.readFileSync(path.join(akar, 'popup.js'), 'utf8'); return pop.includes('p.jenis !== "atribut" && p.jenis !== "umur-panjang"') && /tambahKeDaftarPutih\(p\.situs\);\s*tampilkanPeringatan\(\);/.test(pop) && pop.includes('sama(x.alasan, p.alasan)') && pop.includes('sama(x.situs, p.situs)'); })());
  cek('ekstensi nonaktif diam-diam menambah debugger saat update: tetap diperingatkan', ctx.BD(
    { permissions: [], hostPermissions: [], installType: 'normal', enabled: false },
    { permissions: ['debugger'], hostPermissions: [], installType: 'normal', enabled: false }
  ).naik === true);
  cek('ekstensi baru tanpa snapshot lama (null/undefined): bukan kenaikan',
    !ctx.BD(null, penuh).naik && !ctx.BD(undefined, penuh).naik && !ctx.BD(penuh, null).naik
  );
})();

// 8) Pembanding peta snapshot (bandingkanSnapshotIzin) & substitusi kunci bahasa e.*
(() => {
  const lama = ctx.BS([
    { id: 'tetap', name: 'Tetap', permissions: ['cookies'], hostPermissions: ['<all_urls>'], installType: 'normal', enabled: true },
    { id: 'turun', name: 'Turun', permissions: ['cookies', 'debugger'], hostPermissions: ['<all_urls>'], installType: 'sideload', enabled: true },
    { id: 'naik1', name: 'Naik Satu', permissions: ['storage'], hostPermissions: ['https://a.com/*'], installType: 'normal', enabled: true },
    { id: 'naik2', name: 'Naik Dua', permissions: [], hostPermissions: [], installType: 'normal', enabled: true },
    { id: 'percaya', name: 'Tepercaya', permissions: [], hostPermissions: [], installType: 'normal', enabled: true },
    { id: 'dihapus', name: 'Dihapus', permissions: ['proxy'], hostPermissions: ['<all_urls>'], installType: 'normal', enabled: true },
  ]);
  const baru = [
    { id: 'tetap', name: 'Tetap', permissions: ['cookies'], hostPermissions: ['<all_urls>'], installType: 'normal', enabled: true },
    { id: 'turun', name: 'Turun', permissions: ['cookies'], hostPermissions: ['https://*.google.com/*'], installType: 'normal', enabled: false },
    { id: 'naik1', name: 'Naik Satu', permissions: ['storage', 'cookies', 'clipboardRead'], hostPermissions: ['https://*.google.com/*'], installType: 'normal', enabled: true },
    { id: 'naik2', name: 'Naik Dua', permissions: [], hostPermissions: [], installType: 'sideload', enabled: true },
    { id: 'percaya', name: 'Tepercaya', permissions: ['debugger'], hostPermissions: ['<all_urls>'], installType: 'sideload', enabled: true },
    { id: 'baruPasang', name: 'Baru Pasang', permissions: ['debugger', 'cookies'], hostPermissions: ['<all_urls>'], installType: 'sideload', enabled: true },
    { id: 'toString', name: 'Proto', permissions: ['debugger'], hostPermissions: ['<all_urls>'], installType: 'sideload', enabled: true },
  ];
  const hasil = ctx.BSI(lama, baru, { tepercaya: [{ id: 'percaya', nama: 'Tepercaya' }], idAbaikan: 'diri' });
  cek(
    'bandingkanSnapshotIzin: hanya ekstensi lama yang naik dan tidak tepercaya yang dikembalikan',
    hasil.length === 2 &&
      hasil[0].id === 'naik1' && hasil[0].nama === 'Naik Satu' && hasil[0].tinggi === true &&
      hasil[0].izinBaru.join(',') === 'clipboardRead,cookies' && hasil[0].hostBaru.join(',') === 'https://*.google.com/*' &&
      hasil[1].id === 'naik2' && hasil[1].tinggi === true && hasil[1].installTypeBaru === 'sideload',
    hasil
  );
  const hasilPeta = ctx.BSI(lama, ctx.BS(baru));
  cek('bandingkanSnapshotIzin: mendukung masukan berupa peta snapshot baru', hasilPeta.length === 3, hasilPeta);
  cek('bandingkanSnapshotIzin: snapshot lama kosong/null menghasilkan []', ctx.BSI(null, baru).length === 0 && ctx.BSI({}, baru).length === 0);

  // Verifikasi placeholder {n} pada kunci e.* bekerja bila kamus diisi
  const kunciBaru = {
    'e.izinBaru': 'izin baru: {n}',
    'e.hostSemuaBaru': 'semua situs: {n}',
    'e.hostLebarBaru': 'pola lebar: {n}',
    'e.hostTargetBaru': 'target: {n}',
    'e.installBerubah': 'pasang: {n}',
  };
  Object.assign(ctx.K.id, kunciBaru);
  try {
    const gabung = ctx.BD(
      { permissions: [], hostPermissions: [], installType: 'normal', enabled: true },
      { permissions: ['cookies'], hostPermissions: ['<all_urls>', 'https://*.com/*', 'https://*.google.com/*'], installType: 'development', enabled: true }
    );
    cek(
      'kunci bahasa e.* mengisi placeholder {n} dengan benar',
      gabung.alasan.length === 5 &&
        gabung.alasan[0] === 'izin baru: cookies' &&
        gabung.alasan[1] === 'semua situs: <all_urls>' &&
        gabung.alasan[2] === 'pola lebar: https://*.com/*' &&
        gabung.alasan[3] === 'target: https://*.google.com/*' &&
        gabung.alasan[4] === 'pasang: development',
      gabung.alasan
    );
  } finally {
    for (const k of Object.keys(kunciBaru)) delete ctx.K.id[k];
  }
})();

// Daftar tepercaya rusak harus dibersihkan, bukan meledakkan render.
(async () => {
  ctx.chrome.storage.local.get = async () => ({ ekstensiTepercaya: 'rusak' });
  cek('tepercaya non-array: jadi kosong', (await ctx.T()).length === 0);
  ctx.chrome.storage.local.get = async () => ({ ekstensiTepercaya: [null, 42, 'x', {}, { id: 7 }, { id: 'a' }, { id: 'a', nama: 'A' }, { id: 'b', nama: 'B' }] });
  const t = await ctx.T();
  cek('tepercaya entri rusak dibuang + dedup', t.length === 2 && t[0].id === 'a' && t[0].nama === 'a' && t[1].nama === 'B', t);
  ctx.chrome.storage.local.get = async () => { throw new Error('korup'); };
  cek('tepercaya storage galat: jadi kosong', (await ctx.T()).length === 0);
  console.log(gagal === 0 ? 'UJI_EKSTENSI_OK (' + total + ' pemeriksaan)' : 'UJI_EKSTENSI_ADA_MASALAH ' + gagal);
  if (gagal) process.exitCode = 1;
})();
