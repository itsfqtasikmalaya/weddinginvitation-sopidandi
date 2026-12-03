UNDANGAN PERNIKAHAN SOPI & DANDI
================================

Halaman undangan dan aset berada di public/. Publikasikan proyek melalui Netlify agar halaman, API RSVP, dan database dideploy bersama.

RSVP dan buku ucapan
--------------------
Konfirmasi disimpan langsung di Netlify Database. Tidak diperlukan Google Sheets, akun tamu, atau pengiriman melalui WhatsApp. Buku Ucapan menampilkan nama, status hadir/tidak hadir, dan pesan opsional. Jumlah tamu disimpan bersama konfirmasi, tetapi tidak dikirim melalui API publik.

Ucapan baru tampil otomatis untuk semua pengunjung yang sedang membuka undangan, di perangkat atau browser apa pun, tanpa perlu memuat ulang halaman. Data tidak disimpan di browser tamu.

Netlify menerapkan migrasi database otomatis saat deploy. Untuk menjalankan situs secara lokal, gunakan `netlify dev --port 8889`.

Musik, kalender, dan lokasi
---------------------------
Musik memakai public/assets/audio.mp3. Jika browser memblokir pemutaran otomatis, tombol Buka Undangan atau tombol musik tetap bisa memulainya. Tautan lokasi dan unduhan kalender tetap tersedia di bagian Save the Date.
