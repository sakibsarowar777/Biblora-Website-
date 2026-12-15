# Biblora Android On-device AI — gated proof of concept

This folder contains a native inference integration, not a complete installable Android app. It is separate from the Next.js PWA and is not yet wired into a production Android application.

## 1.31 GB model delivery

The official Index-Translate-2B Q4_K_M GGUF text model is downloaded from a pinned Hugging Face revision. It is not committed to GitHub or bundled into the APK. The Android app downloads it into private app storage only after the user explicitly chooses on-device AI. The download is approximately 1.31 GB. The separate vision projector is not included.

## Device policy

- **4 GB RAM:** the 2B model is blocked. PDF reading and local PDF tools should remain available without downloading or loading this model. Translation needs a separately validated compact engine or an explicitly consented online service.
- **6 GB RAM and above:** the model may be offered as experimental only when at least 2.5 GB free storage and 2.5 GB currently available RAM are reported. These are conservative launch gates, not a promise that inference will succeed.
- **All devices:** check memory immediately before loading, use short text chunks, unload after the task, handle Android low-memory callbacks, and preserve the original PDF.

The code requires the caller to supply DeviceRuntimeBudget values from native Android diagnostics. Do not hardcode or guess these values. Android may still terminate inference due to runtime overhead, manufacturer differences, background apps, or thermal limits.

## Native app requirements

Use a React Native app with the New Architecture enabled (llama.rn v0.10+), Android arm64-v8a, and a custom native build. Expo Go is not supported for this native module.

```sh
npm install llama.rn react-native-blob-util
```

The app also needs a maintained native device-info/memory integration to provide total physical RAM, currently available RAM, and free device storage in MB.

For Android release builds, add this to android/app/proguard-rules.pro if ProGuard is enabled:

```pro
-keep class com.rnllama.** { *; }
```

## Integration flow

1. Read actual device memory and free storage from Android native APIs.
2. Show the model as unavailable on devices below the 6 GB total-RAM gate. Do not auto-download.
3. Explain the ~1.31 GB download and ask for explicit user consent; Wi-Fi is recommended.
4. Call downloadTextModel(budget, progress => ...) only after consent.
5. Before translation, refresh device diagnostics and call loadOnDeviceModel(budget).
6. Call translateTextOnDevice(text, "Bengali", budget) for a short experimental test.
7. Call unloadOnDeviceModel() after the task and whenever Android reports memory pressure.
8. Provide a delete-model action that removes the private model file.

## Production requirements not yet implemented

- Resumable downloads and SHA-256 verification against a verified upstream checksum.
- Download cancellation, pause/resume, retry, and a user-visible progress screen.
- A real native Android application, signed APK/AAB, app lifecycle integration, low-memory callbacks, and device diagnostics.
- A verified compact translation model or consent-based cloud fallback for 4 GB devices.
- PDF extraction/rendering/OCR and translated-PDF reconstruction.
- Device-matrix testing for Bengali ↔ English, other language pairs, memory, speed, heat, and repeated runs.

Do not label any on-device translation tier as supported until those tests pass on real devices. The current implementation is an engineering proof of concept, not a verified app release.

## Model source

Official model card: https://huggingface.co/IndexTeam/Index-Translate-2B-GGUF
Runtime: https://github.com/mybigday/llama.rn
