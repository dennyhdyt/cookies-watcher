// Menguji aturan penilaian ekstensi lain (periksaEkstensi) tanpa browser.
const fs = require('fs'), vm = require('vm'), path = require('path');
const akar = path.join(__dirname, '..');
const ctx = { chrome: { runtime: { id: 'diri' }, storage: { local: { get: async () => ({}), set() {} }, onChanged: { addListener() {} } } }, navigator: { language: 'id' } };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(akar, 'bahasa.js'), 'utf8') + fs.readFileSync(path.join(akar, 'umum.js'), 'utf8') + fs.readFileSync(path.join(akar, 'ekstensi.js'), 'utf8') +
  ';this.P = periksaEkstensi; this.B = bisaDiperiksa; this.T = ambilEkstensiTepercaya;', ctx);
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
