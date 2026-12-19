-- Apply to the existing Fijas Workspace project only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fijas-vendor-invoices', 'fijas-vendor-invoices', false, 5242880,
        array['application/pdf', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

create policy "Fijas invoices owner read" on storage.objects for select to authenticated
using (bucket_id = 'fijas-vendor-invoices' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Fijas invoices owner upload" on storage.objects for insert to authenticated
with check (bucket_id = 'fijas-vendor-invoices' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Fijas invoices owner remove" on storage.objects for delete to authenticated
using (bucket_id = 'fijas-vendor-invoices' and (storage.foldername(name))[1] = (select auth.uid())::text);
