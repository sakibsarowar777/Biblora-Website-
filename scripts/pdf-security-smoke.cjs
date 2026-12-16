"use strict";

const assert = require("node:assert/strict");
const { PDFDocument } = require("pdf-lib");

async function main() {
  const imported = await import("@melandlabs/qpdf-wasm");
  const createQpdf = imported.default ?? imported.createQpdf;
  assert.equal(typeof createQpdf, "function", "QPDF WASM factory should be available");

  const logs = [];
  const qpdf = await createQpdf({
    print: (line) => { if (logs.length < 100) logs.push(String(line)); },
    printErr: (line) => { if (logs.length < 100) logs.push(String(line)); },
  });

  const paths = ["/biblora-test-source.pdf", "/biblora-test-locked.pdf", "/biblora-test-unlocked.pdf", "/biblora-test-repaired.pdf"];
  const cleanup = () => {
    for (const path of paths) {
      try { qpdf.FS.unlink(path); } catch { /* Not created. */ }
    }
  };

  try {
    const source = await PDFDocument.create();
    source.addPage([320, 480]);
    source.addPage([480, 640]);
    const sourceBytes = await source.save();
    qpdf.FS.writeFile(paths[0], new Uint8Array(sourceBytes));

    const lockStatus = qpdf.callMain([
      "--encrypt",
      "reader-password-2026",
      "owner-password-2026",
      "256",
      "--print=none",
      "--modify=none",
      "--extract=n",
      "--",
      paths[0],
      paths[1],
    ]);
    assert.ok(lockStatus === 0 || lockStatus === 3, "QPDF should create AES-256 encryption");

    const checkStatus = qpdf.callMain([
      "--password=reader-password-2026",
      "--check",
      paths[1],
    ]);
    assert.ok(checkStatus === 0 || checkStatus === 3, "encrypted file should pass password validation");

    const plainPasswordStatus = qpdf.callMain(["--requires-password", paths[0]]);
    assert.equal(plainPasswordStatus, 2, "unencrypted PDF should report that no password is needed");
    const missingPasswordStatus = qpdf.callMain(["--requires-password", paths[1]]);
    assert.equal(missingPasswordStatus, 0, "encrypted PDF should request a password when none is supplied");
    const correctPasswordStatus = qpdf.callMain([
      "--password=reader-password-2026",
      "--requires-password",
      paths[1],
    ]);
    assert.equal(correctPasswordStatus, 3, "correct current password should be accepted");
    const invalidPasswordStatus = qpdf.callMain([
      "--password=definitely-wrong",
      "--requires-password",
      paths[1],
    ]);
    assert.equal(invalidPasswordStatus, 0, "wrong current password should still require a password");
    process.stdout.write("PASS QPDF password-required status for plain, locked, correct and wrong passwords\\n");

    const wrongPasswordStatus = qpdf.callMain([
      "--password=definitely-wrong",
      "--decrypt",
      paths[1],
      "/biblora-test-wrong-password-output.pdf",
    ]);
    assert.notEqual(wrongPasswordStatus, 0, "wrong password must not decrypt the PDF");

    const unlockStatus = qpdf.callMain([
      "--password=reader-password-2026",
      "--decrypt",
      "--warning-exit-0",
      paths[1],
      paths[2],
    ]);
    assert.ok(unlockStatus === 0 || unlockStatus === 3, "correct current password should decrypt the PDF");

    const unlockedBytes = qpdf.FS.readFile(paths[2]);
    const reopened = await PDFDocument.load(unlockedBytes);
    assert.equal(reopened.getPageCount(), 2, "unlocked PDF should keep its pages");

    const repairStatus = qpdf.callMain([
      "--warning-exit-0",
      "--object-streams=generate",
      paths[0],
      paths[3],
    ]);
    assert.ok(repairStatus === 0 || repairStatus === 3, "valid PDF should pass repair/normalization");
    const repaired = await PDFDocument.load(qpdf.FS.readFile(paths[3]));
    assert.equal(repaired.getPageCount(), 2, "normalized PDF should keep its pages");

    process.stdout.write("PASS AES-256 PDF protection and permission configuration\n");
    process.stdout.write("PASS current-password validation and PDF decryption\n");
    process.stdout.write("PASS wrong password is rejected\n");
    process.stdout.write("PASS PDF structure normalization and page preservation\n");
  } finally {
    cleanup();
  }
}

main().catch((error) => {
  process.stderr.write((error && error.stack) || String(error));
  process.stderr.write("\nFAIL PDF security regression suite\n");
  process.exitCode = 1;
});
