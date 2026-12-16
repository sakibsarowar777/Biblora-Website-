# Biblora implementation status and delivery order

Last audited: 2026-12-17
Repository: https://github.com/sakibsarowar777/Biblora-Website-

This is a code audit, not a claim that every feature has been tested in a browser or on a device.

## Existing implementation found

- Next.js 16 / React 19 web application.
- Country header + browser language suggestion and manual UI-language provider; language inventory and translation target list are in `lib/i18n/languages.ts`.
- Home catalogue reads approved books/categories from Supabase; it has server-side title/author search, category/language filters, newest/oldest/title sorting, 24-item pagination, and a recoverable load-error state. Each book card links to a separate metadata page and directly to the reader; the current Next.js production build verifies these routes compile, but a real published-book interaction test is blocked while the live books table is empty.
- `/books/[bookId]` shows approved-book description, author, publisher, language, country, category, page count, file size, ISBN, rights category/declaration, and translation permission.
- Private PDF endpoint streams an approved book from the private `book-files` bucket.
- Reader route calls a server translation endpoint page by page. It loads and saves per-user bookmarks and reading progress using the existing `bookmarks` and `reading_progress` tables, restores the saved page, supports previous/next/direct page-number navigation, and directs the PDF frame to the selected page. Browser/device and real-user testing are still outstanding.
- Translation API enforces sign-in, approved-book visibility, rights eligibility, 50 MB PDF size limit, a daily new-page quota RPC, and per-user translation page cache.
- PDF Studio now processes files in the browser using `pdf-lib` 1.17.1. Available local operations: merge up to 20 PDFs; extract page ranges; delete selected pages; reorder every page; rotate selected pages; add text and watermark overlays; create PDFs from JPG/PNG images or Latin/Western text; and re-save PDFs using object streams. Per-file processing is limited to 50 MB, combined input to 100 MB, and output to 500 pages. The files are not uploaded by these operations.
- PDF Studio limitations: Crop changes only the visible Crop Box and does not erase hidden content; highlight is page-wide, not text-selection based; text overlays use built-in Western/Latin fonts; signature stamp is an image, not a certificate-backed signature; structural optimization does not recompress scans/photos. Original-text editing, standalone OCR, PDF-to-Word/Excel, PDF-to-image/text export, password protection, secure redaction, Unicode font embedding and AI translation remain unavailable. The translation engine is not connected.
- Offline Vault stores user-selected PDFs encrypted in browser IndexedDB using Web Crypto AES-GCM.
- PWA manifest and service worker exist. Current service worker caches the shell and same-origin static assets; API routes are excluded.
- Separate FastAPI + llama.cpp translation-engine source and Docker Compose are present. Model files download on the engine host at first start; they are not in the website bundle or Git repository.
- Android on-device inference source is a proof of concept only; no native Android project or APK/AAB exists.
- `/library` is an authenticated personal library with saved books, continue-reading cards, search, bookmark removal and sign-out.
- `/account` allows an authenticated user to update their own display name and preferred interface language through the existing profile row and RLS policy. `/account/password` accepts a new password after the recovery email flow.
- Login/signup supports a safe same-origin return path and password-recovery email. The auth callback validates redirect origins before redirecting.
- The homepage account link switches between Sign in and My library based on the active session.

## Important gaps / risks identified

1. The repository has no checked-in Supabase migrations/schema/policy files in its current tree. The live Supabase project must be inspected before safely changing database behavior.
2. The website translation API depends on `BIBLORA_TRANSLATION_URL` and `BIBLORA_ENGINE_API_KEY`; no working production connection has been verified in this audit.
3. The translation engine has not been started or health-checked on a real host. Docker/Compose syntax, model download, inference, and projector compatibility remain unverified.
4. The scanned-page path and PDF output reconstruction are not yet proven end-to-end. Current API returns translated page text, not a faithfully rebuilt translated PDF.
5. PDF Studio has working browser-local operations for merge, extract/delete/reorder/rotate pages, text/watermark overlays, image/text-to-PDF creation and structural optimization. True scan/image compression, OCR, PDF-to-image/text export, password protection, precise editing and AI translation are still pending.
6. The service worker's offline behavior is limited to the app shell/static assets; it does not provide an offline copy of the entire catalogue or PDFs.
7. The 2B Android model is not suitable as a universal 4 GB RAM baseline. The 4 GB path needs lightweight local tools and a separately validated compact model or explicit-consent remote translation.
8. Browser-level drag-and-drop and mobile file-picker interactions still need manual checks on real desktop and Android/iOS devices; static route responses and CI cannot prove touch/browser download behavior.

## Work completed during implementation passes

- Created GitHub tracking issue #1 for the full delivery roadmap.
- Centralized PDF and image queue validation so desktop drop and file-picker input share the same limits, duplicate handling, and error messages. The PDF queue enforces the 20-file, 50 MB/file and 100 MB combined limits; image queue enforces 100 files and 100 MB combined.
- Added PDF output verification: each Studio operation reopens its generated PDF, checks its PDF header/catalog and page count, and only then exposes it as the downloadable current file.
- Hardened PDF form filling to reject unknown/unsupported fields as one failed operation instead of silently returning a partially filled result. Blank page selections now fail rather than implicitly applying to every page.
- Hardened text wrapping for long unbroken words, prevented silent text-note truncation, added note fit checks, and scaled/rejected watermark text that cannot fit safely.
- Added \`npm run test:pdf-studio\` and GitHub Actions coverage. On commit \`e4635b710150ce6b78cdb0ba27a4c35c4ee631c9\`, production build/TypeScript and all 21 PDF Studio regression test groups passed on Node.js 22.
- Added README and \`docs/PDF-STUDIO-QA.md\` documentation for Studio capabilities, constraints, test coverage, and remaining manual device verification.
- Added server-side catalogue search, language filtering, sorting, pagination and a recoverable load-error state to the homepage. This code has been committed but still requires a clean build and live Supabase verification.
- Added reader bookmark toggle and authenticated reading-progress restore/autosave using existing RLS-protected tables. The reader description is displayed when present, the PDF frame follows reader page controls, and direct page-number navigation is available. No database schema or RLS policy was changed.
- Hardened bookmark/progress save error handling and added responsive reader progress styling.
- Added `/books/[bookId]` as an approved-only book details page and linked it from catalogue cards. It uses the current live database fields and does not expose private storage paths.
- Added authenticated `/library` with saved and recently read books, search, bookmark removal and sign-out.
- Added `/account` for display name/preferred-language updates and `/account/password` for password recovery completion. Added a password-reset request flow on `/login` and same-origin auth callback redirect validation.
- Added a session-aware My Library link to the homepage and direct page-number jump in the reader.
- Added a GitHub Actions production build workflow. The build on commit `3937886ea27e43a3f44738bbf5735ee00804ea10` completed successfully, including TypeScript validation.
- Implemented a local PDF Studio processing engine and UI. GitHub Actions production build passed on commit `1676c3355524f5b20bd194aa52ec0f54460b8600` with Node.js 22.
- Verified the live Supabase project is healthy and inspected the actual `books`, `bookmarks`, and `reading_progress` columns and RLS policies. The `books` table currently has zero rows, so book-level interaction testing remains blocked until an approved test book is present.
- Added `.github/workflows/build.yml`. The production build and TypeScript check passed in GitHub Actions on commit `3937886ea27e43a3f44738bbf5735ee00804ea10` (Node.js 22, CI placeholder Supabase URL/key). This verifies the web build only; it does not verify live Supabase auth, email delivery, PDF access, translation inference, or device behavior. The repository still has no committed package lockfile, so transitive dependency resolution is not fully locked.

## PDF Studio verification and remaining work

- The current PDF Studio production build and TypeScript check pass in GitHub Actions.
- \`npm run test:pdf-studio\` has 21 passing regression test groups using generated PDF/image/form fixtures. It verifies page counts and reopens every generated result before comparing expected page count and selected document properties.
- Automated coverage includes queue filtering/limits/deduplication, image queue limits, merge, extract, delete, reorder, duplicate, rotate, Crop Box, reverse, watermark, text note, text box, all vector shapes, image stamp, page numbers, highlight band, metadata, structural optimization, images-to-PDF, multi-page text-to-PDF, form inspect/fill/flatten, malformed input/output and page limits.
- Desktop drag-and-drop and mobile file-picker behavior are implemented in the UI, but event-level interaction and visual layout checks on actual browsers/devices remain manual release checks.
- Generated-fixture tests do not guarantee compatibility with every customer PDF, unusual PDF producer, scanned image, font encoding, protected document, or damaged file.
- OCR, scan/image recompression, PDF-to-image/text export, password protection/unlock, Unicode font embedding, original-text editing, secure redaction, and AI translation are not delivered in this batch.
- Crop modifies the visible Crop Box; it is not secure redaction and does not delete the underlying content. The signature stamp is an image placement, not a cryptographic digital signature.
- The “Optimize” operation rewrites the PDF using object streams only. It does not re-encode embedded images and reports the output size so users can compare.

## Remaining verification for account and reader

- Use a real test account to verify profile updates, saved-book listing/removal, reading-progress restore, password-reset email delivery, and cross-device preferred-language behavior.
- Add an approved test PDF/book to exercise catalogue, details, reader navigation and progress end-to-end. The live `books` table currently contains zero rows.
- Add and commit a package lockfile so CI dependency installation is fully reproducible.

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
