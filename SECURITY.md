# Security / Keamanan

Pilih bahasa / Pick a language: klik judul di bawah untuk membukanya. / Click a heading below to open it.

<details open>
<summary><h2>English</h2></summary>

This extension holds powerful permissions (it reads cookies on all sites), so its security has to be guarded
more strictly than an ordinary extension. This document covers the design rules, how to report a vulnerability,
and what to do when something goes wrong.

### Reporting a vulnerability

Do not open a public issue for a security problem. On the repository page, open the Security tab and choose
"Report a vulnerability". The repository owner has to turn it on first, under Settings, Code security, Private
vulnerability reporting.

Include the steps to reproduce the problem, the extension version, and the browser you used.

### Design rules (kept on every change)

1. Cookie values are never read. Only the name, domain, and security attributes are read (Secure, HttpOnly,
   SameSite, expiry). Login session values are never touched.
2. No network. There is no `fetch`, `XMLHttpRequest`, WebSocket, or tracking. All data is stored locally in the
   browser, and nothing is sent to any server.
3. No outside code. There is no `eval`, inline code, or third-party library. The Content Security Policy (CSP)
   in `manifest.json` defaults to blocking everything (`default-src 'none'`), restricts scripts, styles, and
   images to the extension's own files (`'self'`), blocks network connections (`connect-src 'none'`), and
   forbids form submission (`form-action 'none'`).
4. No entry points from outside. There are no message receivers, `externally_connectable`,
   `web_accessible_resources`, or `content_scripts`. Websites and other extensions have no path into this
   extension.
5. Permissions are as small as possible. The table in the README lists them. Three are optional, and each is
   only requested when you use the feature that needs it:
   - `management`: requested when you turn on the extension check.
   - `browsingData`: requested when you tick "also delete the site's storage" in the Protect panel. The only
     call allowed is `chrome.browsingData.remove({ origins: ... }, { localStorage: true })`. It deletes
     `localStorage` (never reads it), only for site addresses you saved. Browsing history, downloads,
     passwords, cache, and deletion without an address limit are forbidden by the security checker and turn
     GitHub Actions red.
   - `scripting`: requested when you press "Show storage names" or choose keys. The only call allowed is
     `chrome.scripting.executeScript` with a built-in function (no files or outside code), in the isolated
     world. That function may only use `Object.keys(localStorage)` (key names) and `localStorage.removeItem`
     (delete). Reading values, `sessionStorage`, the MAIN world, `files`, and other `chrome.scripting` APIs are
     forbidden by the checker. There are still no `content_scripts`, so no code runs in a page unless you press
     a button.

   The "delete when tab closes" feature does not use the `tabs` permission. Tab addresses are read through the
   existing site permission, and only the names of sites you chose are recorded (in session memory, not as full
   addresses, and never sent anywhere).
6. The interface never writes raw HTML. All text, including cookie names and domains that other sites can
   control, is written with `textContent`.
7. Input from websites is treated as hostile. Cookie names, domains, and paths are trimmed and stripped of
   control characters before they are stored. Very long domains are not processed, stored settings are
   validated every time they are read, and notifications are capped at 5 per hour (alerts are still recorded),
   so a site that floods cookies cannot spam you. `tests/uji_input_jahat.js` covers this.
8. The CI workflow is locked down. GitHub Actions run with read-only permissions, the actions used are pinned to
   exact commit hashes, and credentials are not kept after checkout.

`node periksa-keamanan.js` checks rules 1 to 6 automatically. It catches obvious mistakes and dangerous
changes, but it is not a guarantee. Read every change before committing. The checker itself is regression
tested (`tests/uji_pemeriksa.js`, 152 cases), including attempts to slip past it: a root file whose name merely
starts with `tests`, code placed after a block comment on the same line, and reading a cookie value through a
renamed variable, bracket access, or destructuring. Session-cookie alerts store the partition key of
partitioned (CHIPS) cookies so deletion targets the right cookie, and an alert is only cleared after a
deletion that actually succeeded.

### What this extension cannot protect against

- Malware on the computer that takes cookies straight from the browser's files.
- Use of already-stolen cookies on another device (only the site's server can see that).
- The owner's account (GitHub or the extension store) being hijacked and the code replaced.

For the last one, protect the account with a passkey or two-step verification.

### Checklist before releasing

- [ ] GitHub and extension store accounts use a passkey or two-step verification
- [ ] The `main` branch is protected (force push forbidden)
- [ ] All changes were read personally, including those written by AI
- [ ] `node periksa-keamanan.js` passes
- [ ] The permission list in the README matches `manifest.json`
- [ ] The release was built with `node buat-rilis.js` from a commit that has been pushed
- [ ] The SHA-256 checksum is shared through a channel separate from the zip file
- [ ] For a public release: reviewed by someone experienced in extension security

### If the owner's account is hijacked

1. Change the password and revoke all active sessions from a clean device.
2. Revoke app access and tokens connected to the account (GitHub: Settings, then Applications).
3. Review the commit and release history, and revert changes you did not make yourself.
4. Withdraw any suspicious release, announce it, and publish a fixed version.
5. Ask users to change the passwords of important accounts if they may have been affected.

</details>

<details>
<summary><h2>Bahasa Indonesia</h2></summary>

Ekstensi ini memegang izin yang kuat (membaca cookies di semua situs), jadi keamanannya perlu dijaga lebih
ketat daripada ekstensi biasa. Dokumen ini menjelaskan aturan desainnya, cara melapor kerentanan, dan apa yang
dilakukan kalau ada yang salah.

### Melapor kerentanan

Jangan membuka issue publik untuk masalah keamanan. Di halaman repositori, buka tab Security lalu pilih
"Report a vulnerability". Pemilik repositori perlu mengaktifkannya dulu di Settings, Code security, Private
vulnerability reporting.

Sertakan langkah untuk mengulang masalahnya, versi ekstensi, dan browser yang dipakai.

### Aturan desain (dijaga di setiap perubahan)

1. Nilai cookie tidak pernah dibaca. Yang dibaca hanya nama, domain, dan pengaturan keamanannya (Secure,
   HttpOnly, SameSite, masa berlaku). Nilai sesi login tidak disentuh.
2. Tidak ada jaringan. Tidak ada `fetch`, `XMLHttpRequest`, WebSocket, atau pelacakan. Semua data tersimpan lokal
   di browser, dan tidak ada yang dikirim ke server mana pun.
3. Tidak ada kode dari luar. Tidak ada `eval`, kode inline, atau pustaka pihak ketiga. Kebijakan keamanan konten
   (CSP) di `manifest.json` memblokir semua sumber secara bawaan (`default-src 'none'`), membatasi skrip, gaya,
   dan gambar hanya dari berkas ekstensi sendiri (`'self'`), memblokir koneksi jaringan (`connect-src 'none'`),
   dan melarang pengiriman form (`form-action 'none'`).
4. Tidak ada pintu masuk dari luar. Tidak ada penerima pesan, `externally_connectable`,
   `web_accessible_resources`, atau `content_scripts`. Situs web dan ekstensi lain tidak punya jalur ke
   ekstensi ini.
5. Izin sekecil mungkin. Daftarnya ada di tabel README. Tiga di antaranya opsional, dan masing-masing hanya
   diminta saat kamu memakai fitur yang membutuhkannya:
   - `management`: diminta saat kamu menyalakan pemeriksaan ekstensi.
   - `browsingData`: diminta saat kamu mencentang "hapus juga data penyimpanan situs" di panel Lindungi.
     Satu-satunya panggilan yang diizinkan adalah `chrome.browsingData.remove({ origins: ... }, { localStorage: true })`.
     Ia menghapus `localStorage` (tidak membacanya), hanya untuk alamat situs yang kamu simpan. Riwayat
     penelusuran, unduhan, kata sandi, cache, dan penghapusan tanpa batas alamat dilarang oleh pemeriksa
     keamanan dan akan membuat GitHub Actions merah.
   - `scripting`: diminta saat kamu menekan "Tampilkan nama data penyimpanan" atau memilih kunci. Satu-satunya
     panggilan yang diizinkan adalah `chrome.scripting.executeScript` dengan fungsi bawaan (bukan berkas atau
     kode luar), di dunia terisolasi. Fungsi itu hanya boleh memakai `Object.keys(localStorage)` (nama kunci)
     dan `localStorage.removeItem` (hapus). Membaca nilai, `sessionStorage`, dunia MAIN, `files`, dan API
     `chrome.scripting` lain dilarang oleh pemeriksa. Tetap tidak ada `content_scripts`, jadi tidak ada kode
     yang berjalan di halaman tanpa kamu menekan tombol.

   Fitur "hapus saat tab ditutup" tidak memakai izin `tabs`. Alamat tab dibaca lewat izin situs yang sudah ada,
   dan hanya nama situs yang kamu pilih yang dicatat (di memori sesi, bukan alamat lengkap, dan tidak dikirim
   ke mana pun).
6. Tampilan tidak menulis HTML mentah. Semua teks, termasuk nama cookie dan domain yang bisa dikendalikan situs
   lain, ditulis dengan `textContent`.
7. Masukan dari situs web dianggap berbahaya. Nama cookie, domain, dan path dipangkas dan dibersihkan dari
   karakter kontrol sebelum disimpan. Domain yang terlalu panjang tidak diproses, pengaturan tersimpan
   divalidasi setiap dibaca, dan notifikasi dibatasi 5 per jam (peringatan tetap tercatat), supaya situs yang
   membanjiri cookie tidak bisa menerormu dengan notifikasi. `tests/uji_input_jahat.js` mencakup hal ini.
8. Workflow CI dikunci. GitHub Actions berjalan dengan izin baca saja, action yang dipakai dikunci ke hash
   commit persis, dan kredensial tidak disimpan setelah checkout.

`node periksa-keamanan.js` memeriksa aturan 1 sampai 6 secara otomatis. Alat itu menangkap kesalahan dan
perubahan berbahaya yang jelas, tetapi bukan jaminan. Tetap baca setiap perubahan sebelum commit. Pemeriksa
itu sendiri diuji regresi (`tests/uji_pemeriksa.js`, 152 kasus), termasuk usaha melewatinya: berkas di akar
yang namanya hanya diawali `tests`, kode yang ditaruh setelah komentar blok di baris yang sama, dan membaca
nilai cookie lewat variabel yang diganti nama, akses kurung siku, atau destructuring. Peringatan cookie sesi
menyimpan kunci partisi cookie partitioned (CHIPS) supaya penghapusan menargetkan cookie yang tepat, dan
peringatan hanya dibuang setelah penghapusan yang benar-benar berhasil.

### Yang tidak bisa dilindungi ekstensi ini

- Malware di komputer yang mengambil cookies langsung dari file browser.
- Pemakaian cookie yang sudah dicuri di perangkat lain (hanya terlihat oleh server situs).
- Akun pemilik (GitHub atau toko ekstensi) yang dibobol lalu kodenya diganti.

Untuk yang terakhir, jagalah akun dengan passkey atau verifikasi dua langkah.

### Daftar periksa sebelum merilis

- [ ] Akun GitHub dan akun toko ekstensi memakai passkey atau verifikasi dua langkah
- [ ] Branch `main` dilindungi (larang force push)
- [ ] Semua perubahan sudah dibaca sendiri, termasuk yang ditulis oleh AI
- [ ] `node periksa-keamanan.js` lolos
- [ ] Daftar izin di README sesuai dengan `manifest.json`
- [ ] Rilis dibuat dengan `node buat-rilis.js` dari commit yang sudah di-push
- [ ] Checksum SHA-256 dibagikan lewat jalur terpisah dari file zip
- [ ] Untuk rilis publik: ditinjau orang yang berpengalaman di keamanan ekstensi

### Kalau akun pemilik dibobol

1. Ganti password dan cabut semua sesi aktif dari perangkat yang bersih.
2. Cabut akses aplikasi dan token yang terhubung ke akun (GitHub: Settings, lalu Applications).
3. Periksa riwayat commit dan rilis, dan kembalikan perubahan yang bukan buatan sendiri.
4. Tarik rilis yang mencurigakan, lalu umumkan dan terbitkan versi perbaikan.
5. Minta pengguna mengganti password akun penting kalau ada kemungkinan terpengaruh.

</details>
