# Biblora

**One World. Endless Books.**

Biblora is a free multilingual book library. This repository contains the Next.js application, Supabase integration, reader routes, and an initial PDF text-translation workflow.

## Current capabilities

- Country-aware language suggestion using Vercel's `x-vercel-ip-country` request header, with browser-language fallback and a manual language selector.
- Interface translations for English, Bengali, Hindi, Urdu, Arabic, Spanish, French, Portuguese, German, Russian, Chinese, Japanese, Korean, Indonesian, Turkish, Swahili, Vietnamese, Thai, Malay, and Persian.
- Approved-book catalogue backed by Supabase.
- Private PDF streaming for approved books.
- Per-page PDF text extraction using Mozilla PDF.js and on-demand machine translation through Google Cloud Translation Basic.
- Private per-user translation cache keyed by book file checksum, target language, and account. Cross-user translation sharing is disabled until translations can be quality-reviewed.
- Rights-aware translation gate: public-domain books can be translated; original works can be translated by their uploader; other titles require an explicit administrator/rights-holder `allow_translation` approval.
- Daily translation quota of 10 newly translated pages per authenticated account.

## Environment

Set these values in Vercel Project Settings → Environment Variables:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
GOOGLE_TRANSLATE_API_KEY=
```

`GOOGLE_TRANSLATE_API_KEY` is server-only. Do not rename it with a `NEXT_PUBLIC_` prefix, do not commit a real key, and restrict the Google API key to the Cloud Translation API. Google Cloud billing may apply; do not enable it until the project owner has reviewed the provider's pricing and limits.

## PDF translation notes

- The first implementation translates one PDF page per request to keep processing bounded.
- The PDF must contain selectable text. Image-only/scanned pages return `OCR_REQUIRED`; an OCR provider and a safe PDF rasterization pipeline still need to be configured.
- Translation output is machine-generated and may contain errors. It must not be treated as a certified translation, especially for medical, legal, financial, or safety-critical text.
- PDF layout recreation, tables, diagrams, complex equations, and embedded text in images are not yet preserved in a new translated PDF. The reader currently shows original PDF and translated text side by side.
- Translations are only enabled for public-domain books, an uploader's own original work, or books explicitly approved for derivative translation.

## Database migrations

The Supabase project requires the migrations:
- `biblora_pdf_translation_engine`
- `allow_independent_translation_builds`
- `translation_daily_cost_guard`
- `harden_translation_cache_ownership`

The schema adds `books.allow_translation`, `book_translations`, `book_translation_pages`, RLS policies, and the per-user daily quota function.

## Local development

1. Copy `.env.example` to `.env.local`.
2. Fill in the Supabase public URL and publishable key.
3. Add a Google Cloud Translation Basic API key to `GOOGLE_TRANSLATE_API_KEY` only after reviewing billing and API restrictions.
4. Run `npm install`.
5. Run `npm run dev` and open `http://localhost:3000`.

## Rights and publishing

Only publish public-domain works, Creative Commons works whose exact licence permits the intended use, original works, or works covered by documented authorization. An `authorized` status alone does not imply permission to create derivative translations; use `books.allow_translation` only after the rights holder or an administrator has verified that permission.

Never expose Supabase service-role keys, Google translation keys, or other server credentials to the browser.
