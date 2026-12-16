# Book Upload and Admin Dashboard QA Checklist

Repository: https://github.com/sakibsarowar777/Biblora-Website-
Production site: https://biblora.vercel.app

## Preconditions

- Create and verify the owner account through /login.
- Follow docs/ADMIN-BOOTSTRAP.md to promote only that owner account to admin.
- Create a separate contributor account. Do not use the Admin account to test normal contributor permissions.
- Prepare a small PDF and cover image that you own or are clearly licensed to share. Do not use a copyrighted commercial book as a test fixture.
- Sign in as the contributor before opening /submit.

## Contributor submission

- Submit a valid PDF with title, language, rights category and a rights declaration.
- For public-domain, Creative Commons and authorized works, provide the exact evidence URL and confirm the licence/permission covers the intended use.
- Optionally attach a PNG, JPG or WebP cover.
- Confirm the page count and uploaded file size displayed in Supabase Storage match the selected PDF.
- Confirm the submission appears in My submissions with pending status.
- Try a non-PDF file, a password-protected PDF, an unreadable PDF, a file larger than 50 MB, an unsupported image and a cover over 5 MB. Each should be rejected before database insertion.
- Confirm an interrupted or failed submission does not leave its uploaded files behind where cleanup succeeds.

## Privacy and access boundaries

While the book is pending:
- The contributor can see their own submission.
- The Admin can see the queue and create a short-lived PDF/cover preview.
- A different ordinary account cannot view the pending PDF or cover.
- The public catalogue, book details page and public cover API do not expose the pending book.
- Direct download must not be enabled.

## Admin moderation

- Sign in as Admin and open /admin.
- Confirm the pending submission appears, the contributor display name is shown, and PDF preview works.
- Open the rights evidence in a new tab and review the declaration.
- Check the PDF content, page count, file size, title, author, language, category and rights type.
- Save a metadata correction and verify it appears on the book details page after approval.
- Reject a submission with a clear 10–1,000 character reason. Confirm the contributor sees the rejection status and reason.
- Approve a rights-cleared test submission. Confirm it moves to Published and appears in the public catalogue.
- Confirm its cover can be served publicly only after approval and that its PDF remains in the private bucket.
- With direct download disabled, GET /api/books/<book-id>/pdf?download=1 must return 403. After enabling the direct download link for the approved book, that URL should return an attachment.
- Confirm the regular reader still opens the approved PDF; the direct-download switch is not DRM.
- Remove a published test book and confirm it disappears from the public catalogue while the PDF is retained in private storage.
- Confirm a non-admin account cannot open /admin or perform moderation updates through Supabase.

## Current automated checks

- Next.js production build and TypeScript validation run in GitHub Actions.
- The existing 21 PDF Studio regression groups remain part of the same CI workflow.
- The Book Upload/Admin workflow has not yet had a real-user end-to-end run because the live Supabase project had zero Auth users and zero book rows at the time this batch was implemented.

## Operational limits

- PDF upload: 50 MB max.
- Cover upload: 5 MB max; PNG/JPG/WebP only.
- Admin review queue: latest 500 rows; this should be paginated before the catalogue grows beyond that range.
- Cover and PDF Storage buckets are private. Only approved covers are served through the book-cover API route; approved PDFs are read through the private PDF route and policies.
- Rejected submissions remain private. A contributor needing to replace the PDF should submit a corrected new version; Admin can correct metadata or return a rejected record to pending review.
