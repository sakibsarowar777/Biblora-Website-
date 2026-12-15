/**
 * Biblora Android on-device text translation proof of concept.
 *
 * Requires a React Native New Architecture Android app with:
 *   npm install llama.rn react-native-blob-util
 *
 * This module intentionally starts with TEXT-ONLY inference. The mmproj vision
 * file is a separate, higher-memory step and is not loaded on 6 GB devices yet.
 */
import RNBlobUtil from "react-native-blob-util";
import { initLlama } from "llama.rn";

const MODEL_REVISION = "0a622669d15a139787818187e6263d19e4a1ffb5";
const MODEL_REPO = "https://huggingface.co/IndexTeam/Index-Translate-2B-GGUF/resolve";
const MODEL_FILE = "Index-Translate-2B.Q4_K_M.gguf";
const MODEL_URL = `${MODEL_REPO}/${MODEL_REVISION}/${MODEL_FILE}`;
const MODEL_PATH = `${RNBlobUtil.fs.dirs.DocumentDir}/biblora-models/${MODEL_FILE}`;

type Progress = (fraction: number) => void;

let context: Awaited<ReturnType<typeof initLlama>> | null = null;
let loading: Promise<void> | null = null;

export async function getModelStatus(): Promise<{
  downloaded: boolean;
  path: string;
  bytes: number;
}> {
  const exists = await RNBlobUtil.fs.exists(MODEL_PATH);
  if (!exists) return { downloaded: false, path: MODEL_PATH, bytes: 0 };
  const stat = await RNBlobUtil.fs.stat(MODEL_PATH);
  return { downloaded: Number(stat.size) > 1_000_000_000, path: MODEL_PATH, bytes: Number(stat.size) };
}

/** Downloads the ~1.31 GB text model into private app storage. Use Wi-Fi and keep the app open. */
export async function downloadTextModel(onProgress?: Progress): Promise<void> {
  const status = await getModelStatus();
  if (status.downloaded) return;

  await RNBlobUtil.fs.mkdir(`${RNBlobUtil.fs.dirs.DocumentDir}/biblora-models`);
  const tempPath = `${MODEL_PATH}.download`;
  await RNBlobUtil.fs.unlink(tempPath).catch(() => undefined);

  const response = await RNBlobUtil.config({ path: tempPath, fileCache: false })
    .fetch("GET", MODEL_URL)
    .progress({ interval: 500 }, (received, total) => {
      if (total > 0) onProgress?.(received / total);
    });

  if (response.info().status !== 200) {
    await RNBlobUtil.fs.unlink(tempPath).catch(() => undefined);
    throw new Error(`Model download failed (HTTP ${response.info().status}).`);
  }

  const stat = await RNBlobUtil.fs.stat(tempPath);
  if (Number(stat.size) < 1_000_000_000) {
    await RNBlobUtil.fs.unlink(tempPath).catch(() => undefined);
    throw new Error("Downloaded model is incomplete. Please retry on Wi-Fi.");
  }

  await RNBlobUtil.fs.mv(tempPath, MODEL_PATH);
}

export async function loadOnDeviceModel(): Promise<void> {
  if (context) return;
  if (loading) return loading;

  loading = (async () => {
    const status = await getModelStatus();
    if (!status.downloaded) throw new Error("Download the Biblora model first.");

    // Conservative CPU-only settings for older / 6 GB Android phones.
    // The runtime may still be terminated by Android if memory is insufficient.
    context = await initLlama({
      model: `file://${MODEL_PATH}`,
      n_ctx: 2048,
      n_batch: 128,
      n_gpu_layers: 0,
      use_mlock: false,
      ctx_shift: true,
    });
  })();

  try {
    await loading;
  } catch (error) {
    context = null;
    throw error;
  } finally {
    loading = null;
  }
}

export async function translateTextOnDevice(
  text: string,
  targetLanguage: string,
): Promise<string> {
  if (!text.trim()) throw new Error("Enter text to translate.");
  if (text.length > 5000) throw new Error("For this phone test, translate up to 5,000 characters at a time.");
  if (!context) await loadOnDeviceModel();

  const result = await context!.completion({
    messages: [{
      role: "user",
      content: `请将以下文本翻译为${targetLanguage}，直接输出翻译结果，不要进行任何解释。\n\n${text}`,
    }],
    n_predict: 1024,
    temperature: 0,
    chat_template_kwargs: { enable_thinking: false },
  });

  return result.text.trim();
}

export async function unloadOnDeviceModel(): Promise<void> {
  if (!context) return;
  await context.release();
  context = null;
}
