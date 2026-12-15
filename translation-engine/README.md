# Biblora Translation Engine

This is the self-hosted translation and scanned-page recognition service used by Biblora. The web app does not call Google Translate, Azure Translator, Bilibili's hosted API, or another hosted translation provider. Translation inference runs against the model server inside this Docker network.

## What it includes

- Index-Translate-2B multilingual model with a 150-language published inventory.
- Official Q4_K_M GGUF quantization, pinned to a fixed Hugging Face revision.
- llama.cpp local inference server with a native vision projector.
- FastAPI endpoints for text translation and scanned PDF page recognition plus translation.
- Bearer-secret protection between the Biblora web app and this service.
- One-at-a-time model requests by default to protect small CPU machines.

## Hardware and first start

The 2B Q4 model file is about 1.31 GB and its vision projector is about 0.36 GB. Allow additional RAM for the model runtime, PDF rendering, and the operating system. The model can run on CPU, but translation will be slower than on a compatible GPU. Do not deploy the 9B or larger model unless the host has suitable memory.

Install Docker Engine and the Docker Compose plugin. Then:

1. Copy .env.example to .env.
2. Generate a strong secret, for example with openssl rand -hex 32, and place it as BIBLORA_ENGINE_API_KEY in .env.
3. Start the service:

       docker compose up -d --build

The first startup downloads the pinned model and vision files from Hugging Face. After those files are stored in the Docker volume, model inference does not need a hosted inference API. Keep the volume; deleting it causes the files to be downloaded again.

Check readiness:

    curl http://127.0.0.1:8090/health

A ready response includes model_status: ready.

## Test a text translation

Replace the example secret with the value from .env:

    curl http://127.0.0.1:8090/v1/translate \
      -H "Authorization: Bearer YOUR_ENGINE_SECRET" \
      -H "Content-Type: application/json" \
      -d '{"text":"Hello, world.","source_language":"English","target_language":"Bengali"}'

## Connect the Biblora website

The compose file binds the API to 127.0.0.1:8090 and does not publish the model port. For a Vercel-hosted website, provide an HTTPS reverse proxy or a private network path to this host. Example Caddy site:

    translate.example.com {
        reverse_proxy 127.0.0.1:8090
    }

Then set these Vercel Production (and Preview, if needed) environment variables:

- BIBLORA_TRANSLATION_URL=https://translate.example.com
- BIBLORA_ENGINE_API_KEY = the exact same secret as the engine's .env

Redeploy the Vercel project after adding environment variables. Keep the model's port 8000 private. Do not expose the engine without HTTPS and a long random API secret. Rate limits and network access controls should also be applied at the reverse proxy.

## Endpoints

- GET /health — readiness check; no source text is logged.
- POST /v1/translate — JSON body with text, target_language, optional source_language, glossary, and instruction.
- POST /v1/translate-pdf-page — multipart PDF upload with file, page_number, target_language, and optional source_language. The model's visual encoder reads the page and returns source_text and translated_text.

The web application currently limits a PDF file to 50 MB and newly translated pages to 10 per authenticated account per day. These are protective limits, not charges.

## Privacy and operation

PDFs and page text are sent from the web application to the Biblora engine host that the site owner configures. The engine does not forward them to a translation API. Protect the host, keep software patched, restrict access to the engine URL, and do not enable request-body logging on the reverse proxy.

The model files are third-party open weights under the model repository's Apache-2.0 license. Biblora's server code and integration are separate from those weights. The initial model download still requires internet access; once downloaded, translation runs locally on your host.

## Upgrade path

When a host with more memory/GPU is available, the 9B model can replace the 2B model by changing the model file, projector, and alias in compose.yaml. Run a language-pair quality test suite before changing production. Do not assume every low-resource language pair has the same quality.
