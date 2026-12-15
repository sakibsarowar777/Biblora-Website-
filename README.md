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

## Browser-local PDF Studio

The web PDF Studio uses the pinned `pdf-lib` 1.17.1 package to process selected files in the browser. The current local operations are:

- Merge up to 20 PDF files into one document.
- Extract a selected page range, delete selected pages, or reorder every page.
- Rotate selected pages by 90°, 180°, or 270°.
- Add a text note or watermark overlay to selected pages.
- Create a PDF from JPG/PNG images or from Latin/Western text.
- Re-save a PDF using object streams for structural optimization.

Current local-processing limits: 50 MB per PDF, 100 MB combined inputs, and 500 pages in the output. Files are not uploaded by these local operations.

**Important limitations:** object-stream optimization does not recompress embedded images or scanned pages, and may not reduce file size. Built-in text fonts are limited to Western/Latin characters. OCR, PDF-to-image/text export, password-protected PDF processing, password protection, true image recompression, precise editing/cropping, signatures, Unicode font embedding, and AI PDF translation are not complete in this release. The translation engine must be separately deployed and connected before translation can be enabled.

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
