# Biblora Android On-device AI — proof of concept

This folder is the first native Android inference integration, separate from the Next.js PWA. It is **not yet a complete installable Android app** and is not wired into the website.

## What this POC does

- Downloads the official Index-Translate-2B Q4_K_M text GGUF into the app-private documents directory.
- Uses `llama.rn` / llama.cpp to attempt local CPU inference.
- Translates short text chunks without sending the text to Biblora's server.
- Uses conservative 2K context, 128 batch, CPU-only settings as a starting point for older phones.

## Important device warning

The text GGUF is approximately 1.31 GB. The separate vision projector is approximately 0.36 GB, making the pair about 1.67 GB on disk. Runtime memory is additional. A 6 GB Galaxy Note 9 may download and store the text model, but successful loading or useful speed is **not guaranteed**. Android, Samsung One UI, other apps, and the model runtime all share memory. The first POC deliberately does not load the vision projector or scanned-PDF image pipeline.

## Native app requirements

Use a React Native app with the New Architecture enabled (llama.rn v0.10+ requires it), Android arm64-v8a, and a custom native build. Expo Go is not supported for this native module.

Install in the Android app project:

```sh
npm install llama.rn react-native-blob-util
```

For Android release builds, add this to `android/app/proguard-rules.pro` if ProGuard is enabled:

```pro
-keep class com.rnllama.** { *; }
```

The integration source is `OnDeviceTranslator.ts`. Copy it into the native app source tree and call:

1. `getModelStatus()` to check private local storage.
2. `downloadTextModel(progress => ...)` after explicit user consent and preferably on Wi-Fi.
3. `loadOnDeviceModel()` when the user chooses On-device AI.
4. `translateTextOnDevice(text, "Bengali")` for a short test.
5. `unloadOnDeviceModel()` when leaving the feature or under memory pressure.

## Safety and privacy behavior still required before release

- Add a user-visible storage estimate and require at least 2.5 GB free before download.
- Add resumable downloads and SHA-256 verification before production; the POC only checks HTTP status and a minimum file size.
- Keep model files in app-private storage; provide a delete-model action.
- Add cancellation, retry, low-memory handling, and Android lifecycle handling.
- Do not run inference in the background or claim offline PDF translation until tested.
- Keep the source PDF unchanged and create a separate translated output.
- Add the vision projector only after text inference passes device tests; scanned PDFs need image rendering, multimodal initialization, and a separate memory test.
- Never bypass PDF DRM or owner restrictions.

## Model source

The model file is from the official IndexTeam GGUF repository, pinned to the same revision used by the server prototype. See the [model card](https://huggingface.co/IndexTeam/Index-Translate-2B-GGUF) and [llama.rn documentation](https://github.com/mybigday/llama.rn).

## Release gate

Do not label the feature “supported” until the Android app builds and is tested on the target Galaxy Note 9 with the exact model revision, Bengali ↔ English test cases, repeated runs, thermal checks, and memory-pressure recovery. The current code is an engineering POC, not a verified phone build.
