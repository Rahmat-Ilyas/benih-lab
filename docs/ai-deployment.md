# API key AI per akun

Pengguna membuka **Pengaturan AI**, memilih penyedia dan model, lalu menempelkan API key miliknya. **Tes Koneksi** bisa memakai key yang sedang diketik atau key yang sudah tersimpan. **Simpan Pengaturan** menyimpan key baru jika kolomnya terisi. Pengguna dapat mengganti atau menghapus key tiap penyedia. Pindai nota dan audit BEP memerlukan key tersimpan untuk penyedia yang aktif.

API key mengikuti akun Firebase dan disimpan terenkripsi dengan AES-256-GCM dalam database Firestore yang dipakai BenihLab. Hanya backend yang menggunakan kredensial layanan Google Cloud untuk membaca dan menulisnya. Status di web hanya berisi waktu penyimpanan per penyedia. Pilihan model dan penyedia tersimpan per akun pada browser yang dipakai.

## Pengembangan lokal

1. Buat `.env` dari `.env.example` dan isi `AI_CREDENTIAL_ENCRYPTION_KEY` dengan hasil `openssl rand -base64 32`. Gunakan nilai yang sama setiap kali menjalankan backend yang mengakses penyimpanan yang sama.
2. Siapkan [Application Default Credentials](https://cloud.google.com/docs/authentication/provide-credentials-adc) untuk mengakses Firestore. Akun lokal yang menjalankan backend memerlukan izin baca, buat, perbarui, dan hapus dokumen pada database.
3. Jalankan `npm run dev`. `npm run test:ai` menguji rute Express dengan Firebase, Firestore, dan provider simulasi tanpa memerlukan akun cloud.

## Firebase Hosting dan Cloud Run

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
