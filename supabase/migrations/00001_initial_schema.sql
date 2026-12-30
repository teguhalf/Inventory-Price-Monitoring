-- =============================================================================
-- Inventory Price Monitoring System — Initial Schema, RLS, & RPC Functions
-- =============================================================================

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. Helper: Updated At Trigger Function
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- -----------------------------------------------------------------------------
-- 2. Table: profiles
-- -----------------------------------------------------------------------------
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT,
  email TEXT,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'user')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Helper function to check active admin without RLS recursion
CREATE OR REPLACE FUNCTION public.is_active_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'admin'
      AND is_active = TRUE
  );
$$;

-- Helper function to check active authenticated user
CREATE OR REPLACE FUNCTION public.is_active_user()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND is_active = TRUE
  );
$$;

-- Trigger: Auto-create profile when a new auth user signs up
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email, role, is_active)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', split_part(NEW.email, '@', 1)),
    NEW.email,
    'user', -- Always default to 'user'; admin promotion is strictly manual/backend
    TRUE
  )
  ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        updated_at = NOW();
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- Trigger: Sync email updates from auth.users to profiles
CREATE OR REPLACE FUNCTION public.handle_user_email_updated()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.email IS DISTINCT FROM OLD.email THEN
    UPDATE public.profiles
    SET email = NEW.email,
        updated_at = NOW()
    WHERE id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_updated
  AFTER UPDATE OF email ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_user_email_updated();

-- Trigger: Prevent non-admin users from escalating role or changing is_active
CREATE OR REPLACE FUNCTION public.protect_profile_privileged_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- If executed by service_role or SQL editor (auth.uid() IS NULL), allow
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  -- Regular users cannot modify role or is_active
  IF NOT public.is_active_admin() THEN
    IF NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'Forbidden: You cannot modify your own role.';
    END IF;
    IF NEW.is_active IS DISTINCT FROM OLD.is_active THEN
      RAISE EXCEPTION 'Forbidden: You cannot modify account active status.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_protect_profile_fields
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_profile_privileged_fields();

-- -----------------------------------------------------------------------------
-- 3. Table: items
-- -----------------------------------------------------------------------------
CREATE TABLE public.items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_code TEXT UNIQUE NOT NULL,
  item_name TEXT NOT NULL,
  category TEXT,
  specification TEXT,
  unit TEXT,
  current_price NUMERIC(18, 2) NOT NULL CHECK (current_price >= 0),
  photo_path TEXT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES public.profiles(id),
  updated_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ NULL
);

CREATE INDEX idx_items_item_code ON public.items (item_code);
CREATE INDEX idx_items_item_name ON public.items (item_name);
CREATE INDEX idx_items_category ON public.items (category);
CREATE INDEX idx_items_is_active ON public.items (is_active);
CREATE INDEX idx_items_updated_at ON public.items (updated_at DESC);

CREATE TRIGGER trg_items_updated_at
  BEFORE UPDATE ON public.items
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 4. Table: price_history
-- -----------------------------------------------------------------------------
CREATE TABLE public.price_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id UUID NOT NULL REFERENCES public.items(id) ON DELETE RESTRICT,
  old_price NUMERIC(18, 2) NULL CHECK (old_price IS NULL OR old_price >= 0),
  new_price NUMERIC(18, 2) NOT NULL CHECK (new_price >= 0),
  changed_by UUID REFERENCES public.profiles(id),
  change_note TEXT,
  change_type TEXT NOT NULL CHECK (change_type IN ('initial', 'update')),
  changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_price_history_item_id ON public.price_history (item_id);
CREATE INDEX idx_price_history_changed_at ON public.price_history (changed_at DESC);
CREATE INDEX idx_price_history_change_type ON public.price_history (change_type);

-- -----------------------------------------------------------------------------
-- 5. Table: telegram_subscriptions
-- -----------------------------------------------------------------------------
CREATE TABLE public.telegram_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  chat_id TEXT UNIQUE NOT NULL,
  telegram_username TEXT NULL,
  telegram_first_name TEXT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 6. Table: telegram_link_tokens
-- -----------------------------------------------------------------------------
CREATE TABLE public.telegram_link_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  token_hash TEXT UNIQUE NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_telegram_link_tokens_user_id ON public.telegram_link_tokens (user_id);

-- -----------------------------------------------------------------------------
-- 7. Table: notification_outbox
-- -----------------------------------------------------------------------------
CREATE TABLE public.notification_outbox (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  price_history_id UUID NOT NULL REFERENCES public.price_history(id) ON DELETE CASCADE,
  channel TEXT NOT NULL CHECK (channel IN ('telegram', 'email')),
  recipient TEXT NOT NULL,
  payload JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'sent', 'failed')),
  attempt_count INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  locked_at TIMESTAMPTZ NULL,
  sent_at TIMESTAMPTZ NULL,
  last_error TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_outbox_history_channel_recipient UNIQUE (price_history_id, channel, recipient)
);

CREATE INDEX idx_notification_outbox_queue
  ON public.notification_outbox (status, next_attempt_at)
  WHERE status IN ('pending', 'processing');

-- -----------------------------------------------------------------------------
-- 8. Table: notification_logs
-- -----------------------------------------------------------------------------
CREATE TABLE public.notification_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  outbox_id UUID NOT NULL REFERENCES public.notification_outbox(id) ON DELETE CASCADE,
  attempt_number INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('sent', 'failed')),
  provider_message_id TEXT NULL,
  response_message TEXT NULL,
  attempted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_notification_logs_outbox_id ON public.notification_logs (outbox_id);

-- =============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- =============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.price_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.telegram_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.telegram_link_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_logs ENABLE ROW LEVEL SECURITY;

-- profiles: authenticated active users can view profiles (needed for Admin names in history)
CREATE POLICY "profiles_select_authenticated"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (public.is_active_user() OR id = auth.uid());

CREATE POLICY "profiles_update_own"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (id = auth.uid() AND is_active = TRUE)
  WITH CHECK (id = auth.uid());

-- items: active users can read active items; admins can read all items
CREATE POLICY "items_select_policy"
  ON public.items FOR SELECT
  TO authenticated
  USING (
    public.is_active_admin()
    OR (public.is_active_user() AND is_active = TRUE)
  );

-- Direct INSERT/UPDATE on items is restricted to admins (prefer using RPC functions)
CREATE POLICY "items_insert_admin"
  ON public.items FOR INSERT
  TO authenticated
  WITH CHECK (public.is_active_admin());

CREATE POLICY "items_update_admin"
  ON public.items FOR UPDATE
  TO authenticated
  USING (public.is_active_admin())
  WITH CHECK (public.is_active_admin());

-- price_history: read-only for active users (only active items) and admins (all items)
-- No INSERT/UPDATE/DELETE policies for authenticated users — only SECURITY DEFINER RPCs insert!
CREATE POLICY "price_history_select_policy"
  ON public.price_history FOR SELECT
  TO authenticated
  USING (
    public.is_active_admin()
    OR (
      public.is_active_user()
      AND EXISTS (
        SELECT 1 FROM public.items i
        WHERE i.id = price_history.item_id AND i.is_active = TRUE
      )
    )
  );

-- telegram_subscriptions: users can view and delete (disconnect) their own subscription only
CREATE POLICY "telegram_subscriptions_select_own"
  ON public.telegram_subscriptions FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY "telegram_subscriptions_delete_own"
  ON public.telegram_subscriptions FOR DELETE
  TO authenticated
  USING (user_id = auth.uid());

-- telegram_link_tokens, notification_outbox, notification_logs:
-- Strictly backend/service_role only (no policies for authenticated/anon).

-- =============================================================================
-- ATOMIC RPC FUNCTIONS
-- =============================================================================

-- 1. Create Item with Initial Price History (No notification emitted)
CREATE OR REPLACE FUNCTION public.create_item_with_initial_history(
  p_item_code TEXT,
  p_item_name TEXT,
  p_category TEXT,
  p_specification TEXT,
  p_unit TEXT,
  p_current_price NUMERIC(18, 2),
  p_photo_path TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_item_id UUID;
BEGIN
  IF v_user_id IS NULL OR NOT public.is_active_admin() THEN
    RAISE EXCEPTION 'Forbidden: Only active administrators can create items.';
  END IF;

  IF p_item_code IS NULL OR btrim(p_item_code) = '' THEN
    RAISE EXCEPTION 'Validation error: item_code is required.';
  END IF;

  IF p_item_name IS NULL OR btrim(p_item_name) = '' THEN
    RAISE EXCEPTION 'Validation error: item_name is required.';
  END IF;

  IF p_current_price IS NULL OR p_current_price < 0 THEN
    RAISE EXCEPTION 'Validation error: current_price must be non-negative.';
  END IF;

  INSERT INTO public.items (
    item_code,
    item_name,
    category,
    specification,
    unit,
    current_price,
    photo_path,
    is_active,
    created_by,
    updated_by
  )
  VALUES (
    btrim(p_item_code),
    btrim(p_item_name),
    NULLIF(btrim(COALESCE(p_category, '')), ''),
    NULLIF(btrim(COALESCE(p_specification, '')), ''),
    NULLIF(btrim(COALESCE(p_unit, '')), ''),
    p_current_price,
    p_photo_path,
    TRUE,
    v_user_id,
    v_user_id
  )
  RETURNING id INTO v_item_id;

  INSERT INTO public.price_history (
    item_id,
    old_price,
    new_price,
    changed_by,
    change_note,
    change_type
  )
  VALUES (
    v_item_id,
    NULL,
    p_current_price,
    v_user_id,
    'Harga awal saat barang ditambahkan.',
    'initial'
  );

  RETURN jsonb_build_object(
    'item_id', v_item_id
  );
END;
$$;

-- 2. Update Item with Atomic Price Change History & Notification Outbox
CREATE OR REPLACE FUNCTION public.update_item_with_price_change(
  p_item_id UUID,
  p_item_code TEXT,
  p_item_name TEXT,
  p_category TEXT,
  p_specification TEXT,
  p_unit TEXT,
  p_new_price NUMERIC(18, 2),
  p_change_note TEXT DEFAULT NULL,
  p_photo_path TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_admin_name TEXT;
  v_old_price NUMERIC(18, 2);
  v_is_active BOOLEAN;
  v_price_changed BOOLEAN := FALSE;
  v_history_id UUID := NULL;
  v_changed_at TIMESTAMPTZ := NOW();
  v_payload JSONB;
  v_clean_note TEXT := NULLIF(btrim(COALESCE(p_change_note, '')), '');
BEGIN
  IF v_user_id IS NULL OR NOT public.is_active_admin() THEN
    RAISE EXCEPTION 'Forbidden: Only active administrators can update items or prices.';
  END IF;

  IF p_item_code IS NULL OR btrim(p_item_code) = '' THEN
    RAISE EXCEPTION 'Validation error: item_code is required.';
  END IF;

  IF p_item_name IS NULL OR btrim(p_item_name) = '' THEN
    RAISE EXCEPTION 'Validation error: item_name is required.';
  END IF;

  IF p_new_price IS NULL OR p_new_price < 0 THEN
    RAISE EXCEPTION 'Validation error: price cannot be negative.';
  END IF;

  -- Lock the item row and fetch authoritative old_price from database
  SELECT current_price, is_active
  INTO v_old_price, v_is_active
  FROM public.items
  WHERE id = p_item_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Not found: Item does not exist.';
  END IF;

  IF NOT v_is_active THEN
    RAISE EXCEPTION 'Invalid state: Cannot update an inactive/deleted item.';
  END IF;

  -- Determine whether price actually changed
  v_price_changed := (p_new_price IS DISTINCT FROM v_old_price);

  IF v_price_changed AND v_clean_note IS NULL THEN
    RAISE EXCEPTION 'Validation error: change_note is required when price changes.';
  END IF;

  -- Update item record
  UPDATE public.items
  SET
    item_code = btrim(p_item_code),
    item_name = btrim(p_item_name),
    category = NULLIF(btrim(COALESCE(p_category, '')), ''),
    specification = NULLIF(btrim(COALESCE(p_specification, '')), ''),
    unit = NULLIF(btrim(COALESCE(p_unit, '')), ''),
    current_price = p_new_price,
    photo_path = p_photo_path,
    updated_by = v_user_id,
    updated_at = v_changed_at
  WHERE id = p_item_id;

  IF v_price_changed THEN
    SELECT COALESCE(NULLIF(btrim(full_name), ''), email, 'Admin')
    INTO v_admin_name
    FROM public.profiles
    WHERE id = v_user_id;

    INSERT INTO public.price_history (
      item_id,
      old_price,
      new_price,
      changed_by,
      change_note,
      change_type,
      changed_at
    )
    VALUES (
      p_item_id,
      v_old_price,
      p_new_price,
      v_user_id,
      v_clean_note,
      'update',
      v_changed_at
    )
    RETURNING id INTO v_history_id;

    v_payload := jsonb_build_object(
      'price_history_id', v_history_id,
      'item_id', p_item_id,
      'item_code', btrim(p_item_code),
      'item_name', btrim(p_item_name),
      'category', COALESCE(NULLIF(btrim(COALESCE(p_category, '')), ''), '-'),
      'old_price', v_old_price,
      'new_price', p_new_price,
      'changed_by_name', v_admin_name,
      'change_note', v_clean_note,
      'changed_at', v_changed_at
    );

    -- Enqueue Telegram notifications for all active users with verified Telegram
    INSERT INTO public.notification_outbox (
      price_history_id,
      channel,
      recipient,
      payload,
      status
    )
    SELECT
      v_history_id,
      'telegram',
      ts.chat_id,
      v_payload || jsonb_build_object('recipient_name', COALESCE(p.full_name, p.email, 'User')),
      'pending'
    FROM public.telegram_subscriptions ts
    JOIN public.profiles p ON p.id = ts.user_id
    WHERE ts.is_active = TRUE
      AND p.is_active = TRUE
    ON CONFLICT (price_history_id, channel, recipient) DO NOTHING;

    -- Enqueue Email notifications for ALL active users with valid email (including Admin)
    INSERT INTO public.notification_outbox (
      price_history_id,
      channel,
      recipient,
      payload,
      status
    )
    SELECT
      v_history_id,
      'email',
      btrim(p.email),
      v_payload || jsonb_build_object('recipient_name', COALESCE(NULLIF(btrim(p.full_name), ''), split_part(p.email, '@', 1))),
      'pending'
    FROM public.profiles p
    WHERE p.is_active = TRUE
      AND p.email IS NOT NULL
      AND btrim(p.email) <> ''
      AND p.email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$'
    ON CONFLICT (price_history_id, channel, recipient) DO NOTHING;
  END IF;

  RETURN jsonb_build_object(
    'item_id', p_item_id,
    'price_changed', v_price_changed,
    'price_history_id', v_history_id
  );
END;
$$;

-- 3. Soft Delete Item (Preserves price_history)
CREATE OR REPLACE FUNCTION public.soft_delete_item(p_item_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
BEGIN
  IF v_user_id IS NULL OR NOT public.is_active_admin() THEN
    RAISE EXCEPTION 'Forbidden: Only active administrators can delete items.';
  END IF;

  UPDATE public.items
  SET
    is_active = FALSE,
    deleted_at = NOW(),
    updated_by = v_user_id,
    updated_at = NOW()
  WHERE id = p_item_id
    AND is_active = TRUE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Not found: Active item does not exist.';
  END IF;
END;
$$;

-- 4. Claim Notification Outbox Batch (Service Role / Edge Function Only)
CREATE OR REPLACE FUNCTION public.claim_notification_outbox(p_batch_size INTEGER DEFAULT 20)
RETURNS SETOF public.notification_outbox
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  WITH due AS (
    SELECT id
    FROM public.notification_outbox
    WHERE (
      status = 'pending'
      AND next_attempt_at <= NOW()
      AND attempt_count < max_attempts
    ) OR (
      status = 'processing'
      AND locked_at < NOW() - INTERVAL '5 minutes'
      AND attempt_count < max_attempts
    )
    ORDER BY next_attempt_at ASC, created_at ASC
    LIMIT p_batch_size
    FOR UPDATE SKIP LOCKED
  )
  UPDATE public.notification_outbox o
  SET
    status = 'processing',
    locked_at = NOW()
  FROM due
  WHERE o.id = due.id
  RETURNING o.*;
END;
$$;

-- Restrict RPC permissions
REVOKE ALL ON FUNCTION public.claim_notification_outbox(INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_notification_outbox(INTEGER) TO service_role;

GRANT EXECUTE ON FUNCTION public.create_item_with_initial_history(TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_item_with_price_change(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.soft_delete_item(UUID) TO authenticated;
