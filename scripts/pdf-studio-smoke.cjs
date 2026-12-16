const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const { PDFDocument, rgb } = require("pdf-lib");

const root = path.resolve(__dirname, "..");
const sourcePath = path.join(root, "lib", "pdf-studio.ts");
const compiledPath = path.join(root, ".pdf-studio-smoke-build.cjs");

function loadStudio() {
  const source = fs.readFileSync(sourcePath, "utf8");
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
    fileName: sourcePath,
  }).outputText;
  fs.writeFileSync(compiledPath, transpiled, "utf8");
  return require(compiledPath);
}

const studio = loadStudio();
const passed = [];

async function test(name, callback) {
  await callback();
  passed.push(name);
  process.stdout.write("PASS " + name + "\n");
}

function makeFile(bytes, name, type = "application/pdf", lastModified = 123456789) {
  return new File([bytes], name, { type, lastModified });
}

async function makeSamplePdf() {
  const document = await PDFDocument.create();
  const sizes = [[300, 400], [400, 500], [500, 600]];
  sizes.forEach(([width, height], index) => {
    const page = document.addPage([width, height]);
    page.drawText("BIBLORA_PAGE_" + (index + 1), {
      x: 20, y: height - 35, size: 14, color: rgb(0, 0, 0),
    });
  });
  document.setTitle("Biblora smoke fixture");
  return makeFile(await document.save(), "fixture.pdf");
}

async function openResult(result, expectedPages) {
  assert.ok(result && result.bytes instanceof Uint8Array, "result bytes should be Uint8Array");
  assert.equal(result.pageCount, expectedPages, "reported page count should match");
  assert.equal(await studio.verifyPdfResult(result), expectedPages, "re-opened export page count should match");
  const document = await PDFDocument.load(result.bytes);
  assert.equal(document.getPageCount(), expectedPages);
  return document;
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const name = Buffer.from(type, "ascii");
  const size = Buffer.alloc(4);
  size.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(Buffer.concat([name, data])));
  return Buffer.concat([size, name, data, checksum]);
}

function makeOnePixelPng() {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(2, 0);
  ihdr.writeUInt32BE(2, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const raw = Buffer.from([
    0, 255, 0, 0, 0, 255, 0,
    0, 0, 0, 255, 255, 255, 255,
  ]);
  const idat = require("node:zlib").deflateSync(raw);
  return Buffer.concat([
    signature,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function fakeFileWithSize(name, size, type = "application/pdf", lastModified = 123456789) {
  const file = makeFile(new Uint8Array([1]), name, type, lastModified);
  Object.defineProperty(file, "size", { value: size });
  return file;
}

async function main() {
  try {
    const fixture = await makeSamplePdf();
    const pageCount = 3;

    await test("Page counter and page-range parser", async () => {
      assert.equal(await studio.getPdfPageCount(fixture), 3);
      assert.deepEqual(studio.parsePageSelection("1-2, 3", 3), [0, 1, 2]);
      assert.deepEqual(studio.parsePageSelection("all", 3), [0, 1, 2]);
      assert.throws(() => studio.parsePageSelection("", 3), /Enter all or page numbers/i);
      assert.throws(() => studio.parsePageSelection("1, 1", 3), /repeat/i);
      assert.throws(() => studio.parsePageSelection("3-2", 3), /between/i);
      assert.throws(() => studio.parsePageSelection("0", 3), /between/i);
      assert.throws(() => studio.parsePageSelection("1,x", 3), /Use page numbers/i);
    });

    await test("PDF chooser/drop queue validation and duplicate removal", async () => {
      const first = makeFile(new Uint8Array([1, 2, 3]), "one.pdf");
      const same = makeFile(new Uint8Array([1, 2, 3]), "one.pdf");
      const other = makeFile(new Uint8Array([4, 5, 6]), "two.pdf");
      const mixed = studio.addPdfFilesToQueue([], [first, makeFile("x", "note.txt", "text/plain")]);
      assert.equal(mixed.files.length, 1);
      assert.match(mixed.error, /Non-PDF/);
      const appended = studio.addPdfFilesToQueue(mixed.files, [same, other]);
      assert.equal(appended.files.length, 2);
      assert.equal(appended.error, "");
      const empty = studio.addPdfFilesToQueue([], [makeFile([], "empty.pdf")]);
      assert.equal(empty.files.length, 0);
      assert.match(empty.error, /1 byte and 50 MB/);
      const oversized = studio.addPdfFilesToQueue([], [fakeFileWithSize("large.pdf", studio.PDF_STUDIO_LIMITS.maxFileBytes + 1)]);
      assert.equal(oversized.files.length, 0);
      assert.match(oversized.error, /50 MB/);
      const twenty = Array.from({ length: 20 }, (_, index) => makeFile(new Uint8Array([index]), "file-" + index + ".pdf", "application/pdf", index + 1));
      const tooMany = studio.addPdfFilesToQueue(twenty, [makeFile([99], "twenty-one.pdf", "application/pdf", 99)]);
      assert.equal(tooMany.files.length, 20);
      assert.match(tooMany.error, /up to 20/);
      const fortyMegabytes = 40 * 1024 * 1024;
      const tooLargeCombined = studio.addPdfFilesToQueue(
        [fakeFileWithSize("forty-a.pdf", fortyMegabytes, "application/pdf", 1)],
        [
          fakeFileWithSize("forty-b.pdf", fortyMegabytes, "application/pdf", 2),
          fakeFileWithSize("forty-c.pdf", fortyMegabytes, "application/pdf", 3),
        ],
      );
      assert.equal(tooLargeCombined.files.length, 1);
      assert.match(tooLargeCombined.error, /100 MB/);
    });

    await test("Image queue validation, count, total size and de-duplication", async () => {
      const png = makeFile(makeOnePixelPng(), "image.png", "image/png");
      const samePng = makeFile(makeOnePixelPng(), "image.png", "image/png");
      const bad = makeFile("text", "readme.txt", "text/plain");
      const mixed = studio.addImagesToQueue([], [png, bad]);
      assert.equal(mixed.files.length, 1);
      assert.match(mixed.error, /JPG and PNG/);
      const duplicate = studio.addImagesToQueue(mixed.files, [samePng]);
      assert.equal(duplicate.files.length, 1);
      const empty = studio.addImagesToQueue([], [makeFile([], "empty.png", "image/png")]);
      assert.equal(empty.files.length, 0);
      assert.match(empty.error, /Empty image/);
      const tooMany = studio.addImagesToQueue([], Array.from({ length: 101 }, (_, i) =>
        makeFile(new Uint8Array([i % 255]), "img-" + i + ".png", "image/png", i + 1)));
      assert.equal(tooMany.files.length, 0);
      assert.match(tooMany.error, /100 images/);
    });

    await test("PDF merge", async () => {
      const secondDoc = await PDFDocument.create();
      secondDoc.addPage([250, 350]);
      const second = makeFile(await secondDoc.save(), "second.pdf");
      const result = await studio.mergePdfs([fixture, second]);
      await openResult(result, 4);
    });

    await test("Page extraction", async () => {
      const result = await studio.extractPages(fixture, "2-3");
      const doc = await openResult(result, 2);
      assert.deepEqual(doc.getPages().map((page) => page.getSize().width), [400, 500]);
    });

    await test("Page deletion", async () => {
      const result = await studio.deletePages(fixture, "2");
      const doc = await openResult(result, 2);
      assert.deepEqual(doc.getPages().map((page) => page.getSize().width), [300, 500]);
      await assert.rejects(() => studio.deletePages(fixture, "all"), /cannot be empty/i);
    });

    await test("Page reordering", async () => {
      const result = await studio.reorderPages(fixture, "3, 1, 2");
      const doc = await openResult(result, 3);
      assert.deepEqual(doc.getPages().map((page) => page.getSize().width), [500, 300, 400]);
      await assert.rejects(() => studio.reorderPages(fixture, "2, 1"), /every page exactly once/i);
    });

    await test("Page duplication", async () => {
      const result = await studio.duplicatePages(fixture, "2, 1");
      const doc = await openResult(result, 5);
      assert.deepEqual(doc.getPages().map((page) => page.getSize().width), [300, 400, 500, 400, 300]);
    });

    await test("Page rotation", async () => {
      const result = await studio.rotatePages(fixture, "2", 90);
      const doc = await openResult(result, 3);
      assert.equal(doc.getPages()[0].getRotation().angle, 0);
      assert.equal(doc.getPages()[1].getRotation().angle, 90);
    });

    await test("Crop box", async () => {
      const result = await studio.cropPages(fixture, "1", { top: 10, right: 20, bottom: 30, left: 40 });
      const doc = await openResult(result, 3);
      const crop = doc.getPages()[0].getCropBox();
      assert.equal(crop.x, 40);
      assert.equal(crop.y, 30);
      assert.equal(crop.width, 240);
      assert.equal(crop.height, 360);
      await assert.rejects(() => studio.cropPages(fixture, "1", { top: 200, right: 200, bottom: 200, left: 200 }), /too little printable/i);
    });

    await test("Reverse page order", async () => {
      const result = await studio.reversePages(fixture);
      const doc = await openResult(result, 3);
      assert.deepEqual(doc.getPages().map((page) => page.getSize().width), [500, 400, 300]);
    });

    await test("Watermark and text-note overlays", async () => {
      await openResult(await studio.addWatermark(fixture, "BIBLORA", "1-2"), 3);
      await openResult(await studio.addTextNote(fixture, "Test note\nSecond line", "2"), 3);
      await assert.rejects(
        () => studio.addTextNote(fixture, Array.from({ length: 9 }, () => "note").join("\n"), "1"),
        /eight wrapped lines/i,
      );
    });

    await test("Text box and all vector shapes", async () => {
      await openResult(await studio.addTextBox(fixture, "Review note", "1", { x: 10, y: 10, width: 50 }, 12, "#123456"), 3);
      for (const shape of ["rectangle", "ellipse", "line", "underline", "strike"]) {
        await openResult(await studio.addShapeOverlay(fixture, "2", shape, { x: 10, y: 15, width: 40, height: 12 }, "#e04545", 2, 0.12), 3);
      }
      await assert.rejects(() => studio.addShapeOverlay(fixture, "1", "rectangle", { x: 90, y: 90, width: 20, height: 20 }, "#123456", 2, 0.1), /fit inside/i);
    });

    await test("Image stamp placement", async () => {
      const pngFile = makeFile(makeOnePixelPng(), "stamp.png", "image/png");
      const result = await studio.addImageStamp(fixture, pngFile, "1, 3", { x: 60, y: 10, width: 20, height: 15 });
      await openResult(result, 3);
      await assert.rejects(() => studio.addImageStamp(fixture, pngFile, "1", { x: 90, y: 90, width: 20, height: 20 }), /fit inside/i);
    });

    await test("Page numbering, highlight and metadata", async () => {
      await openResult(await studio.addPageNumbers(fixture, "bottom-center", 10), 3);
      await openResult(await studio.highlightPages(fixture, "2", "yellow"), 3);
      const result = await studio.updatePdfMetadata(fixture, {
        title: "Updated Biblora Title",
        author: "Biblora QA",
        subject: "Smoke test",
        keywords: "biblora,qa,pdf",
      });
      const doc = await openResult(result, 3);
      assert.equal(doc.getTitle(), "Updated Biblora Title");
      assert.equal(doc.getAuthor(), "Biblora QA");
    });

    await test("PDF structural optimization", async () => {
      await openResult(await studio.optimizePdf(fixture), 3);
    });

    await test("Images to PDF", async () => {
      const png = makeFile(makeOnePixelPng(), "one.png", "image/png");
      const jpgNamed = makeFile(makeOnePixelPng(), "two.png", "image/png");
      await openResult(await studio.imagesToPdf([png, jpgNamed]), 2);
      await assert.rejects(() => studio.imagesToPdf([]), /at least one/i);
    });

    await test("Text to multi-page PDF", async () => {
      const text = Array.from({ length: 1200 }, (_, index) => "Biblora sample line " + index).join("\n");
      const result = await studio.textToPdf(text, "Biblora text fixture");
      const doc = await openResult(result, result.pageCount);
      assert.ok(doc.getPageCount() > 1, "long text should create multiple pages");
      assert.equal(doc.getTitle(), "Biblora text fixture");
      const longWordResult = await studio.textToPdf("B".repeat(6000), "Long word fixture");
      const longWordDoc = await openResult(longWordResult, longWordResult.pageCount);
      assert.ok(longWordDoc.getPageCount() > 1, "a very long unbroken word should wrap across lines and pages");
    });

    await test("Interactive form inspect, fill and flatten", async () => {
      const doc = await PDFDocument.create();
      const page = doc.addPage([400, 500]);
      const form = doc.getForm();
      const text = form.createTextField("Full name");
      text.addToPage(page, { x: 30, y: 420, width: 200, height: 24 });
      const checkbox = form.createCheckBox("Accept terms");
      checkbox.addToPage(page, { x: 30, y: 370, width: 18, height: 18 });
      const dropdown = form.createDropdown("Country");
      dropdown.addOptions(["Bangladesh", "Canada"]);
      dropdown.addToPage(page, { x: 30, y: 320, width: 200, height: 24 });
      const formFile = makeFile(await doc.save(), "form.pdf");
      const fields = await studio.inspectPdfFormFields(formFile);
      assert.deepEqual(fields.map((item) => item.name).sort(), ["Accept terms", "Country", "Full name"]);
      const filled = await studio.fillPdfFormFields(formFile, JSON.stringify({
        "Full name": "Biblora Reader",
        "Accept terms": true,
        Country: "Bangladesh",
      }));
      const filledDoc = await openResult(filled, 1);
      assert.equal(filledDoc.getForm().getTextField("Full name").getText(), "Biblora Reader");
      assert.equal(filledDoc.getForm().getCheckBox("Accept terms").isChecked(), true);
      assert.equal(filledDoc.getForm().getDropdown("Country").getSelected()[0], "Bangladesh");
      await assert.rejects(
        () => studio.fillPdfFormFields(formFile, JSON.stringify({ "Full name": "No partial save", "Unknown field": "x" })),
        /No form changes were saved/i,
      );
      const flattened = await studio.flattenPdfForm(makeFile(filled.bytes, "filled.pdf"));
      const flatDoc = await openResult(flattened, 1);
      assert.equal(flatDoc.getForm().getFields().length, 0);
    });

    await test("Invalid file and corrupt export are rejected safely", async () => {
      const bad = makeFile("not a pdf", "bad.pdf");
      await assert.rejects(() => studio.getPdfPageCount(bad), /could not be opened/i);
      const nonPdf = makeFile("data", "not-pdf.txt", "text/plain");
      await assert.rejects(() => studio.getPdfPageCount(nonPdf), /not a PDF/i);
      await assert.rejects(() => studio.verifyPdfResult({ bytes: new Uint8Array([1, 2, 3]), pageCount: 1 }), /empty/i);
      await assert.rejects(() => studio.verifyPdfResult({ bytes: new Uint8Array([37, 80, 68, 70, 45, 49, 46, 55]), pageCount: 1 }), /could not be reopened/i);
    });

    await test("Page and output limits", async () => {
      const many = await PDFDocument.create();
      for (let i = 0; i < studio.PDF_STUDIO_LIMITS.maxPages + 1; i += 1) many.addPage([100, 100]);
      const largePagePdf = makeFile(await many.save(), "over-limit.pdf");
      await assert.rejects(() => studio.getPdfPageCount(largePagePdf), /500-page/i);
    });

    process.stdout.write("\nPDF Studio smoke tests: " + passed.length + " passed.\n");
  } finally {
    try { fs.unlinkSync(compiledPath); } catch {}
  }
}

main().catch((error) => {
  process.stderr.write("\nPDF Studio smoke tests FAILED after " + passed.length + " passed.\n");
  process.stderr.write((error && error.stack) || String(error));
  process.stderr.write("\n");
  process.exitCode = 1;
});
