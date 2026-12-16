# Biblora Admin Account Bootstrap

The live project has no Auth users at the time this workflow was implemented. No account has been silently granted administrator privileges.

## First administrator setup

1. Open the Biblora website and create the owner account at /login.
2. Verify the email address using the Supabase Auth email.
3. Open the Supabase SQL Editor for project nejjnvvsawpgflekgoqg.
4. Replace the placeholder below with the exact email used for the owner account, then run the statement as the project owner:

\`\`\`sql
update public.profiles as p
set role = 'admin'::public.app_role,
    updated_at = now()
from auth.users as u
where u.id = p.id
  and lower(u.email) = lower('OWNER_EMAIL_GOES_HERE');
\`\`\`

5. Sign out and sign back in so the account refreshes its session, then open /admin.

This is a one-time owner-controlled bootstrap. Do not expose a service-role key in the browser, do not add an unauthenticated admin endpoint, and do not make the first public signup an administrator.

## Security model

- Users can upload only into their own UUID folder in the private book-files bucket.
- New book rows must be pending; uploaders cannot set review fields, publish, enable downloads, or enable translations.
- Only the database's existing private.is_admin() policy grants moderation access.
- Both cover and PDF Storage buckets are private. Only approved cover images are served through a status-checked public route; the Admin uses short-lived signed preview URLs.
- Only approve a submission after checking its rights evidence and confirming that the uploaded content may lawfully be shared.
