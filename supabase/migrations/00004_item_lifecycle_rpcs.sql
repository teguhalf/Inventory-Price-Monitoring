-- =============================================================================
-- Item Lifecycle RPCs: Reactivate & Permanent Hard Delete
-- =============================================================================

-- 1. Reactivate an inactive item
CREATE OR REPLACE FUNCTION public.reactivate_item(p_item_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
BEGIN
  IF v_user_id IS NULL OR NOT public.is_active_admin() THEN
    RAISE EXCEPTION 'Forbidden: Only active administrators can reactivate items.';
  END IF;

  UPDATE public.items
  SET
    is_active = TRUE,
    deleted_at = NULL,
    updated_by = v_user_id,
    updated_at = NOW()
  WHERE id = p_item_id
    AND is_active = FALSE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Not found: Inactive item does not exist.';
  END IF;
END;
$$;

-- 2. Permanently delete an inactive item and all its price history
CREATE OR REPLACE FUNCTION public.hard_delete_item(p_item_id UUID)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_is_active BOOLEAN;
  v_photo_path TEXT;
BEGIN
  IF v_user_id IS NULL OR NOT public.is_active_admin() THEN
    RAISE EXCEPTION 'Forbidden: Only active administrators can permanently delete items.';
  END IF;

  SELECT is_active, photo_path
  INTO v_is_active, v_photo_path
  FROM public.items
  WHERE id = p_item_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Not found: Item does not exist.';
  END IF;

  IF v_is_active THEN
    RAISE EXCEPTION 'Invalid state: Only inactive items can be permanently deleted.';
  END IF;

  -- Delete price_history first (FK is ON DELETE RESTRICT; cascades to notification_outbox & notification_logs)
  DELETE FROM public.price_history
  WHERE item_id = p_item_id;

  DELETE FROM public.items
  WHERE id = p_item_id;

  RETURN v_photo_path;
END;
$$;

GRANT EXECUTE ON FUNCTION public.reactivate_item(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.hard_delete_item(UUID) TO authenticated;
