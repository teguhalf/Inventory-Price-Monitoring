-- Automatically generate an informative price-change note when the user leaves it blank.
-- Explicit user-entered notes are preserved.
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
  v_price_difference NUMERIC(18, 2);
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

  IF v_price_changed THEN
    v_price_difference := abs(p_new_price - v_old_price);
    IF v_clean_note IS NULL THEN
      IF p_new_price > v_old_price THEN
        v_clean_note := format(
          'Harga mengalami kenaikan sebesar %s (%s%%) dibandingkan harga sebelumnya.',
          to_char(v_price_difference, 'FM999G999G999G990D00'),
          CASE
            WHEN v_old_price = 0 THEN 'Tidak dapat dihitung karena harga sebelumnya Rp0'
            ELSE to_char((v_price_difference / NULLIF(v_old_price, 0)) * 100, 'FM999G990D00') || '%'
          END
        );
      ELSE
        v_clean_note := format(
          'Harga mengalami penurunan sebesar %s (%s%%) dibandingkan harga sebelumnya.',
          to_char(v_price_difference, 'FM999G999G999G990D00'),
          CASE
            WHEN v_old_price = 0 THEN 'Tidak dapat dihitung karena harga sebelumnya Rp0'
            ELSE to_char((v_price_difference / NULLIF(v_old_price, 0)) * 100, 'FM999G990D00') || '%'
          END
        );
      END IF;
    END IF;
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
