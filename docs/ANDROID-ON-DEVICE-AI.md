# Biblora Android on-device AI and offline PDF plan

## Product behavior

Biblora keeps the public web library and adds a native Android app. The Android app is the only supported place for the first on-device 2B model runtime; a PWA cannot promise reliable 1.7 GB model downloads, native inference, background work, or access to all Android storage features.

## Android app architecture

- Native shell: Expo React Native with a custom development build (not Expo Go) or a Kotlin host if the selected inference binding requires it.
- On-device inference: integrate a maintained Android llama.cpp binding such as llama.rn only after a device proof-of-concept verifies the exact Index-Translate-2B GGUF + mmproj pair, context size, tokenizer/template, Android ABI, and RAM behavior.
- Model delivery: download model and projector as separately checksummed assets, support pause/resume, Wi-Fi-only, low-storage checks, checksum verification, model versioning, delete/update, and explicit consent. Never bundle the 1.7 GB model inside the base APK.
- Storage: use app-private storage for model files; never expose the model directory through public file sharing.
- Offline translation: import a local PDF, extract selectable text locally, render scanned pages locally for the vision model, translate page-by-page, and save a separate translated copy or a local translation package. Preserve the source PDF unchanged.
- Online sync: account, catalogue, bookmarks and optional backup sync when connected. Local PDFs and translation cache remain available without sign-in where rights permit.

## PDF tools

- Import from Android document picker and share sheet.
- Save original PDF and translated PDF separately.
- Page range selection, source/target language, side-by-side and translated-only views.
- OCR for scanned pages using the on-device vision projector.
- Export options: translated PDF, text, or bilingual PDF. Reconstructing exact original page layout is a separate quality task; do not promise pixel-perfect layout.
- Quality presets: Fast (smaller context/lower resolution), Balanced, High (more memory and slower). Automatically warn and offer Fast when memory is constrained.
- Reader controls: zoom, fit width/page, night/sepia/paper themes, orientation, text selection, bookmarks, reading progress.

## Security and privacy

- App lock: PIN or biometric gate backed by Android Keystore.
- Private Vault: encrypt user-selected PDFs and local translations with AES-256-GCM; derive/wrap keys using a secure key hierarchy and Android Keystore. Never store the vault password in plaintext.
- PDF password support: distinguish opening an existing password-protected PDF from creating a password-protected exported PDF. Use a maintained PDF library with verified encryption support; do not claim the browser vault password is a PDF document password.
- Backup/export: encrypted backup only, with clear warning that loss of the recovery password/key means data cannot be recovered.
- Lock screen privacy: hide document titles and page previews in app switcher; optional screenshot blocking for Vault screens.
- Permissions: request access only through Android's system document picker; do not ask for broad storage access.
- Security controls: auto-lock timeout, biometric unlock, clipboard warning, clear cache, delete model, delete local history, export personal data.
- DRM: never bypass publisher/owner DRM or remove restrictions without authorization.

## Device tiers

- Low-memory mode: reader, bookmarks, local file vault, online translation only.
- On-device AI mode: enable only after runtime memory checks and a verified model load. 8 GB RAM is a starting test target, not a guarantee; 12 GB+ is preferable for longer context and vision workloads. Real support must be determined by device testing.
- The 2B quantized model plus vision projector are approximately 1.7 GB on disk based on the current project estimate; runtime RAM is additional and varies by context and backend.

## Release gates

1. Confirm model license and exact files/revisions, verify checksums.
2. Build Android proof-of-concept and test on low, mid, and high RAM devices.
3. Test 20 representative language pairs, scanned PDFs, tables, mixed scripts, long pages and offline recovery.
4. Run security review for key storage, encryption, export, deletion and backup.
5. Add Play Store signing, privacy disclosures, model download consent, and support diagnostics.
6. Only then label on-device translation as supported in production.

## Current status

This repository currently contains a Next.js PWA, a separate self-hosted FastAPI/llama.cpp translation-engine prototype, and an initial Android on-device text-inference proof of concept in `android-ondevice/`. The POC uses `llama.rn` and is not yet a complete installable native app; its exact model load, translation quality, memory use, and performance have not been verified on a Galaxy Note 9. It intentionally starts without the vision projector. The web Offline Vault page stores PDFs encrypted in browser IndexedDB; it is not a substitute for Android Keystore and does not perform local AI inference.
