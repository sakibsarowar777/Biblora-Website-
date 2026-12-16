import createQpdf from "@melandlabs/qpdf-wasm";

type Job = {
  action: "unlock" | "lock" | "repair";
  input: ArrayBuffer;
  password?: string;
  userPassword?: string;
  ownerPassword?: string;
  allowPrinting?: boolean;
  allowCopying?: boolean;
  allowModification?: boolean;
  printQuality?: "none" | "low" | "full";
};

type Reply = { bytes?: ArrayBuffer; error?: string; warnings?: string[] };

type QpdfModule = {
  callMain(args: string[]): number;
  FS: {
    writeFile(path: string, data: Uint8Array): void;
    readFile(path: string): Uint8Array;
    unlink(path: string): void;
  };
};

type WorkerPort = {
  onmessage: ((event: MessageEvent<Job>) => void) | null;
  postMessage(message: Reply, transfer?: Transferable[]): void;
};

const port = self as unknown as WorkerPort;

function safeUnlink(qpdf: QpdfModule, path: string) {
  try { qpdf.FS.unlink(path); } catch { /* The file may not exist. */ }
}

function runCommand(qpdf: QpdfModule, args: string[], logs: string[]) {
  let status: number;
  try {
    status = qpdf.callMain(args);
  } catch (error) {
    logs.push(error instanceof Error ? error.message : "QPDF could not complete the command.");
    throw new Error("The PDF could not be processed. " + logs.slice(-5).join(" ").slice(0, 700));
  }
  if (status !== 0 && status !== 3) {
    const output = logs.slice(-8).join(" ").toLowerCase();
    if (/password|encrypt|decrypt/.test(output)) {
      throw new Error("The password was incorrect or does not have permission to open this PDF.");
    }
    throw new Error("QPDF could not process this file. It may use an unsupported feature or be severely damaged. " + logs.slice(-5).join(" ").slice(0, 500));
  }
}

port.onmessage = async (event) => {
  const job = event.data;
  const logs: string[] = [];
  const inputPath = "/biblora-input.pdf";
  const outputPath = "/biblora-output.pdf";
  try {
    const qpdf = await createQpdf({
      locateFile: (filename: string) => filename.endsWith(".wasm") ? "/wasm/qpdf.wasm" : filename,
      print: (line: string) => { if (logs.length < 200) logs.push(line); },
      printErr: (line: string) => { if (logs.length < 200) logs.push(line); },
    }) as QpdfModule;

    const input = new Uint8Array(job.input);
    if (input.byteLength < 8 || !Array.from({ length: Math.min(1024, input.byteLength - 4) }, (_, index) => index).some((index) => String.fromCharCode(...input.subarray(index, index + 5)) === "%PDF-")) {
      throw new Error("This file does not have a valid PDF header. Choose a real PDF file.");
    }
    qpdf.FS.writeFile(inputPath, input);

    if (job.action === "unlock") {
      if (!job.password) throw new Error("Enter the PDF's current user or owner password.");
      const passwordStatus = qpdf.callMain([
        "--password=" + job.password,
        "--requires-password",
        inputPath,
      ]);
      if (passwordStatus === 2) {
        throw new Error("This PDF is not password-protected, so there is nothing to unlock. It has not been changed.");
      }
      if (passwordStatus === 0) {
        throw new Error("The current password was not accepted. Check it and try again.");
      }
      if (passwordStatus !== 3) {
        throw new Error("Biblora could not validate this PDF password.");
      }
      runCommand(qpdf, [
        "--password=" + job.password,
        "--decrypt",
        "--warning-exit-0",
        inputPath,
        outputPath,
      ], logs);
    } else if (job.action === "lock") {
      if (!job.userPassword || !job.ownerPassword) {
        throw new Error("Enter both a reader password and an owner password.");
      }
      if (job.userPassword === job.ownerPassword) {
        throw new Error("Use different reader and owner passwords.");
      }
      const print = job.printQuality ?? (job.allowPrinting ? "full" : "none");
      runCommand(qpdf, [
        "--encrypt",
        job.userPassword,
        job.ownerPassword,
        "256",
        "--print=" + print,
        "--modify=" + (job.allowModification ? "all" : "none"),
        "--extract=" + (job.allowCopying ? "y" : "n"),
        "--",
        inputPath,
        outputPath,
      ], logs);
      runCommand(qpdf, [
        "--password=" + job.userPassword,
        "--check",
        outputPath,
      ], logs);
    } else {
      const args = ["--warning-exit-0"];
      if (job.password) args.push("--password=" + job.password);
      args.push("--object-streams=generate", inputPath, outputPath);
      runCommand(qpdf, args, logs);
      const checkArgs = [];
      if (job.password) checkArgs.push("--password=" + job.password);
      checkArgs.push("--check", outputPath);
      runCommand(qpdf, checkArgs, logs);
    }

    const output = qpdf.FS.readFile(outputPath);
    if (output.byteLength < 8 || String.fromCharCode(...output.subarray(0, 5)) !== "%PDF-") {
      throw new Error("QPDF did not produce a valid PDF output.");
    }
    const transferable = output.slice().buffer;
    const warnings = logs.filter((line) => /warning/i.test(line)).slice(0, 10);
    port.postMessage({ bytes: transferable, warnings }, [transferable]);
    safeUnlink(qpdf, inputPath);
    safeUnlink(qpdf, outputPath);
  } catch (error) {
    port.postMessage({
      error: error instanceof Error ? error.message : "PDF processing failed. Please try another file.",
    });
  }
};
