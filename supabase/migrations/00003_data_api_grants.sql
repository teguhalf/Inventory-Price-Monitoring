-- =============================================================================
-- Hak akses Data API (wajib sejak Supabase tidak lagi memberi GRANT otomatis).
-- RLS tetap menentukan baris mana yang boleh diakses. Aman dijalankan berulang.
-- =============================================================================
GRANT USAGE ON SCHEMA public TO authenticated, service_role;

REVOKE ALL ON public.profiles, public.items, public.price_history,
  public.telegram_subscriptions, public.telegram_link_tokens,
  public.notification_outbox, public.notification_logs
FROM anon, authenticated;

-- Frontend (user login). Tulis data barang hanya lewat fungsi RPC.
GRANT SELECT ON public.profiles, public.items, public.price_history TO authenticated;
GRANT UPDATE (full_name) ON public.profiles TO authenticated;
GRANT SELECT, DELETE ON public.telegram_subscriptions TO authenticated;

-- Edge Functions
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles, public.items,
  public.price_history, public.telegram_subscriptions, public.telegram_link_tokens,
  public.notification_outbox, public.notification_logs
TO service_role;

-- Fungsi yang dipakai oleh RLS dan frontend
GRANT EXECUTE ON FUNCTION public.is_active_admin(), public.is_active_user() TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_item_with_initial_history(TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_item_with_price_change(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.soft_delete_item(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.claim_notification_outbox(INTEGER) TO service_role;

-- Profil untuk akun yang dibuat sebelum trigger dipasang
INSERT INTO public.profiles (id, full_name, email)
SELECT u.id, COALESCE(u.raw_user_meta_data ->> 'full_name', split_part(u.email, '@', 1)), u.email
FROM auth.users u
ON CONFLICT (id) DO NOTHING;

NOTIFY pgrst, 'reload schema';
