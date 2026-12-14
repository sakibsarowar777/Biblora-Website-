# Biblora

One World. Endless Books.

A free multilingual book library. This release loads categories and only approved books from Supabase, provides English/Bangla UI selection, reader sign-in/sign-up, and Supabase SSR session refresh on Next.js 16.

The database includes profiles, books, categories, bookmarks, reading progress, downloads, book reports and rights claims with RLS enabled. PDF reader, upload workflow, admin dashboard, legal pages, PWA manifest and native mobile apps are future milestones.

If email confirmation is enabled, add `https://biblora.vercel.app/auth/callback` to Supabase Authentication > URL Configuration > Redirect URLs and set the Site URL to `https://biblora.vercel.app`.

Never expose a Supabase service-role key in browser code. Publish only public-domain, correctly licensed Creative Commons, or explicitly authorized works.
