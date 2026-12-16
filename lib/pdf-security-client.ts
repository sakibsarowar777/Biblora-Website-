export type PdfSecurityRequest =
  | { action: "unlock"; password: string }
  | {
      action: "lock";
      userPassword: string;
      ownerPassword: string;
      allowPrinting: boolean;
      allowCopying: boolean;
      allowModification: boolean;
      printQuality: "none" | "low" | "full";
    }
  | { action: "repair"; password?: string };

const QPDF_MAX_FILE_BYTES = 20 * 1024 * 1024;

type WorkerReply = { bytes?: ArrayBuffer; error?: string; warnings?: string[] };

export async function runPdfSecurityTask(
  file: File,
  request: PdfSecurityRequest,
): Promise<{ bytes: Uint8Array; warnings: string[] }> {
  if (file.size <= 0) throw new Error("The selected PDF is empty.");
  if (file.size > QPDF_MAX_FILE_BYTES) {
    throw new Error("Security and repair tools are limited to 20 MB per file on this browser build to protect phone memory. Use a smaller PDF or split it first.");
  }

  const buffer = await file.arrayBuffer();
  return new Promise((resolve, reject) => {
    let worker: Worker;
    try {
      worker = new Worker(new URL("./qpdf.worker.ts", import.meta.url), { type: "module" });
    } catch {
      reject(new Error("The local PDF security worker could not start. Reload Biblora and try again."));
      return;
    }

    let settled = false;
    const finish = (callback: () => void) => {
      if (settled) return;
      settled = true;
      worker.terminate();
      callback();
    };

    worker.onmessage = (event: MessageEvent<WorkerReply>) => {
      const result = event.data;
      if (result.error) {
        finish(() => reject(new Error(result.error)));
        return;
      }
      if (!result.bytes || result.bytes.byteLength < 8) {
        finish(() => reject(new Error("The PDF worker returned an empty file.")));
        return;
      }
      finish(() => resolve({ bytes: new Uint8Array(result.bytes!), warnings: result.warnings ?? [] }));
    };
    worker.onerror = () => {
      finish(() => reject(new Error("The local PDF engine stopped unexpectedly. This file may be too complex for the available browser memory.")));
    };
    worker.onmessageerror = () => {
      finish(() => reject(new Error("The PDF engine returned an unreadable result. Please try again.")));
    };

    worker.postMessage({ ...request, input: buffer }, [buffer]);
  });
}
