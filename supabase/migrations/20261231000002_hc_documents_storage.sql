-- Private Supabase Storage bucket for HC Document Control versions
-- Follows the same security pattern as `hc-evidences`.

alter table public.hc_document_versions
  add column if not exists storage_path text,
  add column if not exists mime_type text,
  add column if not exists file_size bigint check (file_size is null or file_size > 0);

insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'hc-documents',
  'hc-documents',
  false,
  15728640, -- 15 MB
  array[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/plain',
    'image/jpeg',
    'image/png',
    'image/webp'
  ]::text[]
)
on conflict (id) do update
set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "hc_documents_storage_select" on storage.objects;
create policy "hc_documents_storage_select"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'hc-documents'
    and public.is_hc_member()
  );

drop policy if exists "hc_documents_storage_insert" on storage.objects;
create policy "hc_documents_storage_insert"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'hc-documents'
    and public.is_hc_validator()
  );

drop policy if exists "hc_documents_storage_update" on storage.objects;
create policy "hc_documents_storage_update"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'hc-documents'
    and public.is_hc_validator()
  )
  with check (
    bucket_id = 'hc-documents'
    and public.is_hc_validator()
  );

drop policy if exists "hc_documents_storage_delete" on storage.objects;
create policy "hc_documents_storage_delete"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'hc-documents'
    and public.is_hc_validator()
  );
