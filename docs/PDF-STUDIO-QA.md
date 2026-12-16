# PDF Studio QA record

Last verified on 2026-12-17  
Repository: https://github.com/sakibsarowar777/Biblora-Website-

## Automated results

- GitHub Actions production build: passed.
- TypeScript validation in `next build`: passed.
- `npm run test:pdf-studio`: 21 regression test groups passed.
- Verified code commit: `e4635b710150ce6b78cdb0ba27a4c35c4ee631c9`.

The smoke suite creates its own PDF, image and AcroForm fixtures. It does not upload files and does not require a live Supabase book.

## Covered behavior

1. Page counting, page-range syntax, invalid/blank/duplicate/out-of-range selection.
2. PDF queue: invalid-type filtering, empty and oversized files, duplicate detection, 20-file cap, 100 MB combined cap.
3. Image queue: JPG/PNG filtering, empty-file rejection, duplicate handling, 100-image cap.
4. Merge, extract, delete, reorder, duplicate, rotate, crop visible Crop Box, reverse.
5. Watermark, text note, positioned text box, rectangle, ellipse, line, underline and strike-through.
6. PNG image stamp, page numbering, highlight band, metadata update.
7. Structure optimization.
8. JPG/PNG-to-PDF and multi-page text-to-PDF, including long unbroken text.
9. Interactive form inspect, fill and flatten (text, checkbox, dropdown).
10. Malformed input/output and the 500-page ceiling.
11. Reopening every generated output and comparing the actual PDF page count with the processing result.

## Implemented input and output safety

- PDF chooser and desktop drop zone use the same queue-validation helper.
- Up to 20 PDFs, 50 MB per PDF and 100 MB combined.
- Up to 100 JPG/PNG images and 100 MB combined.
- Stamp image size capped at 15 MB.
- Blank page selections are rejected; select `all` explicitly to operate on all pages.
- Form input containing unknown/unsupported fields is rejected instead of silently applying only part of a request.
- A generated file is not placed in the workspace until it reopens as a valid PDF and its page count matches the result.

## Manual checks still required

These were not run by the automated PDF fixture suite and should not be described as device-certified:

- Desktop: drag files into the dropzone in current Chrome, Edge, Firefox and Safari; confirm visual active state, queue order, removal, clear, and mixed-file rejection.
- Mobile: tap the file picker on Android Chrome and iOS Safari; add multiple PDFs where the browser supports it; verify touch targets, queue scrolling, preview scrolling and download/open behavior.
- Real-world PDF samples: office-exported PDFs, scanned PDFs, rotated/cropped pages, unusual fonts, existing AcroForms, very large files, password-protected files, malformed files and files near the page/size limits.
- Memory behavior on low-RAM phones and large documents.
- Accessibility: keyboard focus, screen-reader labels, reduced-motion preference and zoom/reflow.

## Known product limitations

- Crop changes only the visible Crop Box; underlying page content is not erased.
- Highlight is a horizontal page-wide band, not text selection.
- Text overlay and text-to-PDF use built-in Western/Latin fonts; Bengali, Arabic and other complex-script embedding is not implemented.
- Signature stamp is image placement, not a certificate-backed digital signature.
- Optimize rewrites PDF object streams but does not recompress embedded images/scans.
- Original PDF text editing, OCR, secure redaction, password protection, PDF-to-Word/Excel and PDF-to-image/text export are not included.

## Release gate

Do not claim universal PDF compatibility until manual desktop/mobile checks and a representative corpus of customer-owned PDFs have been tested. Keep the automated 21-group regression suite in CI for every future Studio code change.


## PDF compatibility and open-file checks

- Confirm the PDF.js worker, CMaps, standard fonts, and image-decoder WASM assets are copied into `public/` by the install hook and served with HTTP 200.
- Test ordinary text PDFs, scanned/image-only PDFs, PDFs with embedded and non-Latin fonts (Bangla, Arabic, Chinese, Japanese), object streams, xref streams, rotated pages, and mixed page sizes.
- Test a password-protected PDF: preview must request the current password; a correct password opens it, a wrong password is rejected, and the authorized Unlock tool creates a readable decrypted copy.
- Test a PDF whose `%PDF-` header occurs after a short leading byte sequence within the first 1024 bytes.
- Test a large-format/scanned page on a mobile viewport; rendering must cap canvas memory rather than attempting an unbounded high-DPI canvas.
- Test XFA/interactive forms separately; browser rendering and PDF editing libraries do not guarantee support for every proprietary form or DRM scheme.
- If the preview works but an editing tool fails, first use PDF Security → Unlock with the current authorized password or Repair / normalize, then retry the editing operation.



## Advanced reader workspace QA

- Open a regular PDF and verify page jump, previous/next, fit-width, fit-page, actual-size, zoom, rotate, fullscreen, thumbnail selection, download and bookmark controls.
- Confirm nearby thumbnails load lazily and selecting a thumbnail updates the active page.
- Switch to continuous mode; scroll through several pages and confirm pages render near the viewport, the active page indicator follows the visible page, and zoom/rotation rerender the pages.
- Use text search on a text-based PDF; verify a matching page is opened. Search in a scanned image-only PDF should report that OCR is needed rather than claiming a text match exists.
- Test password-protected PDFs: password prompt appears, incorrect password is rejected, correct password opens; native viewer fallback must never be offered as a password bypass.
- Test a PDF that PDF.js cannot render; confirm the device/browser-native viewer fallback and original-file open link appear.
- Check a 300+ page file in continuous mode on a mobile device. Continuous mode is capped at 400 pages; page-by-page mode remains available for larger PDFs.
- Verify reduced-motion preference disables nonessential motion and all toolbar controls remain keyboard-focusable.
