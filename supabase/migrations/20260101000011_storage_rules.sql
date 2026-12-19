-- Migration 11: storage buckets and storage access rules.
--   product-images    public read, 2 MB, images only, folder <farmer id>/<product id>/
--   avatars           public read, 1 MB, images only, exactly <user id>/avatar.webp
--   verification-docs PRIVATE, 5 MB, pdf or images, folder <user id>/ ; admins read and delete

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('product-images',    'product-images',    true,  2097152, array['image/jpeg','image/png','image/webp']),
  ('avatars',           'avatars',           true,  1048576, array['image/jpeg','image/png','image/webp']),
  ('verification-docs', 'verification-docs', false, 5242880, array['application/pdf','image/jpeg','image/png'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- product images: only the owning farmer writes inside their own folder
create policy product_images_owner_select on storage.objects for select to authenticated
  using (bucket_id = 'product-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy product_images_owner_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'product-images' and (storage.foldername(name))[1] = (select auth.uid())::text
              and (select public.app_role()) = 'farmer');
create policy product_images_owner_update on storage.objects for update to authenticated
  using (bucket_id = 'product-images' and (storage.foldername(name))[1] = (select auth.uid())::text
         and (select public.app_role()) = 'farmer')
  with check (bucket_id = 'product-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy product_images_owner_delete on storage.objects for delete to authenticated
  using (bucket_id = 'product-images' and (storage.foldername(name))[1] = (select auth.uid())::text
         and (select public.app_role()) = 'farmer');

-- avatars: one fixed file per user
create policy avatars_owner_select on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy avatars_owner_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and name = (select auth.uid())::text || '/avatar.webp'
              and (select public.app_role()) is not null);
create policy avatars_owner_update on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and name = (select auth.uid())::text || '/avatar.webp'
         and (select public.app_role()) is not null)
  with check (bucket_id = 'avatars' and name = (select auth.uid())::text || '/avatar.webp');
create policy avatars_owner_delete on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and name = (select auth.uid())::text || '/avatar.webp'
         and (select public.app_role()) is not null);

-- admins can remove inappropriate pictures
create policy images_admin_delete on storage.objects for delete to authenticated
  using (bucket_id in ('product-images', 'avatars') and (select public.is_admin()));

-- verification documents: private. Farmers and companies upload into their own folder;
-- the owner and admins can read; only admins delete (after a decision).
create policy verification_docs_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'verification-docs' and (storage.foldername(name))[1] = (select auth.uid())::text
              and (select public.app_role()) in ('farmer', 'company'));
create policy verification_docs_select on storage.objects for select to authenticated
  using (bucket_id = 'verification-docs'
         and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.is_admin())));
create policy verification_docs_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'verification-docs' and (select public.is_admin()));
