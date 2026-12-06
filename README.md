# Laporan Tugas Praktikum 10 — Authentication dan Authorization Diary App

**Mata Kuliah:** Mobile Programming  
**Pertemuan:** 10  
**Studi Kasus:** Private Diary App (`diary-api10` + `diary-app10`)  

---

## 1. Penjelasan Konsep Keamanan (Sesuai Tugas Mahasiswa Bab 30.1)

### 1.1. Authentication vs Authorization
| Aspek | Authentication | Authorization |
| :--- | :--- | :--- |
| **Pertanyaan Inti** | *"Siapa pengguna ini?"* | *"Apa yang boleh dilakukan/diakses oleh pengguna ini?"* |
| **Proses pada Diary App** | Saat pengguna melakukan **Register** dan **Login** (`POST /api/auth/register`, `POST /api/auth/login`), server memverifikasi email dan mencocokkan password terhadap `password_hash` di MySQL dengan `bcrypt.compare()`. Jika valid, server menerbitkan **JWT** bertanda tangan berisi `sub: String(user.id)`. | Pada setiap request ke `/api/diaries` dan `/api/auth/me`, middleware `requireAuth` memverifikasi token Bearer dan mengisi `req.userId`. Selanjutnya, query SQL memeriksa kepemilikan (`WHERE id = ? AND user_id = ?`) sehingga pengguna hanya dapat melihat, mengubah, atau menghapus catatan miliknya sendiri. |
| **Status HTTP jika Gagal** | `401 Unauthorized` (email/password salah, token tidak ada, token tidak valid/expired). | `404 Not Found` saat mengakses `id` diary milik akun lain (sengaja mengembalikan `404` agar tidak membocorkan keberadaan catatan milik pengguna lain). |

### 1.2. Hashing vs Enkripsi
| Aspek | Hashing (`bcryptjs`) | Enkripsi (Encryption) |
| :--- | :--- | :--- |
| **Sifat Proses** | **Satu arah (*one-way*)**. Hash tidak dapat dikembalikan ke password asli. | **Dua arah (*two-way*)**. Ciphertext dapat didekripsi kembali menjadi plaintext menggunakan kunci. |
| **Tujuan** | Menyimpan password di database secara aman. Jika database bocor, penyerang tidak memperoleh password asli pengguna. | Melindungi kerahasiaan data saat disimpan atau dikirim agar tetap bisa dibaca kembali oleh pihak yang memiliki kunci dekripsi. |
| **Implementasi pada Modul 10** | Menggunakan `bcrypt.hash(password, 12)` dengan *salt* otomatis dan *cost factor* 12 (menghasilkan string 60 karakter berawalan `$2b$`). Verifikasi login dilakukan memakai `bcrypt.compare(password, user.password_hash)`. | Tidak digunakan untuk penyimpanan password. **JWT (`HS256`)** juga bukan enkripsi — payload JWT hanya di-encode Base64URL dan ditandatangani (HMAC-SHA256) untuk menjamin integritas, sehingga password tidak pernah dimasukkan ke payload JWT. |

### 1.3. Mengapa `WHERE user_id = ?` Diperlukan?
1. **Mencegah *Broken Object Level Authorization* (BOLA / IDOR):** Jika query hanya menggunakan `WHERE id = ?`, pengguna B yang memiliki JWT valid bisa menebak atau mengenumerasi `id` diary milik pengguna A (misalnya `GET /api/diaries/1`, `PUT /api/diaries/1`, `DELETE /api/diaries/1`) dan membaca atau memanipulasi data pribadi pengguna lain.
2. **Isolasi Data di Level Database:** Klausa `WHERE user_id = ?` pada `SELECT`, `UPDATE`, dan `DELETE` memastikan bahwa `req.userId` (yang berasal dari JWT terverifikasi, bukan dari `req.body`) benar-benar membatasi baris yang boleh diakses atau dimutasi.
3. **Proteksi UI Saja Tidak Cukup:** Menyembunyikan catatan milik akun lain di frontend (React Native / Redux) tidak menghentikan request langsung via Postman, `curl`, atau script. Validasi kepemilikan wajib ditegakkan di backend pada query SQL mutasi dan pembacaan itu sendiri.

---

## 2. Data Akun & Catatan pada Database (`diary_app10`)

Sesuai tugas praktikum, telah dibuat **dua akun** (selain akun awal) dengan **minimal dua diary per akun**, dan diverifikasi langsung di MariaDB/MySQL:

### Tabel `users` (Verifikasi Hashing Tanpa Menampilkan Hash Lengkap)
```sql
USE diary_app10;
SELECT id, name, email FROM users ORDER BY id;
SELECT id, email, CHAR_LENGTH(password_hash) AS panjang_hash, LEFT(password_hash, 4) AS prefix_hash FROM users ORDER BY id;
```

| `id` | `name` | `email` | `panjang_hash` | `prefix_hash` |
| :---: | :--- | :--- | :---: | :---: |
| 1 | Afdhal Tsany Nurrizki | `sanynurizki@gmail.com` | 60 | `$2b$` |
| 2 | Budi (Akun A) | `budi@example.com` | 60 | `$2b$` |
| 4 | Siti (Akun B) | `siti@example.com` | 60 | `$2b$` |

### Tabel `diaries` (Minimal 2 Diary per Akun)
```sql
SELECT id, user_id, title, diary_date, mood FROM diaries ORDER BY id;
```

| `id` | `user_id` | `title` | `diary_date` | `mood` |
| :---: | :---: | :--- | :---: | :---: |
| 1 | 2 | Belajar JWT | 2026-12-04 | 😊 |
| 2 | 2 | Praktikum Modul 10 | 2026-12-04 | 🚀 |
| 4 | 4 | Diary Siti Pertama | 2026-12-04 | ✨ |
| 5 | 4 | Review Keamanan Password | 2026-12-04 | 🔐 |

---

## 3. Hasil Pengujian Endpoint API & Tes Negatif (Setara Postman)

Koleksi Postman siap pakai telah disimpan di [Diary_App_10.postman_collection.json](file:///D:/kuli%20ah/Semester%205/React%20Native/modul10/Diary_App_10.postman_collection.json).  
Berikut hasil pengujian aktual terhadap backend `http://localhost:3000`:

| Request | Auth / Token | Status | Hasil Aktual |
| :--- | :--- | :---: | :--- |
| `GET /health` | No Auth | `200` | `{"status":"ok"}` |
| `POST /api/auth/register` (Budi) | No Auth | `201` | `{"id":2,"name":"Budi","email":"budi@example.com"}` |
| `POST /api/auth/register` (Budi duplikat) | No Auth | `409` | `{"message":"Email sudah terdaftar"}` |
| `POST /api/auth/register` (Siti) | No Auth | `201` | `{"id":4,"name":"Siti","email":"siti@example.com"}` |
| `POST /api/auth/login` (Password salah) | No Auth | `401` | `{"message":"Email/password salah"}` |
| `POST /api/auth/login` (Budi & Siti) | No Auth | `200` | Mengembalikan `token` JWT dan object `user` tanpa `password_hash` |
| `GET /api/auth/me` | Bearer Token A | `200` | `{"id":2,"name":"Budi","email":"budi@example.com"}` |
| `GET /api/auth/me` | Tanpa Token | `401` | `{"message":"Token diperlukan"}` |
| `GET /api/auth/me` | Token Palsu | `401` | `{"message":"Token tidak valid/expired"}` |
| `POST /api/diaries` (Budi #1–#3, Siti #1–#2) | Token A / B | `201` | Diary tersimpan dengan `user_id` dari JWT |
| `GET /api/diaries` | Token A | `200` | Hanya menampilkan diary milik Budi (`user_id = 2`) |
| `GET /api/diaries` | Token B | `200` | Hanya menampilkan diary milik Siti (`user_id = 4`), tanpa catatan Budi |
| `GET /api/diaries/1` (milik Budi) | **Token B (Lintas Akun)** | **`404`** | `{"message":"Diary tidak ada"}` (**Ditolak**) |
| `PUT /api/diaries/1` (milik Budi) | **Token B (Lintas Akun)** | **`404`** | `{"message":"Diary tidak ada"}` (**Ditolak**, data Budi tetap utuh) |
| `DELETE /api/diaries/1` (milik Budi) | **Token B (Lintas Akun)** | **`404`** | `{"message":"Diary tidak ada"}` (**Ditolak**, data Budi tetap utuh) |
| `GET /api/diaries` | Tanpa Token | `401` | `{"message":"Token diperlukan"}` |
| `PUT /api/diaries/3` | Token A | `200` | Diary berhasil diperbarui oleh pemiliknya |
| `DELETE /api/diaries/3` | Token A | `200` | `{"message":"Diary dihapus"}` |

---

## 4. Hasil Pengujian & Screenshot Aplikasi Mobile (`diary-app10`)

TypeScript check (`tsc --noEmit`) lulus tanpa error (`exit code 0`), dan seluruh alur UI diuji end-to-end pada Expo Web (`http://localhost:8081`):

### 4.1. Halaman Login (Protected Route Saat Belum Login) & Uji Password Salah
| Halaman Login Awal | Uji Password Salah (`401`) |
| :---: | :---: |
| ![Login Screen](screenshots/01-login-screen.png) | ![Login Wrong Password](screenshots/03-login-wrong-password.png) |

### 4.2. Halaman Register (dengan Toggle Ikon Mata Password)
![Register Screen](screenshots/02-register-screen.png)

### 4.3. Home Akun A (Budi) & Tambah Diary (Create)
| Home Akun A (Budi) | Tambah Diary (Create) |
| :---: | :---: |
| ![Home Akun A](screenshots/04-home-akun-a.png) | ![Create Diary](screenshots/05-create-diary.png) |

### 4.4. Detail, Edit (Update), dan Konfirmasi Hapus (Delete)
| Detail Diary | Edit Diary | Konfirmasi Hapus |
| :---: | :---: | :---: |
| ![Detail Diary](screenshots/06-detail-diary.png) | ![Edit Diary](screenshots/07-edit-diary.png) | ![Delete Confirm](screenshots/08-delete-confirm.png) |

### 4.5. Logout & Isolasi Data pada Akun B (Siti)
Setelah Budi menekan **Logout**, token dihapus dan Redux state direset (`signedOut()`), sehingga `Stack.Protected` otomatis mengembalikan navigasi ke halaman Login. Saat login sebagai **Siti (Akun B)**, hanya diary milik Siti yang muncul dan tidak ada satu pun diary Budi yang terlihat.

| Logout Kembali ke Login | Home Akun B (Siti — Terisolasi) |
| :---: | :---: |
| ![Logout Back to Login](screenshots/09-logout-back-to-login.png) | ![Home Akun B Isolated](screenshots/10-home-akun-b-isolated.png) |

---

## 5. Checklist Akhir Mahasiswa (Bab 31)

- [x] Database `diary_app10` dan tabel `users`, `diaries` tersedia.
- [x] Backend aktif dan `/health` berhasil (`{"status":"ok"}`).
- [x] Register dan login berhasil; password tersimpan sebagai hash bcryptjs (`$2b$`, 60 karakter), bukan teks asli.
- [x] JWT valid menghasilkan `200`; token hilang/palsu menghasilkan `401`.
- [x] CRUD akun A berhasil; akun B ditolak (`404`) untuk ID akun A.
- [x] Project Expo berjalan; struktur folder `app` dan `src` sesuai modul (`tsc --noEmit` lulus).
- [x] Halaman Login, Register, Home, Create, Detail, dan Edit tampil dan berfungsi.
- [x] Tombol mata password berfungsi; logout membersihkan sesi dan state Redux.
