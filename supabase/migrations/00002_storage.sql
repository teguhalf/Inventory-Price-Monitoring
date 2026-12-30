-- =============================================================================
-- Storage Bucket Configuration: item-images
-- =============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'item-images',
  'item-images',
  FALSE,
  5242880, -- 5 MB
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
SET
  public = FALSE,
  file_size_limit = 5242880,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];

-- RLS for storage.objects in item-images
-- Active authenticated users can view/download item images
CREATE POLICY "item_images_select_authenticated"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'item-images'
    AND public.is_active_user()
  );

-- Only active admins can upload item images
CREATE POLICY "item_images_insert_admin"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'item-images'
    AND public.is_active_admin()
  );

-- Only active admins can update item images
CREATE POLICY "item_images_update_admin"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'item-images'
    AND public.is_active_admin()
  )
  WITH CHECK (
    bucket_id = 'item-images'
    AND public.is_active_admin()
  );

-- Only active admins can delete item images
CREATE POLICY "item_images_delete_admin"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'item-images'
    AND public.is_active_admin()
  );
