import { degrees, PDFDocument, rgb, StandardFonts } from "pdf-lib";

export const PDF_STUDIO_LIMITS = {
  maxFileBytes: 50 * 1024 * 1024,
  maxCombinedBytes: 100 * 1024 * 1024,
  maxPages: 500,
} as const;

export type PdfResult = {
  bytes: Uint8Array;
  pageCount: number;
};

function assertPdfFile(file: File) {
  const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  if (!isPdf) throw new Error(file.name + " is not a PDF file.");
  if (file.size <= 0) throw new Error(file.name + " is empty.");
  if (file.size > PDF_STUDIO_LIMITS.maxFileBytes) {
    throw new Error(file.name + " is larger than the 50 MB local-processing limit.");
  }
}

function assertTotalBytes(files: File[]) {
  const total = files.reduce((sum, file) => sum + file.size, 0);
  if (total > PDF_STUDIO_LIMITS.maxCombinedBytes) {
    throw new Error("The selected files exceed the 100 MB combined local-processing limit.");
  }
}

export async function getPdfPageCount(file: File): Promise<number> {
  const document = await loadPdf(file);
  return document.getPageCount();
}

async function loadPdf(file: File) {
  assertPdfFile(file);
  let document: PDFDocument;
  try {
    document = await PDFDocument.load(await file.arrayBuffer(), {
      updateMetadata: false,
      ignoreEncryption: false,
    });
  } catch {
    throw new Error(
      file.name + " could not be opened. It may be damaged, unsupported, or password-protected. Password-protected PDFs are not processed by this Studio build.",
    );
  }
  const pageCount = document.getPageCount();
  if (pageCount < 1) throw new Error(file.name + " contains no pages.");
  if (pageCount > PDF_STUDIO_LIMITS.maxPages) {
    throw new Error(file.name + " exceeds the 500-page local-processing limit.");
  }
  return document;
}

/** Parse one-based page numbers and ranges, e.g. "1-3, 5, 8-9". */
export function parsePageSelection(expression: string, totalPages: number): number[] {
  const value = expression.trim().toLowerCase();
  if (!Number.isInteger(totalPages) || totalPages < 1) throw new Error("This PDF has no pages.");
  if (!value || value === "all") return Array.from({ length: totalPages }, (_, index) => index);
  if (!/^[0-9]+(?:\s*-\s*[0-9]+)?(?:\s*,\s*[0-9]+(?:\s*-\s*[0-9]+)?)*$/.test(value)) {
    throw new Error("Use page numbers such as 1, 3-5, 8.");
  }

  const selected: number[] = [];
  const seen = new Set<number>();
  for (const part of value.split(",")) {
    const [startText, endText] = part.split("-").map((item) => item.trim());
    const start = Number(startText);
    const end = endText === undefined ? start : Number(endText);
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end < start || end > totalPages) {
      throw new Error("Page ranges must be between 1 and " + totalPages + ".");
    }
    for (let page = start; page <= end; page += 1) {
      if (seen.has(page)) throw new Error("Do not repeat a page number in the selection.");
      seen.add(page);
      selected.push(page - 1);
    }
  }
  return selected;
}

function safeName(value: string) {
  return value.replace(/\.pdf$/i, "").replace(/[^a-z0-9-_]+/gi, "-").replace(/^-+|-+$/g, "").slice(0, 70) || "biblora-document";
}

async function saveDocument(document: PDFDocument): Promise<PdfResult> {
  if (document.getPageCount() < 1) throw new Error("A PDF must contain at least one page.");
  if (document.getPageCount() > PDF_STUDIO_LIMITS.maxPages) {
    throw new Error("The result exceeds the 500-page local-processing limit.");
  }
  const bytes = await document.save({ useObjectStreams: true, objectsPerTick: 50 });
  return { bytes, pageCount: document.getPageCount() };
}

export async function mergePdfs(files: File[]): Promise<PdfResult> {
  if (files.length < 2) throw new Error("Choose at least two PDF files to merge.");
  if (files.length > 20) throw new Error("Merge up to 20 PDFs at a time.");
  assertTotalBytes(files);
  const output = await PDFDocument.create();
  for (const file of files) {
    const source = await loadPdf(file);
    const count = output.getPageCount() + source.getPageCount();
    if (count > PDF_STUDIO_LIMITS.maxPages) throw new Error("The merged PDF would exceed 500 pages.");
    const pages = await output.copyPages(source, source.getPageIndices());
    pages.forEach((page) => output.addPage(page));
  }
  output.setCreator("Biblora PDF Studio");
  return saveDocument(output);
}

export async function extractPages(file: File, selection: string): Promise<PdfResult> {
  const source = await loadPdf(file);
  const indices = parsePageSelection(selection, source.getPageCount());
  if (indices.length === 0) throw new Error("Select at least one page.");
  const output = await PDFDocument.create();
  const pages = await output.copyPages(source, indices);
  pages.forEach((page) => output.addPage(page));
  output.setTitle(safeName(file.name) + " - extracted pages");
  output.setCreator("Biblora PDF Studio");
  return saveDocument(output);
}

export async function deletePages(file: File, selection: string): Promise<PdfResult> {
  const source = await loadPdf(file);
  const removed = new Set(parsePageSelection(selection, source.getPageCount()));
  if (removed.size >= source.getPageCount()) throw new Error("A PDF cannot be empty. Keep at least one page.");
  const keep = source.getPageIndices().filter((index) => !removed.has(index));
  const output = await PDFDocument.create();
  const pages = await output.copyPages(source, keep);
  pages.forEach((page) => output.addPage(page));
  output.setTitle(safeName(file.name) + " - pages organized");
  output.setCreator("Biblora PDF Studio");
  return saveDocument(output);
}

/** The order must include every page exactly once, using one-based numbers. */
export async function reorderPages(file: File, orderExpression: string): Promise<PdfResult> {
  const source = await loadPdf(file);
  const indices = parsePageSelection(orderExpression, source.getPageCount());
  const expected = source.getPageCount();
  if (indices.length !== expected || new Set(indices).size !== expected) {
    throw new Error("To reorder pages, list every page exactly once. Example: 2, 1, 3.");
  }
  const output = await PDFDocument.create();
  const pages = await output.copyPages(source, indices);
  pages.forEach((page) => output.addPage(page));
  output.setTitle(safeName(file.name) + " - reordered pages");
  output.setCreator("Biblora PDF Studio");
  return saveDocument(output);
}

export async function rotatePages(file: File, selection: string, amount: 90 | 180 | 270): Promise<PdfResult> {
  const document = await loadPdf(file);
  const indices = parsePageSelection(selection, document.getPageCount());
  const selected = new Set(indices);
  document.getPages().forEach((page, index) => {
    if (!selected.has(index)) return;
    const current = page.getRotation().angle;
    page.setRotation(degrees(((current + amount) % 360 + 360) % 360));
  });
  document.setCreator("Biblora PDF Studio");
  return saveDocument(document);
}

export async function addWatermark(file: File, text: string, selection: string): Promise<PdfResult> {
  const document = await loadPdf(file);
  const value = text.trim();
  if (!value || value.length > 80) throw new Error("Enter a watermark between 1 and 80 characters.");
  const indices = parsePageSelection(selection, document.getPageCount());
  const selected = new Set(indices);
  const font = await document.embedFont(StandardFonts.HelveticaBold);
  document.getPages().forEach((page, index) => {
    if (!selected.has(index)) return;
    const { width, height } = page.getSize();
    const size = Math.min(44, Math.max(20, Math.round(width / 14)));
    const textWidth = font.widthOfTextAtSize(value, size);
    page.drawText(value, {
      x: Math.max(20, (width - textWidth) / 2),
      y: height / 2,
      size,
      font,
      color: rgb(0.45, 0.48, 0.54),
      opacity: 0.22,
      rotate: degrees(35),
    });
  });
  document.setCreator("Biblora PDF Studio");
  return saveDocument(document);
}

export async function addTextNote(file: File, text: string, selection: string): Promise<PdfResult> {
  const document = await loadPdf(file);
  const value = text.trim();
  if (!value || value.length > 300) throw new Error("Enter a note between 1 and 300 characters.");
  const indices = parsePageSelection(selection, document.getPageCount());
  const selected = new Set(indices);
  const font = await document.embedFont(StandardFonts.Helvetica);
  const fontSize = 12;
  const lines = value.split(/\r?\n/).slice(0, 8);
  document.getPages().forEach((page, index) => {
    if (!selected.has(index)) return;
    const { height } = page.getSize();
    lines.forEach((line, lineIndex) => {
      page.drawText(line.slice(0, 140), {
        x: 36,
        y: height - 44 - lineIndex * 16,
        size: fontSize,
        font,
        color: rgb(0.1, 0.25, 0.45),
      });
    });
  });
  document.setCreator("Biblora PDF Studio");
  return saveDocument(document);
}

/**
 * Structure optimization uses PDF object streams. It does not recompress embedded
 * scans or photographs, so the output may be similar in size or occasionally larger.
 */
export async function optimizePdf(file: File): Promise<PdfResult> {
  const document = await loadPdf(file);
  document.setCreator("Biblora PDF Studio");
  return saveDocument(document);
}

export async function imagesToPdf(files: File[]): Promise<PdfResult> {
  if (files.length < 1) throw new Error("Choose at least one JPG or PNG image.");
  if (files.length > 100) throw new Error("Add up to 100 images at a time.");
  const total = files.reduce((sum, file) => sum + file.size, 0);
  if (total > PDF_STUDIO_LIMITS.maxCombinedBytes) throw new Error("The selected images exceed the 100 MB combined limit.");
  const document = await PDFDocument.create();
  for (const file of files) {
    if (file.size <= 0) throw new Error(file.name + " is empty.");
    const type = file.type.toLowerCase();
    let image;
    try {
      const bytes = await file.arrayBuffer();
      if (type === "image/jpeg" || /\.jpe?g$/i.test(file.name)) {
        image = await document.embedJpg(bytes);
      } else if (type === "image/png" || /\.png$/i.test(file.name)) {
        image = await document.embedPng(bytes);
      } else {
        throw new Error(file.name + " is not a JPG or PNG image.");
      }
    } catch (error) {
      if (error instanceof Error && error.message.includes("not a JPG or PNG")) throw error;
      throw new Error("Could not add " + file.name + ". Use a valid JPG or PNG image.");
    }
    const pageSize: [number, number] = [595.28, 841.89];
    const page = document.addPage(pageSize);
    const maxWidth = pageSize[0] - 72;
    const maxHeight = pageSize[1] - 72;
    const dimensions = image.scaleToFit(maxWidth, maxHeight);
    page.drawImage(image, {
      x: (pageSize[0] - dimensions.width) / 2,
      y: (pageSize[1] - dimensions.height) / 2,
      width: dimensions.width,
      height: dimensions.height,
    });
  }
  document.setTitle("Created with Biblora PDF Studio");
  document.setCreator("Biblora PDF Studio");
  return saveDocument(document);
}

export async function textToPdf(text: string, title: string): Promise<PdfResult> {
  const value = text.replace(/\r/g, "").trim();
  if (!value) throw new Error("Enter some text to create a PDF.");
  if (value.length > 100_000) throw new Error("Text documents are limited to 100,000 characters in this workspace.");
  const document = await PDFDocument.create();
  const font = await document.embedFont(StandardFonts.Helvetica);
  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const margin = 48;
  const fontSize = 11;
  const lineHeight = 16;
  const maxWidth = pageWidth - margin * 2;
  let page = document.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;
  const paragraphs = value.split("\n");
  for (const paragraph of paragraphs) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    let line = "";
    const lines: string[] = [];
    for (const word of words) {
      const candidate = line ? line + " " + word : word;
      if (font.widthOfTextAtSize(candidate, fontSize) > maxWidth && line) {
        lines.push(line);
        line = word;
      } else {
        line = candidate;
      }
    }
    if (line) lines.push(line);
    if (lines.length === 0) lines.push("");
    for (const item of lines) {
      if (y < margin) {
        if (document.getPageCount() >= PDF_STUDIO_LIMITS.maxPages) {
          throw new Error("The text is too long for the 500-page limit.");
        }
        page = document.addPage([pageWidth, pageHeight]);
        y = pageHeight - margin;
      }
      page.drawText(item.slice(0, 500), { x: margin, y, size: fontSize, font, color: rgb(0.12, 0.14, 0.18) });
      y -= lineHeight;
    }
    y -= lineHeight / 2;
  }
  const safeTitle = title.trim().slice(0, 120) || "Biblora document";
  document.setTitle(safeTitle);
  document.setCreator("Biblora PDF Studio");
  return saveDocument(document);
}

export function suggestedOutputName(inputName: string, suffix: string) {
  return safeName(inputName) + "-" + suffix + ".pdf";
}


export async function addPageNumbers(
  file: File,
  position: "bottom-center" | "bottom-right" | "top-right",
  startAt: number,
): Promise<PdfResult> {
  if (!Number.isInteger(startAt) || startAt < 1 || startAt > 999999) {
    throw new Error("Starting page number must be between 1 and 999999.");
  }
  const document = await loadPdf(file);
  const font = await document.embedFont(StandardFonts.Helvetica);
  document.getPages().forEach((page, index) => {
    const { width, height } = page.getSize();
    const label = String(startAt + index);
    const size = 10;
    const textWidth = font.widthOfTextAtSize(label, size);
    const x = position === "bottom-center" ? (width - textWidth) / 2
      : position === "bottom-right" ? width - textWidth - 32 : width - textWidth - 32;
    const y = position === "top-right" ? height - 28 : 24;
    page.drawText(label, { x, y, size, font, color: rgb(0.22, 0.25, 0.32) });
  });
  document.setCreator("Biblora PDF Studio");
  return saveDocument(document);
}

export async function highlightPages(
  file: File,
  selection: string,
  color: "yellow" | "blue" | "green",
): Promise<PdfResult> {
  const document = await loadPdf(file);
  const selected = new Set(parsePageSelection(selection, document.getPageCount()));
  const shades = {
    yellow: rgb(1, 0.88, 0.12),
    blue: rgb(0.25, 0.65, 1),
    green: rgb(0.25, 0.85, 0.5),
  };
  document.getPages().forEach((page, index) => {
    if (!selected.has(index)) return;
    const { width, height } = page.getSize();
    page.drawRectangle({
      x: 34, y: height * 0.48, width: Math.max(40, width - 68), height: 18,
      color: shades[color], opacity: 0.22, borderWidth: 0,
    });
  });
  document.setCreator("Biblora PDF Studio");
  return saveDocument(document);
}

export async function updatePdfMetadata(
  file: File,
  metadata: { title: string; author: string; subject: string; keywords: string },
): Promise<PdfResult> {
  const document = await loadPdf(file);
  document.setTitle(metadata.title.trim().slice(0, 200) || "");
  document.setAuthor(metadata.author.trim().slice(0, 120) || "");
  document.setSubject(metadata.subject.trim().slice(0, 300) || "");
  document.setKeywords(metadata.keywords.split(",").map((item) => item.trim()).filter(Boolean).slice(0, 30));
  document.setCreator("Biblora PDF Studio");
  return saveDocument(document);
}


/** Duplicate selected pages in their entered order. */
export async function duplicatePages(file: File, selection: string): Promise<PdfResult> {
  const source = await loadPdf(file);
  const indices = parsePageSelection(selection, source.getPageCount());
  if (!indices.length) throw new Error("Select at least one page to duplicate.");
  if (source.getPageCount() + indices.length > PDF_STUDIO_LIMITS.maxPages) {
    throw new Error("Duplicating these pages would exceed the 500-page limit.");
  }
  const output = await PDFDocument.create();
  const sequence = [...source.getPageIndices(), ...indices];
  const pages = await output.copyPages(source, sequence);
  pages.forEach((page) => output.addPage(page));
  output.setTitle(safeName(file.name) + " - duplicated pages");
  output.setCreator("Biblora PDF Studio");
  return saveDocument(output);
}

/** Crop selected pages inward by margins measured in PDF points (72 points = 1 inch). */
export async function cropPages(
  file: File,
  selection: string,
  margins: { top: number; right: number; bottom: number; left: number },
): Promise<PdfResult> {
  const document = await loadPdf(file);
  const indices = new Set(parsePageSelection(selection, document.getPageCount()));
  for (const [name, value] of Object.entries(margins)) {
    if (!Number.isFinite(value) || value < 0 || value > 2000) {
      throw new Error("Crop margins must be between 0 and 2000 points.");
    }
  }
  document.getPages().forEach((page, index) => {
    if (!indices.has(index)) return;
    const { width, height } = page.getSize();
    const nextWidth = width - margins.left - margins.right;
    const nextHeight = height - margins.top - margins.bottom;
    if (nextWidth < 36 || nextHeight < 36) {
      throw new Error("Crop margins leave too little printable area on page " + (index + 1) + ".");
    }
    page.setCropBox(margins.left, margins.bottom, nextWidth, nextHeight);
  });
  document.setCreator("Biblora PDF Studio");
  return saveDocument(document);
}


export async function reversePages(file: File): Promise<PdfResult> {
  const source = await loadPdf(file);
  const indices = source.getPageIndices().reverse();
  const output = await PDFDocument.create();
  const pages = await output.copyPages(source, indices);
  pages.forEach((page) => output.addPage(page));
  output.setTitle(safeName(file.name) + " - reversed");
  output.setCreator("Biblora PDF Studio");
  return saveDocument(output);
}

export async function inspectPdfFormFields(file: File): Promise<Array<{ name: string; type: string }>> {
  const document = await loadPdf(file);
  const fields = document.getForm().getFields();
  return fields.map((field) => ({ name: field.getName(), type: field.constructor.name }));
}

export async function fillPdfFormFields(file: File, valuesJson: string): Promise<PdfResult> {
  const values: unknown = JSON.parse(valuesJson);
  if (!values || typeof values !== "object" || Array.isArray(values)) {
    throw new Error("Form values must be a JSON object with field names and values.");
  }
  const document = await loadPdf(file);
  const form = document.getForm();
  const entries = Object.entries(values as Record<string, unknown>);
  if (!entries.length) throw new Error("Enter at least one form field value.");
  const fields = new Map(form.getFields().map((field) => [field.getName(), field]));
  let updated = 0;
  const missing: string[] = [];
  for (const [name, value] of entries) {
    const field = fields.get(name);
    if (!field) { missing.push(name); continue; }
    const target = field as unknown as {
      setText?: (value: string) => void;
      check?: () => void;
      uncheck?: () => void;
      select?: (value: string) => void;
    };
    if (typeof target.setText === "function" && typeof value === "string") {
      target.setText(value); updated += 1;
    } else if (typeof target.check === "function" && typeof target.uncheck === "function" && typeof value === "boolean") {
      if (value) target.check(); else target.uncheck();
      updated += 1;
    } else if (typeof target.select === "function" && typeof value === "string") {
      target.select(value); updated += 1;
    } else {
      missing.push(name + " (unsupported value type)");
    }
  }
  if (!updated) throw new Error("No fields were updated. Check field names and value types.");
  form.updateFieldAppearances();
  document.setCreator("Biblora PDF Studio");
  return saveDocument(document);
}

export async function flattenPdfForm(file: File): Promise<PdfResult> {
  const document = await loadPdf(file);
  const form = document.getForm();
  if (!form.getFields().length) throw new Error("This PDF contains no interactive form fields to flatten.");
  form.flatten();
  document.setCreator("Biblora PDF Studio");
  return saveDocument(document);
}

export async function addImageStamp(
  file: File,
  imageFile: File,
  selection: string,
  placement: { x: number; y: number; width: number; height: number },
): Promise<PdfResult> {
  if (imageFile.size <= 0 || imageFile.size > 15 * 1024 * 1024) {
    throw new Error("The stamp image must be between 1 byte and 15 MB.");
  }
  const values = Object.values(placement);
  if (values.some((value) => !Number.isFinite(value) || value < 0 || value > 100) || placement.width === 0 || placement.height === 0 ||
      placement.x + placement.width > 100 || placement.y + placement.height > 100) {
    throw new Error("Stamp position and size must fit inside the page (0–100%).");
  }
  const document = await loadPdf(file);
  let image;
  try {
    const bytes = await imageFile.arrayBuffer();
    if (imageFile.type === "image/png" || /\\.png$/i.test(imageFile.name)) image = await document.embedPng(bytes);
    else if (imageFile.type === "image/jpeg" || /\\.jpe?g$/i.test(imageFile.name)) image = await document.embedJpg(bytes);
    else throw new Error("Use a PNG or JPG stamp image.");
  } catch (error) {
    if (error instanceof Error && error.message === "Use a PNG or JPG stamp image.") throw error;
    throw new Error("The stamp image could not be decoded. Please use a valid PNG or JPG.");
  }
  const selected = new Set(parsePageSelection(selection, document.getPageCount()));
  document.getPages().forEach((page, index) => {
    if (!selected.has(index)) return;
    const { width, height } = page.getSize();
    const boxWidth = width * placement.width / 100;
    const boxHeight = height * placement.height / 100;
    const fit = image.scaleToFit(boxWidth, boxHeight);
    const x = width * placement.x / 100 + (boxWidth - fit.width) / 2;
    const y = height - height * placement.y / 100 - boxHeight + (boxHeight - fit.height) / 2;
    page.drawImage(image, { x, y, width: fit.width, height: fit.height });
  });
  document.setCreator("Biblora PDF Studio");
  return saveDocument(document);
}


function pdfColor(hex: string) {
  const value = hex.trim().replace(/^#/, "");
  if (!/^[0-9a-f]{6}$/i.test(value)) throw new Error("Choose a valid six-digit colour.");
  return rgb(parseInt(value.slice(0, 2), 16) / 255, parseInt(value.slice(2, 4), 16) / 255, parseInt(value.slice(4, 6), 16) / 255);
}

type PercentageBox = { x: number; y: number; width: number; height: number };

function validateBox(box: PercentageBox) {
  const values = [box.x, box.y, box.width, box.height];
  if (values.some((value) => !Number.isFinite(value) || value < 0 || value > 100) ||
      box.width <= 0 || box.height <= 0 || box.x + box.width > 100 || box.y + box.height > 100) {
    throw new Error("The annotation box must fit inside the page (0–100%).");
  }
}

export async function addShapeOverlay(
  file: File,
  selection: string,
  shape: "rectangle" | "ellipse" | "line" | "underline" | "strike",
  box: PercentageBox,
  colorHex: string,
  strokeWidth: number,
  fillOpacity: number,
): Promise<PdfResult> {
  validateBox(box);
  if (!Number.isFinite(strokeWidth) || strokeWidth < 0.5 || strokeWidth > 20) throw new Error("Stroke width must be between 0.5 and 20 points.");
  if (!Number.isFinite(fillOpacity) || fillOpacity < 0 || fillOpacity > 0.8) throw new Error("Fill opacity must be between 0 and 0.8.");
  const document = await loadPdf(file);
  const selected = new Set(parsePageSelection(selection, document.getPageCount()));
  const color = pdfColor(colorHex);
  document.getPages().forEach((page, index) => {
    if (!selected.has(index)) return;
    const { width, height } = page.getSize();
    const x = width * box.x / 100;
    const top = height * box.y / 100;
    const w = width * box.width / 100;
    const h = height * box.height / 100;
    const y = height - top - h;
    if (shape === "rectangle") {
      page.drawRectangle({ x, y, width: w, height: h, borderColor: color, borderWidth: strokeWidth, color, opacity: fillOpacity, borderOpacity: 1 });
    } else if (shape === "ellipse") {
      page.drawEllipse({ x: x + w / 2, y: y + h / 2, xScale: w / 2, yScale: h / 2, borderColor: color, borderWidth: strokeWidth, color, opacity: fillOpacity, borderOpacity: 1 });
    } else if (shape === "line") {
      page.drawLine({ start: { x, y }, end: { x: x + w, y: y + h }, thickness: strokeWidth, color });
    } else {
      const lineY = shape === "underline" ? y : y + h / 2;
      page.drawLine({ start: { x, y: lineY }, end: { x: x + w, y: lineY }, thickness: strokeWidth, color });
    }
  });
  document.setCreator("Biblora PDF Studio");
  return saveDocument(document);
}

export async function addTextBox(
  file: File,
  text: string,
  selection: string,
  placement: { x: number; y: number; width: number },
  fontSize: number,
  colorHex: string,
): Promise<PdfResult> {
  const content = text.trim();
  if (!content || content.length > 2000) throw new Error("Enter text between 1 and 2000 characters.");
  if ([placement.x, placement.y, placement.width].some((value) => !Number.isFinite(value) || value < 0 || value > 100) ||
      placement.width <= 0 || placement.x + placement.width > 100 || placement.y >= 100) {
    throw new Error("The text box position and width must fit inside the page.");
  }
  if (!Number.isFinite(fontSize) || fontSize < 6 || fontSize > 48) throw new Error("Font size must be between 6 and 48 points.");
  const document = await loadPdf(file);
  const selected = new Set(parsePageSelection(selection, document.getPageCount()));
  const font = await document.embedFont(StandardFonts.Helvetica);
  const color = pdfColor(colorHex);
  document.getPages().forEach((page, index) => {
    if (!selected.has(index)) return;
    const { width, height } = page.getSize();
    const x = width * placement.x / 100;
    const maxWidth = width * placement.width / 100;
    let y = height - height * placement.y / 100 - fontSize;
    const lineHeight = fontSize * 1.35;
    const lines: string[] = [];
    for (const paragraph of content.split(/\\r?\\n/)) {
      const words = paragraph.split(/\\s+/).filter(Boolean);
      let line = "";
      for (const word of words) {
        const candidate = line ? line + " " + word : word;
        if (line && font.widthOfTextAtSize(candidate, fontSize) > maxWidth) {
          lines.push(line); line = word;
        } else line = candidate;
      }
      if (line) lines.push(line);
      if (!words.length) lines.push("");
    }
    for (const line of lines) {
      if (y < 18) throw new Error("The text box is too tall for page " + (index + 1) + ".");
      page.drawText(line, { x, y, size: fontSize, font, color });
      y -= lineHeight;
    }
  });
  document.setCreator("Biblora PDF Studio");
  return saveDocument(document);
}
