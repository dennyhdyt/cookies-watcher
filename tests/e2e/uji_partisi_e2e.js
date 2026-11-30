// Cookie "partitioned" harus ikut terhapus, dan jumlah yang dilaporkan harus jujur.
const { chromium } = require('playwright');
const { REPO: E, SCRATCH: S } = require('./lib');
const ok = (n, c, d) => { console.log((c ? 'LULUS  ' : 'GAGAL  ') + n + (c ? '' : ' -> ' + String(JSON.stringify(d)).slice(0, 400))); if (!c) process.exitCode = 1; };
const besok = Math.floor(Date.now() / 1000) + 86400;
const ck = (extra) => Object.assign({ name: 'sessionid', value: 'v', domain: '.github.com', path: '/', secure: true, expires: besok }, extra);

(async () => {
  const ctx = await chromium.launchPersistentContext(S + '/profil-partisi', { channel: 'chromium', headless: true, args: ['--disable-extensions-except=' + E, '--load-extension=' + E] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const sisa = async () => (await ctx.cookies()).map((c) => c.name + (c.partitionKey ? ' [partitioned]' : ''));
  const pengaturan = { perSitus: {} };

  await ctx.addCookies([ck(), ck({ partitionKey: 'https://example.com' }), ck({ name: 'tema', value: 'gelap' })]);
  ok('1 cookie biasa dan partitioned sama-sama ada', (await sisa()).length === 3, await sisa());

  const dihapus = await sw.evaluate((p) => hapusCookieSitus('github.com', 'sesi', p), pengaturan);
  const s = await sisa();
  ok('2 cookie login biasa dan partitioned terhapus', !s.includes('sessionid') && !s.includes('sessionid [partitioned]'), s);
  ok('3 cookie lain (tema) tidak disentuh', s.includes('tema'), s);
  ok('4 jumlah yang dilaporkan sama dengan yang benar-benar hilang', dihapus === 2, dihapus);

  await ctx.addCookies([ck({ partitionKey: 'https://example.com' })]);
  const darurat = await sw.evaluate(() => keluarkanSemuaLogin());
  ok('5 tombol darurat juga menghapus cookie partitioned', !(await sisa()).includes('sessionid [partitioned]') && darurat.cookie >= 1, [await sisa(), darurat]);
  await ctx.close();
})().catch((e) => { console.log('GAGAL  galat: ' + e.message); process.exit(1); });
