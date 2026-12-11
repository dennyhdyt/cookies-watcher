const fs = require('fs'), vm = require('vm');
const ctx = vm.createContext({ chrome: { storage: { local: { get: async () => ({}), set: async () => {} } } }, console });
vm.runInContext(fs.readFileSync(require('path').join(__dirname, '..', 'bahasa.js'), 'utf8'), ctx);
vm.runInContext(fs.readFileSync(require('path').join(__dirname, '..', 'umum.js'), 'utf8'), ctx);
const f = n => vm.runInContext(n, ctx);
const periksa = f('periksaDomainMirip'), D = f('SITUS_BAWAAN').concat(['tokopedia.com']);

const harusDitandai = [
  ['facebook-login.github.io', 'facebook.com'], ['facebook-login.googleusercontent.com', 'facebook.com'],
  ['faceb00k.com', 'facebook.com'], ['facebok.com', 'facebook.com'], ['faceboook.com', 'facebook.com'],
  ['facebook.com.evil.net', 'facebook.com'], ['www.facebook.com.login-evil.xyz', 'facebook.com'],
  ['facebook-login.com', 'facebook.com'], ['google-verify.net', 'google.com'], ['googel.com', 'google.com'],
  ['g00gle.com', 'google.com'], ['facebook.evil.com', 'facebook.com'], ['gihtub.com', 'github.com'],
  ['tok0pedia.com', 'tokopedia.com'], ['linkedln.com', 'linkedin.com'], ['1nstagram.com', 'instagram.com'],
  ['notfacebook.com', 'facebook.com'],
  ['faceb00k-login.com', 'facebook.com'], ['facebok-verify.net', 'facebook.com'], ['faceb00klogin.com', 'facebook.com'],
  ['g00gle-account.xyz', 'google.com'], ['gihtub_login.com', 'github.com'], ['secure-linkedln.com', 'linkedin.com'],
  ['www.g00gle-support.com', 'google.com'],
  // Merek persis di layanan hosting gratis/bersama
  ['facebook.vercel.app', 'facebook.com'], ['google.netlify.app', 'google.com'],
  ['facebook.pages.dev', 'facebook.com'], ['linkedin.herokuapp.com', 'linkedin.com'],
  ['instagram.workers.dev', 'instagram.com'], ['facebook.blogspot.com', 'facebook.com'],
  ['google.appspot.com', 'google.com'], ['facebook.firebaseapp.com', 'facebook.com'],
  ['google.onrender.com', 'google.com'], ['facebook.azurewebsites.net', 'facebook.com'],
  ['www.facebook.vercel.app', 'facebook.com'],
  // Tiruan di github.io tetap tertangkap lewat leet / subdomain
  ['faceb00k.github.io', 'facebook.com'], ['facebook.evil.github.io', 'facebook.com'],
  // polaNegara: ccTLD tak dikenal / sering disalahgunakan tidak lagi dianggap versi negara sah
  ['facebook.com.pw', 'facebook.com'], ['twitter.com.ws', 'twitter.com'],
  ['google.com.cc', 'google.com'], ['google.com.zz', 'google.com'], ['google.com.uk', 'google.com'],
  ['facebook.pw','facebook.com'],['twitter.ws','twitter.com'],['google.cc','google.com'],['facebook.app','facebook.com'],
  ['facebook.dev','facebook.com'],['facebook.io','facebook.com'],['facebook-masuk.com','facebook.com'],
  ['facebook-bantuan.com','facebook.com'],['google-keamanan.com','google.com'],['facebook-verifikasi.com','facebook.com'],
  ['facebook-official.com','facebook.com'],['x-login.com','x.com'],['x.com.evil.com','x.com'],
  ['instagrarn.com','instagram.com'],['tvvitter.com','twitter.com'],['g00gel.com','google.com'],
  ['1inked1n.com','linkedin.com'],['600gle.com','google.com'],['face800k.com','facebook.com'],
];
const harusAman = [
  'withgoogle.com', 'lh3.googleusercontent.com', 'toko.my.id', 'bagus.github.io',
  'google.github.io', 'facebook.github.io', 'linkedin.github.io',
  'my-app.vercel.app', 'portfolio.netlify.app', 'docs.pages.dev', 'demo.herokuapp.com', 'api.workers.dev', 'myproj.appspot.com',
  'facebook.com', 'm.facebook.com', 'accounts.google.com', 'google.co.id', 'google.com.sg', 'www.google.co.id',
  'google.com.au', 'google.com.br', 'google.com.my', 'google.co.uk', 'google.co.jp',
  'web.de', 'go.com', 'my.com',
  'googleapis.com', 'fonts.gstatic.com', 'foo.github.io', 'raw.githubusercontent.com', 'fbcdn.net', 'static.xx.fbcdn.net',
  'doubleclick.net', 'tokopedia.com', 'shopee.co.id', 'bca.co.id', 'detik.com', 'kompas.com', 'gitlab.com',
  'microsoft.com', 'localhost', '127.0.0.1', '192.168.1.5', 'ads.tracker-cdn.net', 'cdn.jsdelivr.net',
  'facebookmail.com', 'youtube-nocookie.com', 'cdninstagram.com', 'x.com', 'twimg.com',
  'login-portal.com', 'account-settings.net', 'secure-payments.id', 'update-center.com', 'support.microsoft.com',
  'my-face-book-club.com', 'bookstore-login.com', 'goggles-shop.com', 'hub-support.com',
];
let gagal = 0;
for (const [d, ditiru] of harusDitandai) {
  const r = periksa(d, D);
  if (!r || r.ditiru !== ditiru) { gagal++; console.log('TIDAK TERDETEKSI:', d, '->', JSON.stringify(r)); }
}
for (const d of harusAman) {
  const r = periksa(d, D);
  if (r) { gagal++; console.log('SALAH TANDA (false positive):', d, '->', r.alasan); }
}
// celah yang diketahui: nama merek persis di akhiran lain
for (const d of ['google.xyz', 'facebook.top']) console.log('catatan celah:', d, '->', JSON.stringify(periksa(d, D)));

// fungsi waktu & pengelompokan
const sekarang = Date.UTC(2026, 10, 11, 12);
const rel = f('waktuRelatif'), h = 86400000;
const cek = [
  rel(0, sekarang) === 'belum pernah', rel(sekarang - 3600000, sekarang) === 'hari ini',
  rel(sekarang - h, sekarang) === 'kemarin', rel(sekarang - 5 * h, sekarang) === '5 hari lalu',
];
const ns = f('namaSesiUntuk');
const p = { perSitus: { 'tokopedia.com': ['_tkp'] } };
cek.push(ns('tokopedia.com', p).includes('_tkp'), !ns('facebook.com', p).includes('_tkp'), ns(null, p).includes('sessionid'));

// Akhiran umum dan hosting gratis: satu pemakai = satu situs, akhirannya sendiri bukan situs.
const du = f('domainUtama'), tu = f('terlaluUmum');
cek.push(
  du('toko.my.id') === 'toko.my.id', tu('my.id'), tu('desa.id'),
  du('foo.github.io') === 'foo.github.io', tu('github.io'), tu('blogspot.com'),
  du('a.b.foo.github.io') === 'foo.github.io', !tu('foo.github.io'),
  du('foo.appspot.com') === 'foo.appspot.com', tu('appspot.com'), !tu('foo.appspot.com'),
  du('foo.firebaseapp.com') === 'foo.firebaseapp.com', tu('firebaseapp.com'),
  du('foo.onrender.com') === 'foo.onrender.com', tu('onrender.com'),
  du('foo.azurewebsites.net') === 'foo.azurewebsites.net', tu('azurewebsites.net'),
  du('foo.vercel.app') === 'foo.vercel.app', tu('vercel.app'),
  du('foo.netlify.app') === 'foo.netlify.app', tu('netlify.app'),
  du('foo.pages.dev') === 'foo.pages.dev', tu('pages.dev'),
  du('foo.herokuapp.com') === 'foo.herokuapp.com', tu('herokuapp.com'),
  du('foo.workers.dev') === 'foo.workers.dev', tu('workers.dev'),
  du('foo.me.uk') === 'foo.me.uk', tu('me.uk'), !tu('foo.me.uk'),
  du('foo.ne.jp') === 'foo.ne.jp', tu('ne.jp'), !tu('foo.ne.jp'),
  !tu('web.de'), du('mail.web.de') === 'web.de',
  !tu('go.com'), du('abc.go.com') === 'go.com',
  !tu('my.com'), du('mail.my.com') === 'my.com',
  du('www.tokopedia.com') === 'tokopedia.com', du('m.bca.co.id') === 'bca.co.id'
);
// Merek pendek kustom tanpa false positive berlebihan
for (const [d, ditiru] of [['bca-login.com','bca.co.id'],['bca.evil.com','bca.co.id'],['bc4.co.id','bca.co.id'],['bca.co.id.evil.com','bca.co.id'],['dana-login.id','dana.id']]) {
  const r = periksa(d, ['bca.co.id','dana.id']);
  if (!r || r.ditiru !== ditiru) { gagal++; console.log('MEREK PENDEK TIDAK TERDETEKSI:', d, JSON.stringify(r)); }
}
for (const d of ['bca.co.id','www.bca.co.id','bcashop.com','danamon.co.id','x.com','xbox.com']) {
  const r = periksa(d, ['bca.co.id','dana.id','x.com']);
  if (r) { gagal++; console.log('MEREK PENDEK SALAH TANDA:', d, r.alasan); }
}
cek.push(du('xn--e1afmkfd.xn--p1ai') === 'xn--e1afmkfd.xn--p1ai', du('www.xn--e1afmkfd.xn--p1ai') === 'xn--e1afmkfd.xn--p1ai');

// Roadmap #14/#17: helper murni atribut lemah & umur panjang
const kodeLemah = f('kodeAtributLemah'), umurPanjang = f('cookieUmurPanjang');
cek.push(
  JSON.stringify(kodeLemah({ httpOnly: false, secure: false, sameSite: 'no_restriction' })) === '["httponly","secure","samesite"]',
  kodeLemah({ httpOnly: true, secure: true, sameSite: 'lax' }).length === 0,
  kodeLemah({ httpOnly: true, secure: true, sameSite: 'no_restriction', partitionKey: { topLevelSite: 'https://x.com' } }).length === 0,
  kodeLemah(null).length === 0,
  umurPanjang({ expirationDate: Date.now() / 1000 + 400 * 86400 }) === true,
  umurPanjang({ expirationDate: Date.now() / 1000 + 30 * 86400 }) === false,
  umurPanjang({}) === false
);
const vl = f('variasiLeet'), ip6 = f('ip6Publik');
cek.push(
  vl('11111').length === 32 && vl('1inked1n').includes('linkedin'),
  ip6(':::') === false, ip6('2001:db8::1') === true,
  ip6('2001:0db8:85a3:0000:0000:8a2e:0370:7334') === true,
  ip6('12345::1') === false, ip6('::1') === false
);
if (cek.some(x => !x)) { gagal++; console.log('FUNGSI WAKTU/KELOMPOK GAGAL', JSON.stringify(cek)); }
console.log(gagal === 0 ? 'UJI_MURNI_OK (' + (harusDitandai.length + harusAman.length + cek.length) + ' pemeriksaan)' : 'UJI_MURNI_ADA_MASALAH ' + gagal);
if (gagal !== 0) process.exitCode = 1;
