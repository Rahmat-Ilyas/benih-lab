# API key AI per akun

## Firebase Hosting gratis

Build standar mengirim permintaan browser langsung ke endpoint resmi provider yang dipilih. Provider yang tersedia adalah Google Gemini, OpenAI, OpenRouter, Groq, Mistral AI, dan DeepSeek. Pengguna membuka **Pengaturan AI**, memilih provider dan model, lalu menempelkan key pribadi dan membuat kata sandi khusus. **Tes Koneksi** dapat memakai key yang sedang diketik. **Simpan API Key** mengenkripsi key dengan AES-256-GCM dan menyimpannya per akun dan provider di Firestore. Kunci enkripsi diturunkan dari kata sandi menggunakan PBKDF2 dengan garam acak. Kata sandi dan key yang terbuka hanya berada di memori halaman.

Setelah refresh atau saat membuka BenihLab di perangkat lain, masuk ke akun Firebase yang sama dan pilih **Buka Kunci** di Pengaturan AI. Pengguna yang lupa kata sandi dapat menyimpan ulang API key dengan kata sandi baru. Firestore mengizinkan akses dokumen terenkripsi hanya untuk pemilik akun yang terverifikasi. Key OpenRouter dari versi awal tetap bisa dibuka dari akun yang sama. Kuota atau biaya permintaan AI dibebankan oleh provider kepada akun pemilik API key.

Publikasikan aturan Firestore dan build frontend secara bersamaan saat mengaktifkan mode ini:

```sh
npm run build
firebase deploy --only firestore:rules,hosting:benih-lab
```

`npm run dev` menjalankan frontend dalam mode browser yang sama. Pengembangan lokal membutuhkan akses ke project Firebase yang sudah memiliki aturan terbaru.

## Mode backend Express opsional

Setel `VITE_AI_TRANSPORT=server` untuk memakai backend Express. Mode ini menyimpan key di koleksi Firestore yang hanya bisa diakses backend melalui identitas layanan. **Tes Koneksi** bisa memakai key yang sedang diketik atau key yang tersimpan.

1. Buat `.env` dari `.env.example` dan isi `AI_CREDENTIAL_ENCRYPTION_KEY` dengan hasil `openssl rand -base64 32`. Gunakan nilai yang sama setiap kali menjalankan backend yang mengakses penyimpanan yang sama.
2. Siapkan [Application Default Credentials](https://cloud.google.com/docs/authentication/provide-credentials-adc) untuk mengakses Firestore. Akun lokal yang menjalankan backend memerlukan izin baca, buat, perbarui, dan hapus dokumen pada database.
3. Jalankan `npm run dev`. `npm run test:ai` menguji rute Express dengan Firebase, Firestore, dan provider simulasi tanpa memerlukan akun cloud.

## Deploy mode backend ke Cloud Run

GitHub Actions dapat menambahkan rewrite `/api/ai/**` ke Cloud Run. Siapkan satu layanan di project Firebase yang sama sebelum mengaktifkan rewrite. [Dokumentasi Firebase Hosting](https://firebase.google.com/docs/hosting/cloud-run)

1. Siapkan akun layanan runtime dengan akses Firestore, misalnya `roles/datastore.user` terbatas ke database BenihLab. Buat secret `benihlab-ai-encryption-key` di Secret Manager dengan nilai dari `openssl rand -base64 32`. Beri akun layanan runtime izin `roles/secretmanager.secretAccessor` pada secret tersebut. Simpan nilai itu secara persisten selama masih ada key pengguna yang dienkripsi dengannya. [Dokumentasi Cloud Run](https://cloud.google.com/run/docs/configuring/services/secrets)
2. Dari root proyek, deploy source dengan Dockerfile yang disediakan. Sesuaikan project, wilayah, dan email akun layanan. Gunakan nomor versi secret yang tetap untuk semua revisi yang mengakses database ini.

   ```sh
   gcloud run deploy benihlab-ai \
     --project gen-lang-client-0013956478 \
     --region asia-southeast2 \
     --source . \
     --service-account YOUR_RUNTIME_SERVICE_ACCOUNT \
     --allow-unauthenticated \
     --set-secrets AI_CREDENTIAL_ENCRYPTION_KEY=benihlab-ai-encryption-key:1
   ```

   Firebase Hosting meneruskan permintaan HTTPS ke Cloud Run. Setiap rute AI tetap memverifikasi token login Firebase di Express. [Dokumentasi penerusan ke Cloud Run](https://firebase.google.com/docs/hosting/cloud-run)

3. Di GitHub, atur repository variable `BENIHLAB_AI_CLOUD_RUN_SERVICE` ke `benihlab-ai`. Atur `BENIHLAB_AI_CLOUD_RUN_REGION` jika memakai wilayah selain `asia-southeast2`. Jalankan workflow **Deploy Firebase Hosting**. Untuk memperbarui backend, deploy lagi layanan Cloud Run yang sama.
4. Di `benih-lab.web.app`, masuk dan uji simpan, tes koneksi, pindai nota, serta hapus key menggunakan akun uji. Pastikan akun kedua yang belum menyimpan key diminta mengisi key sendiri.
