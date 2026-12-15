# Biblora Android: 4 GB RAM compatibility plan

## Product target

Minimum supported device target: Android 10+ (subject to final device testing), 64-bit ARM (arm64-v8a), 4 GB physical RAM, and adequate free storage. This is a design target, not a compatibility claim until APK builds and a device matrix passes.

The existing Next.js website/PWA is not a native Android APK. A production Android app requires a React Native New Architecture project (or another native Android shell) and a signed APK/AAB build.

## Memory policy

Do not load the 2B Index-Translate model plus its 362 MB vision projector by default on a 4 GB phone. The 1.31 GB Q4_K_M weights are only the disk size; inference also needs runtime memory, context/KV cache, temporary buffers, PDF rendering memory, Android OS and other apps. Loading may cause slowdowns or Android low-memory termination.

Use a tiered engine:

- **4 GB baseline:** PDF reading and local PDF operations; OCR only on selected pages; page-at-a-time processing; no simultaneous PDF render + AI model residency. Translation uses an explicitly selected compact model only after memory checks and device QA, otherwise an online translation endpoint if the user has connectivity and consents.
- **6 GB+ devices:** allow optional download and trial of the 2B text model, with short context and conservative batch settings. Keep the vision projector optional and separately gated.
- **8 GB+ devices:** consider larger context and optional vision model after benchmark testing.

Do not claim that a generic 0.5B/1B chat model is equivalent to the dedicated 2B translation model. Candidate compact models must pass language-pair quality tests (especially Bengali), long-text consistency, script preservation, and document-layout tests before being offered as a translation engine.

## 4 GB user experience

- First launch is light; no multi-gigabyte model auto-download.
- Model download is opt-in, Wi-Fi recommended, shows exact storage estimate, progress, pause/cancel/retry, checksum verification and delete option.
- Model loads only when translation starts and is unloaded when the task finishes or Android signals memory pressure.
- Translate in small page/chunk batches; save progress and resume.
- Render only visible PDF pages and release bitmaps promptly.
- Keep original PDF unchanged; create a separate output copy.
- Local merge, split, rotate, reorder, crop, watermark, page delete, compress and export should be implemented as native/local PDF operations, not require an LLM.
- OCR and scanned-page translation are separate, optional, memory-intensive features. Process one page at a time.
- Any cloud fallback must be clearly labelled, require user consent, use secure transport, and never upload private PDFs silently.
- Do not promise offline AI for features that use a remote service.

## Release acceptance tests

Test on real 4 GB RAM devices, not only emulators:

1. Cold start and navigation while Android has ordinary background apps.
2. Open a 100-page text PDF; scroll continuously without OOM.
3. Merge/split/reorder/export a sample PDF without corrupting source.
4. Run OCR on a single scanned page; verify Bengali and English text.
5. Run short Bengali↔English translation with the selected on-device model; record peak memory, latency, thermal behaviour and translation quality.
6. Repeat translation and PDF operations to check memory leaks.
7. Receive low-memory/background lifecycle events; app must release model context and recover without losing saved progress.
8. Verify offline mode honestly: local reading and local PDF operations work offline; remote fallback is unavailable offline.
9. Test Android 10+ and arm64-v8a builds, storage permission handling, file picker, scoped storage, and install/update flows.

A feature is labelled supported on 4 GB only after these tests pass. Until then, label it experimental or coming soon.

## Implemented model gate (proof of concept)

The 1.31 GB Index-Translate-2B Q4_K_M text model is fetched on demand from its pinned Hugging Face revision; it is not stored in Git or bundled in the APK. The Android integration now requires native device diagnostics before download/load:
- below 6 GB total RAM: block the 2B model;
- before download: require at least 2.5 GB free storage;
- before load: also require at least 2.5 GB currently available RAM.

These are conservative engineering gates, not verified compatibility guarantees. The 4 GB experience must use PDF features that do not require the 2B model, plus a separately validated compact translation engine or a clearly consented cloud fallback. The app must not silently upload private PDFs. The current repository still does not contain a complete native Android app or signed APK/AAB.

