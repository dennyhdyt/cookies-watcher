// Banjir domain tiruan tidak boleh mendorong keluar peringatan cookie sesi.
const { chromium } = require('playwright');
const { REPO: E, SCRATCH: S } = require('./lib');
const ok = (n, c, d) => { console.log((c ? 'LULUS  ' : 'GAGAL  ') + n + (c ? '' : ' -> ' + String(JSON.stringify(d)).slice(0, 400))); if (!c) process.exitCode = 1; };
const besok = Math.floor(Date.now() / 1000) + 86400;
const ck = (domain, name) => ({ name: name || 'x', value: 'v', domain, path: '/', secure: true, expires: besok });
async function tunggu(fn, ms = 15000) { const m = Date.now(); for (;;) { try { if (await fn()) return true; } catch (e) {} if (Date.now() - m > ms) return false; await new Promise((r) => setTimeout(r, 200)); } }

(async () => {
  const ctx = await chromium.launchPersistentContext(S + '/profil-banjir', { channel: 'chromium', headless: true, args: ['--disable-extensions-except=' + E, '--load-extension=' + E] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const daftar = () => sw.evaluate(async () => (await chrome.storage.local.get('peringatan')).peringatan || []);

  await sw.evaluate(() => chrome.cookies.set({ url: 'https://www.facebook.com/', name: 'sessionid', value: 'v', domain: '.facebook.com', secure: true, expirationDate: Date.now() / 1000 + 86400 }));
  const adaSesi = await tunggu(async () => (await daftar()).some((p) => p.jenis === 'sesi'));
  ok('0 peringatan cookie sesi tercatat sebelum banjir', adaSesi, await daftar());

  // 30 domain tiruan yang beda-beda
  for (let i = 0; i < 30; i++) await ctx.addCookies([ck('.facebook-login' + i + '.com')]);
  // satu situs jahat dengan banyak subdomain
  for (let i = 0; i < 10; i++) await ctx.addCookies([ck('.a' + i + '.facebook.evil.com')]);
  await tunggu(async () => (await daftar()).some((p) => p.jenis === 'domain-mirip' && /evil\.com$/.test(p.domain)));
  await new Promise((r) => setTimeout(r, 1500));

  const a = await daftar();
  const mirip = a.filter((p) => p.jenis === 'domain-mirip');
  ok('1 peringatan cookie sesi masih ada setelah banjir', a.some((p) => p.jenis === 'sesi'), a.length);
  ok('2 peringatan domain mirip dibatasi 20', mirip.length <= 20 && mirip.length > 0, mirip.length);
  ok('3 subdomain berganti-ganti dari satu situs hanya satu peringatan', mirip.filter((p) => /evil\.com$/.test(p.domain)).length === 1, mirip.map((p) => p.domain));
  ok('4 total tidak lebih dari 50', a.length <= 50, a.length);
  await ctx.close();
})().catch((e) => { console.log('GAGAL  galat: ' + e.message); process.exit(1); });
