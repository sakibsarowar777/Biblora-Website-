# Biblora

**One World. Endless Books.**

Biblora is a free multilingual book library. This repository contains the Next.js web application, Supabase integration, PDF reader, and the integration point for Biblora's self-hosted translation engine.

## Current web application

- Country-aware interface language suggestion using Vercel's `x-vercel-ip-country` header, browser-language fallback, and a manual interface-language selector.
- Interface translations for 20 languages.
- Translation target selector for the multilingual model language inventory (150 model-supported language entries; regional/script variants may be represented separately).
- Approved-book catalogue backed by Supabase.
- Private PDF streaming for approved books.
- Per-page PDF text extraction using Mozilla PDF.js.
- Translation requests go only to the separately hosted Biblora Translation Engine. There is no Google Cloud Translation, Azure Translator, or third-party translation API fallback.
- Rights-aware translation gate: public-domain books can be translated; original works can be translated by their uploader; other titles require explicit administrator/rights-holder approval.
- Private per-user translation cache keyed by book checksum and target language.
- Daily limit of 10 newly translated pages per authenticated account to protect the self-hosted machine from overload.

## Book publishing and moderation

- Contributors sign in and submit a book at `/submit`.
- The submission form collects bibliographic metadata, language, country, category, optional cover art, rights category, rights evidence, and a rights declaration.
- PDFs are validated in the browser (PDF header, parseability, page count and 50 MB size limit) and uploaded directly to the private `book-files` bucket. They are not sent through a Vercel request body.
- Optional covers are validated as PNG/JPG/WebP and uploaded to the private `book-covers` bucket (5 MB limit). Both covers and PDFs stay private until approval; only approved covers are served through the status-checked public cover route.
- Every new book is inserted as `pending`, with downloads and translations disabled. RLS requires the contributor's own UUID in the row and file path and prevents contributors from setting review fields or publishing.
- Contributors can see their own submission statuses and rejection notes on the submission page.
- Administrators use `/admin` to review the queue, open a short-lived signed PDF preview, verify rights evidence, edit metadata, approve/publish, reject with a reason, remove a published book, or return a rejected submission to pending review.
- The admin route checks the signed-in user's `profiles.role` on the server; database moderation permissions are enforced again by the existing `private.is_admin()` RLS helper.
- The admin may enable a direct download link or community translation only after checking the rights and licence terms. The download toggle controls Biblora's direct download link; it is not DRM or copy protection for a PDF that can be viewed in a browser.

**First administrator:** the live project initially had no Auth users, so no account was silently made an admin. Create and verify the owner account, then follow [docs/ADMIN-BOOTSTRAP.md](docs/ADMIN-BOOTSTRAP.md) to grant that specific account the admin role once in the Supabase SQL Editor.

**Release caveat:** no real user account or customer PDF existed during implementation. CI verifies compilation and the existing PDF Studio regression suite, but the complete upload → review → publish workflow still needs one real owner account, one test contributor account, and a rights-cleared test PDF to be exercised end-to-end before declaring it fully user-verified.

Use [docs/BOOK-PUBLISHING-QA.md](docs/BOOK-PUBLISHING-QA.md) for the manual upload, privacy, approval, rejection and removal checklist.

## Browser-local PDF Studio

The web PDF Studio uses the pinned `pdf-lib` 1.17.1 package to process selected files in the browser. PDF and image inputs for these tools stay in the current browser; they are not uploaded to Biblora.

Current local operations:

- **Pages & files:** merge, extract, delete, reorder, duplicate, crop the visible page box, rotate, and reverse pages.
- **Annotate & mark:** add text notes, watermarks, positioned text boxes, vector rectangles/ellipses/lines/underlines/strike-throughs, page-wide highlight bands, and JPG/PNG image or signature stamps.
- **Forms:** inspect supported interactive fields, fill text/checkbox/dropdown/radio fields where the source form exposes them, and flatten fields.
- **Document settings:** add page numbers, update title/author/subject/keywords metadata, and re-save with PDF object streams.
- **Create PDF:** convert JPG/PNG images or Latin/Western text into PDF.

The upload zone accepts drag-and-drop on desktop and the file picker on mobile. The PDF queue allows up to 20 files, 50 MB per PDF and 100 MB combined. Image-to-PDF accepts up to 100 JPG/PNG files and 100 MB combined. Stamp images are limited to 15 MB. Generated outputs are reopened and checked for a valid PDF structure and matching page count before they are exposed as the result.

- **Reliable local PDF opening:** the Studio preview uses PDF.js canvas rendering rather than relying on the device's built-in PDF iframe viewer. It includes page navigation, zoom and a password prompt for password-protected PDFs.
- **PDF security tools:** use the current password you already know to decrypt a PDF into a separate local copy; protect a PDF with AES-256 using different reader and owner passwords; configure printing, copying and modification permissions; or ask QPDF to normalize/recover certain damaged PDF structures.
- QPDF security and repair operations run in a separate browser worker and are capped at 20 MB per file to reduce memory pressure on phones. The other Studio operations retain their existing 50 MB per-file limit.
- PDF passwords and document bytes are processed in the browser and are not sent to Biblora servers. Unlock does not guess passwords, crack encryption or bypass DRM/certificate protections.
- PDF permission flags depend on the reader application and are not DRM or a guarantee against copying. Rewriting a digitally signed PDF can invalidate its signature. Repair cannot recreate missing page data or guarantee every damaged or unusual PDF can be opened.
- At installation, the project copies the matching PDF.js worker and QPDF WebAssembly runtime from the pinned package versions into public/ so they can load in the browser.

Run the regression suite with:

```sh
npm run test:pdf-studio
```

The suite creates synthetic PDFs and image fixtures and currently checks 21 operation groups, including page handling, overlays, forms, image/text conversion, queue validation, corrupt input/output handling, and page limits. GitHub Actions runs it after the production build.

**Important limitations:** cropping changes the visible Crop Box and does not securely erase hidden page content. Highlighting adds a page-wide band rather than selecting exact text. Text overlays use built-in Western/Latin fonts; Bengali, Arabic and other complex-script font embedding is not included. The signature tool places an image, not a certificate-backed digital signature. Structural optimization does not recompress scanned pages or photographs and may not reduce file size. Direct editing of original text objects, OCR as a standalone Studio tool, PDF-to-Word/Excel, PDF-to-image/text export, PDF password protection, secure redaction, true image recompression, and AI PDF translation are not complete.

Automated regression tests and a production build pass, but a real-device browser pass (desktop drag-and-drop, mobile file picker, low-memory phones, and a range of customer PDFs) still needs manual verification before claiming universal compatibility.

## Self-hosted translation engine

The `translation-engine/` folder contains a separate FastAPI service and Docker Compose deployment.

- Model: Index-Translate-2B, an open-weight multilingual model supporting 150 languages.
- Runtime: llama.cpp with the official Q4_K_M GGUF quantization.
- Scanned PDFs: the model's native vision projector reads a rendered PDF page and returns extracted source text plus the translation. No hosted OCR or translation API is called.
- Text pages: PDF.js extracts selectable text in the Next.js app; the local model translates it.
- The model server is private to the Docker network. The API service uses a shared bearer secret and is bound to localhost by default.

Read `translation-engine/README.md` before running the model server. The first start downloads approximately 1.7 GB of model and vision files. After model files are present, inference is local; no translation content is sent to Google or Bilibili.

### Connect Vercel to your own engine

Set these **server-only** environment variables in Vercel:

```dotenv
BIBLORA_TRANSLATION_URL=https://your-own-translation-host.example
BIBLORA_ENGINE_API_KEY=the-same-long-random-secret-used-by-the-engine
```

Do not prefix the secret with `NEXT_PUBLIC_` and never commit the real secret. Vercel hosts the website only; it does not run the large translation model.

## Environment

```dotenv
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
BIBLORA_TRANSLATION_URL=
BIBLORA_ENGINE_API_KEY=
```

## Translation limitations and quality

- The published model inventory covers 150 languages. The availability and quality of each language pair are not equal; low-resource pairs need separate human-reviewed tests.
- Machine translation is not guaranteed to be error-free or certified. Medical, legal, financial, safety-critical, and academic material should be checked against the source.
- Scanned-page reconstruction currently returns extracted and translated text for the reader. Exact re-creation of a print-ready PDF with every original font, image, table, equation, and page layout is a separate development task.
- The first engine deployment uses the 2B Q4 model to fit modest self-hosted hardware. A larger 9B model can be adopted later when suitable GPU memory is available.
- Local inference removes per-character API charges, but the computer/server still needs electricity, storage, memory, and network access for the website to reach it. A public 24/7 service needs an always-on host.

## Rights and publishing

Only publish public-domain works, Creative Commons works whose exact licence permits the intended use, original works, or works covered by documented authorization. An `authorized` status alone does not imply permission to create derivative translations; use `books.allow_translation` only after the rights holder or an administrator has verified that permission.

Never expose Supabase service-role keys or the Biblora engine secret to the browser.
