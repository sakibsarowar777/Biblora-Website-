# Biblora implementation status and delivery order

Last audited: 2026-12-15
Repository: https://github.com/sakibsarowar777/Biblora-Website-

This is a code audit, not a claim that every feature has been tested in a browser or on a device.

## Existing implementation found

- Next.js 16 / React 19 web application.
- Country header + browser language suggestion and manual UI-language provider; language inventory and translation target list are in `lib/i18n/languages.ts`.
- Home catalogue reads approved books/categories from Supabase; it has server-side title/author search, category/language filters, newest/oldest/title sorting, 24-item pagination, and a recoverable load-error state. Each book card now links to a separate metadata page and directly to the reader (not yet build-tested).
- `/books/[bookId]` shows approved-book description, author, publisher, language, country, category, page count, file size, ISBN, rights category/declaration, and translation permission.
- Private PDF endpoint streams an approved book from the private `book-files` bucket.
- Reader route calls a server translation endpoint page by page. It now also loads and saves per-user bookmarks and reading progress using the existing `bookmarks` and `reading_progress` tables; saved page navigation is restored and the PDF frame is directed to the selected page. This reader update still needs browser/device testing.
- Translation API enforces sign-in, approved-book visibility, rights eligibility, 50 MB PDF size limit, a daily new-page quota RPC, and per-user translation page cache.
- PDF Studio currently selects a local PDF and previews/downloads the original. Translation settings are UI only; engine is not connected. Other Studio tools are explicitly marked in development.
- Offline Vault stores user-selected PDFs encrypted in browser IndexedDB using Web Crypto AES-GCM.
- PWA manifest and service worker exist. Current service worker caches the shell and same-origin static assets; API routes are excluded.
- Separate FastAPI + llama.cpp translation-engine source and Docker Compose are present. Model files download on the engine host at first start; they are not in the website bundle or Git repository.
- Android on-device inference source is a proof of concept only; no native Android project or APK/AAB exists.

## Important gaps / risks identified

1. The repository has no checked-in Supabase migrations/schema/policy files in its current tree. The live Supabase project must be inspected before safely changing database behavior.
2. The website translation API depends on `BIBLORA_TRANSLATION_URL` and `BIBLORA_ENGINE_API_KEY`; no working production connection has been verified in this audit.
3. The translation engine has not been started or health-checked on a real host. Docker/Compose syntax, model download, inference, and projector compatibility remain unverified.
4. The scanned-page path and PDF output reconstruction are not yet proven end-to-end. Current API returns translated page text, not a faithfully rebuilt translated PDF.
5. PDF Studio tool cards are mostly placeholders and must not be represented as working operations.
6. The service worker's offline behavior is limited to the app shell/static assets; it does not provide an offline copy of the entire catalogue or PDFs.
7. The 2B Android model is not suitable as a universal 4 GB RAM baseline. The 4 GB path needs lightweight local tools and a separately validated compact model or explicit-consent remote translation.
8. A Vercel production deployment could not be resolved as linked to this GitHub repository in the latest deployment lookup. Deployment linkage and production URL must be reconciled before release.

## Work completed during implementation passes

- Created GitHub tracking issue #1 for the full delivery roadmap.
- Added server-side catalogue search, language filtering, sorting, pagination and a recoverable load-error state to the homepage. This code has been committed but still requires a clean build and live Supabase verification.
- Added reader bookmark toggle and authenticated reading-progress restore/autosave using existing RLS-protected tables. The reader description is now displayed when present, and the PDF frame follows the reader page controls. No database schema or RLS policy was changed.
- Hardened bookmark/progress save error handling and added responsive reader progress styling.
- Added `/books/[bookId]` as an approved-only book details page and linked it from catalogue cards. It uses the current live database fields and does not expose private storage paths.
- Verified the live Supabase project is healthy and inspected the actual `books`, `bookmarks`, and `reading_progress` columns and RLS policies. The `books` table currently has zero rows, so book-level interaction testing remains blocked until an approved test book is present.
- Build verification remains outstanding: this repository has no checked-in CI workflow or package lockfile, no workflow runs/status checks were reported for the new commit, and this environment could not clone the repository to run `npm run build`.

## Delivery sequence

1. Foundation audit, environment/security verification, and repeatable build checks.
2. Finish the library catalogue: search, filters, sorting, pagination, robust states and book detail metadata.
3. Finish account features and the reader: bookmarks, progress, navigation, search and accessibility.
4. Finish PDF Studio operations in small testable groups.
5. Connect and validate the translation engine; implement safe per-page translation jobs and user-visible progress.
6. Implement scanned-page OCR and explain/restrict layout reconstruction.
7. Build rights/admin upload and approval workflows.
8. Finish PWA install/offline behavior.
9. Build a separate native Android app and test the 4 GB/6 GB+ tiers on real devices.
10. Run release QA and deploy only after checks pass.

## Completion rule

A feature is complete only when its real behavior exists, error/loading states are handled, security and rights checks are in place, automated or documented manual tests pass, and the deployed version is verified. A UI card, interface control, or README claim alone is not completion.
