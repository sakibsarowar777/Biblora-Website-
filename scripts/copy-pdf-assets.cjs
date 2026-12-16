"use strict";

const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const publicDir = path.join(root, "public");
const wasmDir = path.join(publicDir, "wasm");

function copyFirstExisting(candidates, destination, label) {
  const source = candidates.find((candidate) => fs.existsSync(candidate));
  if (!source) {
    throw new Error("Could not find " + label + ". Checked: " + candidates.join(", "));
  }
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.copyFileSync(source, destination);
  process.stdout.write("Copied " + label + " to " + path.relative(root, destination) + "\n");
}

copyFirstExisting(
  [
    path.join(root, "node_modules", "@melandlabs", "qpdf-wasm", "qpdf.wasm"),
    path.join(root, "node_modules", "@melandlabs", "qpdf-wasm", "dist", "qpdf.wasm"),
  ],
  path.join(wasmDir, "qpdf.wasm"),
  "QPDF WebAssembly runtime",
);

copyFirstExisting(
  [
    path.join(root, "node_modules", "pdfjs-dist", "legacy", "build", "pdf.worker.min.mjs"),
    path.join(root, "node_modules", "pdfjs-dist", "build", "pdf.worker.min.mjs"),
  ],
  path.join(publicDir, "pdf.worker.min.mjs"),
  "PDF.js rendering worker",
);
