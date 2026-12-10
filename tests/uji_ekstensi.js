// Menguji aturan penilaian ekstensi lain (periksaEkstensi) tanpa browser.
const fs = require('fs'), vm = require('vm'), path = require('path');
const akar = path.join(__dirname, '..');
const ctx = { chrome: { runtime: { id: 'diri' }, storage: { local: { get: async () => ({}), set() {} }, onChanged: { addListener() {} } } }, navigator: { language: 'id' } };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(akar, 'bahasa.js'), 'utf8') + fs.readFileSync(path.join(akar, 'ekstensi.js'), 'utf8') +
  ';this.P = periksaEkstensi; this.B = bisaDiperiksa;', ctx);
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
cek('other: tidak ditandai', p({ installType: 'other' }).alasan.length === 0);
cek('gabungan: sideload + native + cookies semua = 3 alasan', (() => { const h = p({ installType: 'sideload', permissions: ['nativeMessaging', 'cookies'], hostPermissions: ['*://*/*'] }); return h.alasan.length === 3 && h.tinggi; })());
cek('ekstensi ini sendiri dan yang nonaktif tidak diperiksa', !ctx.B({ type: 'extension', enabled: true, id: 'diri' }) && !ctx.B({ type: 'extension', enabled: false, id: 'x' }) && ctx.B({ type: 'extension', enabled: true, id: 'x' }));
console.log(gagal === 0 ? 'UJI_EKSTENSI_OK (' + total + ' pemeriksaan)' : 'UJI_EKSTENSI_ADA_MASALAH ' + gagal);
if (gagal) process.exitCode = 1;
