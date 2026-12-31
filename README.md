# Inventory Price Monitoring System

Aplikasi web internal perusahaan untuk mencatat, memantau, dan mendokumentasikan perubahan harga barang inventaris secara transparan dan real-time. Dirancang untuk beroperasi dengan **biaya Rp0 (100% Free Tier)**.

---

## Arsitektur & Teknologi

- **Frontend**: React, Vite, TypeScript, Tailwind CSS v4, Lucide React, Recharts, React Router, React Hook Form, Zod, `react-easy-crop`.
- **Backend & Database**: Supabase (PostgreSQL, Supabase Auth, Row Level Security, Storage private bucket `item-images`, Edge Functions Deno).
- **Notifikasi**: Telegram Bot API & Brevo Transactional Email API melalui pola **Transactional Outbox** (`notification_outbox` + `notification_logs`) dengan `FOR UPDATE SKIP LOCKED` dan exponential backoff retry.
- **Hosting**: Cloudflare Pages (Frontend) + Supabase Free Tier (Backend/DB/Storage).

---

## 1. Persiapan Lokal

```bash
npm install
cp .env.example .env
```

Isi `.env` **hanya** dengan credential publik frontend:

```env
VITE_SUPABASE_URL=https://<PROJECT_REF>.supabase.co
VITE_SUPABASE_ANON_KEY=<YOUR_SUPABASE_ANON_KEY>
```

> **Penting**: Jangan pernah menaruh `SUPABASE_SERVICE_ROLE_KEY`, `TELEGRAM_BOT_TOKEN`, atau `BREVO_API_KEY` di frontend atau file `.env` frontend.

Jalankan server pengembangan:

```bash
npm run dev
```

---

## 2. Setup Database Supabase & Storage

1. Buat project baru di [Supabase Dashboard](https://supabase.com/dashboard) (Free Plan).
2. Jalankan file migrasi secara berurutan melalui **SQL Editor** atau Supabase CLI (`supabase db push`):
   - `supabase/migrations/00001_initial_schema.sql`
   - `supabase/migrations/00002_storage.sql`
   - `supabase/migrations/00003_data_api_grants.sql` (hak akses tabel; tanpa ini semua query ditolak pada project Supabase baru)
   - `supabase/migrations/00004_profile_avatars.sql` (kolom foto profil dan bucket `profile-avatars`)
   - `supabase/migrations/00005_fix_profile_avatar_storage_policies.sql` (perbaikan kebijakan RLS Storage untuk membaca dan mengelola foto profil sendiri)
3. Migrasi akan membuat:
   - Tabel `profiles`, `items`, `price_history`, `telegram_subscriptions`, `telegram_link_tokens`, `notification_outbox`, `notification_logs`.
   - Trigger otomatis pembuatan profil saat registrasi (`role = 'user'`), serta proteksi anti-eskalasi role.
   - Fungsi RPC atomik: `create_item_with_initial_history`, `update_item_with_price_change`, `soft_delete_item`, dan `claim_notification_outbox`.
   - Storage private bucket `item-images` (maksimal 5 MB, format JPEG/PNG/WebP, upload/delete khusus Admin), serta bucket publik `profile-avatars` (maksimal 5 MB; setiap pengguna hanya dapat mengelola foto profil miliknya sendiri). Foto profil dipotong persegi, di-resize menjadi 512 × 512 px, dan dikonversi ke WebP sebelum diunggah.

---

## 3. Setup Admin Pertama (Bootstrap)

Demi keamanan, registrasi dari frontend selalu menghasilkan role `user`. Untuk mengangkat akun Admin pertama:

1. Buat akun di **Supabase Dashboard → Authentication → Users → Add user**.
2. Buka **Supabase Dashboard → SQL Editor** dan jalankan:

```sql
UPDATE public.profiles
SET role = 'admin', is_active = TRUE
WHERE email = 'admin@perusahaan.com';
```

---

## 4. Pengaturan Secrets Backend (Supabase Edge Functions)

Atur secrets berikut melalui Supabase CLI (`supabase secrets set`) atau **Supabase Dashboard → Project Settings → Edge Functions → Secrets**:

```bash
supabase secrets set \
  TELEGRAM_BOT_TOKEN=<YOUR_TELEGRAM_BOT_TOKEN> \
  TELEGRAM_BOT_USERNAME=<YOUR_BOT_USERNAME_WITHOUT_AT> \
  TELEGRAM_WEBHOOK_SECRET=<RANDOM_LONG_SECRET_STRING> \
  BREVO_API_KEY=<YOUR_BREVO_API_KEY> \
  BREVO_SENDER_EMAIL=<VERIFIED_SENDER_EMAIL> \
  BREVO_SENDER_NAME="Inventory Price Monitoring" \
  APP_BASE_URL=https://<YOUR_CLOUDFLARE_PAGES_DOMAIN>
```

Deploy seluruh Edge Functions:

```bash
supabase functions deploy create-telegram-link-token
supabase functions deploy telegram-webhook --no-verify-jwt
supabase functions deploy send-email --no-verify-jwt
supabase functions deploy process-notifications --no-verify-jwt
```

> Catatan: `telegram-webhook` memvalidasi header `X-Telegram-Bot-Api-Secret-Token`, dan `send-email` memvalidasi `SUPABASE_SERVICE_ROLE_KEY`.

---

## 5. Setup Telegram Bot & Webhook

1. Buka `@BotFather` di Telegram, jalankan `/newbot`, lalu ikuti instruksi untuk mendapatkan **Bot Token** dan **Bot Username**.
2. Daftarkan webhook Telegram menuju Edge Function `telegram-webhook` dengan secret token:

```bash
curl -X POST "https://api.telegram.org/bot<TELEGRAM_BOT_TOKEN>/setWebhook" \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://<PROJECT_REF>.supabase.co/functions/v1/telegram-webhook",
    "secret_token": "<TELEGRAM_WEBHOOK_SECRET>"
  }'
```

3. User dapat menghubungkan akunnya dari halaman **Profil User → Hubungkan Telegram** (menggunakan token hash SHA-256 sekali pakai dengan masa berlaku 15 menit).

---

## 6. Setup Brevo Transactional Email

1. Buat akun gratis di [Brevo](https://www.brevo.com/) (Free Tier mendukung hingga 300 email/hari).
2. Verifikasi email pengirim pada menu **Senders, Domains & Dedicated IPs**.
3. Buat API Key v3 pada menu **SMTP & API → API Keys**, lalu simpan ke secret `BREVO_API_KEY`.

---

## 7. Penjadwalan Notification Dispatcher (Free Tier)

- Jika project Supabase Free Tier Anda mendukung `pg_cron` dan `pg_net` serta Supabase Vault, aktifkan sesuai contoh di `supabase/seed.sql` agar `process-notifications` berjalan otomatis setiap 1 menit untuk memproses antrean retry (interval backoff: segera, 1 menit, 5 menit, 15 menit, 1 jam).
- **Fallback Free Tier**: Apabila `pg_cron`/`pg_net` tidak aktif pada paket Free, frontend tetap memanggil Edge Function `process-notifications` secara langsung segera setelah transaksi `update_item_with_price_change` berhasil, sementara antrean yang gagal tetap aman tersimpan di `notification_outbox` untuk diproses ulang.

---

## 8. Deployment ke Cloudflare Pages

1. Push repository ke GitHub (pastikan `.env` tidak ikut ter-commit).
2. Buka **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**.
3. Konfigurasi Build:
   - **Framework preset**: Vite
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
4. Tambahkan Environment Variables di Cloudflare Pages:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
5. File `public/_redirects` sudah disertakan untuk mendukung client-side routing React Router.

---

## 9. Verifikasi & Pengujian

Jalankan pemeriksaan TypeScript, unit test, dan build produksi:

```bash
npm run typecheck
npm run test
npm run build
```
