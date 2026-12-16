-- Book submission hardening and private cover-image storage.
-- Applied to the live project on 2026-12-17; keep this file as the source-controlled migration.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'book-covers',
  'book-covers',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']::text[]
)
on conflict (id) do update
set
  name = excluded.name,
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "public read book covers" on storage.objects;
drop policy if exists "read approved book covers or own pending covers" on storage.objects;
create policy "read approved book covers or own pending covers"
on storage.objects
for select
to public
using (
  bucket_id = 'book-covers'
  and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or private.is_admin()
    or exists (
      select 1 from public.books b
      where b.cover_path = objects.name
        and b.status = 'approved'::public.book_status
    )
  )
);

drop policy if exists "users upload own book covers" on storage.objects;
create policy "users upload own book covers"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'book-covers'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "users delete unlinked own book covers" on storage.objects;
create policy "users delete unlinked own book covers"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'book-covers'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and not exists (
    select 1 from public.books b where b.cover_path = objects.name
  )
);

drop policy if exists "authenticated submit books" on public.books;
create policy "authenticated submit books"
on public.books
for insert
to authenticated
with check (
  uploader_id = (select auth.uid())
  and status = 'pending'::public.book_status
  and reviewed_by is null
  and reviewed_at is null
  and rejection_reason is null
  and allow_download = false
  and allow_translation = false
  and split_part(pdf_path, '/', 1) = (select auth.uid())::text
  and (
    cover_path is null
    or split_part(cover_path, '/', 1) = (select auth.uid())::text
  )
);

drop policy if exists "uploader update pending books" on public.books;
create policy "uploader update pending books"
on public.books
for update
to authenticated
using (
  uploader_id = (select auth.uid())
  and status = 'pending'::public.book_status
)
with check (
  uploader_id = (select auth.uid())
  and status = 'pending'::public.book_status
  and reviewed_by is null
  and reviewed_at is null
  and rejection_reason is null
  and allow_download = false
  and allow_translation = false
  and split_part(pdf_path, '/', 1) = (select auth.uid())::text
  and (
    cover_path is null
    or split_part(cover_path, '/', 1) = (select auth.uid())::text
  )
);

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'books_pdf_path_matches_uploader'
      and conrelid = 'public.books'::regclass
  ) then
    alter table public.books
      add constraint books_pdf_path_matches_uploader
      check (
        uploader_id is not null
        and split_part(pdf_path, '/', 1) = uploader_id::text
      );
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'books_cover_path_matches_uploader'
      and conrelid = 'public.books'::regclass
  ) then
    alter table public.books
      add constraint books_cover_path_matches_uploader
      check (
        cover_path is null
        or (
          uploader_id is not null
          and split_part(cover_path, '/', 1) = uploader_id::text
        )
      );
  end if;
end
$$;
