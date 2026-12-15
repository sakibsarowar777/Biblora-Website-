/**
 * Biblora Android on-device text translation proof of concept.
 *
 * Requires a React Native New Architecture Android app with:
 *   npm install llama.rn react-native-blob-util
 *
 * The 1.31 GB model is downloaded on demand from the pinned Hugging Face
 * revision. It is NOT bundled into the APK or committed to Git.
 *
 * IMPORTANT: this 2B model is deliberately blocked on devices reporting
 * less than 6 GB total RAM. This is a conservative product gate, not a
 * guarantee that every 6 GB device can run it. Real-device QA is mandatory.
 */
import RNBlobUtil from "react-native-blob-util";
import { initLlama } from "llama.rn";

const MODEL_REVISION = "0a622669d15a139787818187e6263d19e4a1ffb5";
const MODEL_REPO = "https://huggingface.co/IndexTeam/Index-Translate-2B-GGUF/resolve";
const MODEL_FILE = "Index-Translate-2B.Q4_K_M.gguf";
const MODEL_URL = `${MODEL_REPO}/${MODEL_REVISION}/${MODEL_FILE}`;
const MODEL_DIR = `${RNBlobUtil.fs.dirs.DocumentDir}/biblora-models`;
const MODEL_PATH = `${MODEL_DIR}/${MODEL_FILE}`;
const MIN_TOTAL_RAM_MB = 6 * 1024;
const MIN_FREE_STORAGE_MB = 2500;
const MIN_AVAILABLE_RAM_MB = 2500;

export type DeviceRuntimeBudget = {
  /** Physical device RAM, from a native device-info API. */
  totalRamMB: number;
  /** Free app-device storage, from a native device-info API. */
  freeStorageMB: number;
  /** Currently available RAM, from a native Android memory API. */
  availableRamMB: number;
};

type Progress = (fraction: number) => void;

let context: Awaited<ReturnType<typeof initLlama>> | null = null;
let loading: Promise<void> | null = null;

function assertCanDownload(budget: DeviceRuntimeBudget): void {
  if (budget.totalRamMB < MIN_TOTAL_RAM_MB) {
    throw new Error("The 1.31 GB on-device AI model is not offered on phones with less than 6 GB RAM. Biblora PDF reading and local PDF tools remain available.");
  }
  if (budget.freeStorageMB < MIN_FREE_STORAGE_MB) {
    throw new Error("Please free at least 2.5 GB of device storage before downloading the model.");
  }
}

function assertCanLoad(budget: DeviceRuntimeBudget): void {
  assertCanDownload(budget);
  if (budget.availableRamMB < MIN_AVAILABLE_RAM_MB) {
    throw new Error("Your phone does not have enough free memory right now. Close other apps and try again, or use Biblora without the on-device model.");
  }
}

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

/**
 * Call only after explicit user consent. Obtain budget values from native
 * Android device diagnostics; never guess them or silently auto-download.
 */
export async function downloadTextModel(
  budget: DeviceRuntimeBudget,
  onProgress?: Progress,
): Promise<void> {
  assertCanDownload(budget);
  const status = await getModelStatus();
  if (status.downloaded) return;

  await RNBlobUtil.fs.mkdir(MODEL_DIR);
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

/** Load only after a fresh memory check immediately before inference. */
export async function loadOnDeviceModel(budget: DeviceRuntimeBudget): Promise<void> {
  assertCanLoad(budget);
  if (context) return;
  if (loading) return loading;

  loading = (async () => {
    const status = await getModelStatus();
    if (!status.downloaded) throw new Error("Download the Biblora model first.");

    context = await initLlama({
      model: `file://${MODEL_PATH}`,
      n_ctx: 2048,
      n_batch: 64,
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
  budget: DeviceRuntimeBudget,
): Promise<string> {
  if (!text.trim()) throw new Error("Enter text to translate.");
  if (text.length > 5000) throw new Error("For this phone test, translate up to 5,000 characters at a time.");
  if (!context) await loadOnDeviceModel(budget);

  const result = await context!.completion({
    messages: [{
      role: "user",
      content: `请将以下文本翻译为${targetLanguage}，直接输出翻译结果，不要进行任何解释。\\n\\n${text}`,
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
