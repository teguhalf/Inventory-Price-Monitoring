-- =============================================================================
-- Profile avatar Storage policy repair
-- =============================================================================
-- The avatar uploader creates a fresh, unique object path for each upload.
-- Keep all object operations scoped to the authenticated user's own folder.

DROP POLICY IF EXISTS "profile_avatars_select_own" ON storage.objects;
DROP POLICY IF EXISTS "profile_avatars_insert_own" ON storage.objects;
DROP POLICY IF EXISTS "profile_avatars_update_own" ON storage.objects;
DROP POLICY IF EXISTS "profile_avatars_delete_own" ON storage.objects;

-- SELECT is needed for authenticated Storage operations such as listing/upsert.
CREATE POLICY "profile_avatars_select_own"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'profile-avatars'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    AND public.is_active_user()
  );

CREATE POLICY "profile_avatars_insert_own"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'profile-avatars'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    AND public.is_active_user()
  );

CREATE POLICY "profile_avatars_update_own"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'profile-avatars'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    AND public.is_active_user()
  )
  WITH CHECK (
    bucket_id = 'profile-avatars'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    AND public.is_active_user()
  );

CREATE POLICY "profile_avatars_delete_own"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'profile-avatars'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    AND public.is_active_user()
  );
