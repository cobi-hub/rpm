import readXlsxFile from "read-excel-file/browser";
import type { Claude } from "./claude.js";

/** What we got out of a file: a table when it is one, otherwise text or pictures for Claude to read. */
export interface FileContent {
  rows: string[][] | null;
  text: string;
  images: Blob[];
}
export class UnreadableFile extends Error {}

export const ACCEPT = ".csv,.tsv,.txt,.xlsx,.pdf,image/jpeg,image/png,image/webp";
const MAX_BYTES = 15 * 1024 * 1024;

export function parseTable(text: string): string[][] {
  const first = text.split(/\r?\n/).find((l) => l.trim()) ?? "";
  const sep = first.includes("\t") ? "\t" : first.includes(";") && !first.includes(",") ? ";" : ",";
  const rows: string[][] = [[]];
  let cell = "";
  let quoted = false;
  const end = () => {
    rows.at(-1)!.push(cell.trim());
    cell = "";
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && !cell.trim()) { quoted = true; cell = ""; }
    else if (c === sep) end();
    else if (c === "\n") { end(); rows.push([]); }
    else if (c !== "\r" && c !== "\uFEFF") cell += c;
  }
  end();
  return rows.filter((r) => r.some(Boolean));
}

interface PdfPage {
  getTextContent(): Promise<{ items: { str?: string; hasEOL?: boolean }[] }>;
  getViewport(o: { scale: number }): { width: number; height: number };
  render(o: { canvasContext: CanvasRenderingContext2D; viewport: unknown }): { promise: Promise<void> };
}
interface PdfJs {
  GlobalWorkerOptions: { workerSrc: string };
  getDocument(o: object): { promise: Promise<{ numPages: number; getPage(n: number): Promise<PdfPage> }> };
}
const PDFJS = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/";
let pdfjs: Promise<PdfJs> | null = null;
/** Loaded only when someone picks a PDF. */
function loadPdf(): Promise<PdfJs> {
  pdfjs ??= new Promise<PdfJs>((ok, fail) => {
    const s = document.createElement("script");
    s.src = `${PDFJS}pdf.min.js`;
    s.onload = () => {
      const lib = (window as unknown as { pdfjsLib: PdfJs }).pdfjsLib;
      lib.GlobalWorkerOptions.workerSrc = `${PDFJS}pdf.worker.min.js`;
      ok(lib);
    };
    s.onerror = () => {
      pdfjs = null;
      fail(new UnreadableFile("The PDF reader didn't load. Check your connection, or use a photo of the page."));
    };
    document.head.append(s);
  });
  return pdfjs;
}

async function readPdf(file: File, maxImages: number): Promise<FileContent> {
  const lib = await loadPdf();
  const doc = await lib.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false }).promise;
  let text = "";
  for (let n = 1; n <= Math.min(doc.numPages, 20); n++) {
    const { items } = await (await doc.getPage(n)).getTextContent();
    text += items.map((i) => (i.str ?? "") + (i.hasEOL ? "\n" : " ")).join("") + "\n";
  }
  if (text.replace(/\s/g, "").length > 80) return { rows: null, text, images: [] };
  // A scan has no text in it, so look at the pages instead.
  const images: Blob[] = [];
  for (let n = 1; n <= Math.min(doc.numPages, maxImages, 4); n++) {
    const page = await doc.getPage(n);
    const viewport = page.getViewport({ scale: 1.8 });
    const canvas = Object.assign(document.createElement("canvas"), { width: viewport.width, height: viewport.height });
    await page.render({ canvasContext: canvas.getContext("2d")!, viewport }).promise;
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
    if (blob) images.push(blob);
  }
  return { rows: null, text: "", images };
}

export async function readFile(file: File, claude: Claude | null): Promise<FileContent> {
  if (file.size > MAX_BYTES) throw new UnreadableFile("That file is over 15 MB. Try a smaller one.");
  const name = file.name.toLowerCase();
  try {
    if (name.endsWith(".xlsx")) {
      const sheets = (await readXlsxFile(file)) as unknown;
      // Newer versions return every sheet, older ones only the first.
      const list = Array.isArray(sheets) && sheets[0] && typeof sheets[0] === "object" && "data" in (sheets[0] as object) ? (sheets as { data: unknown[][] }[]).map((s) => s.data) : [sheets as unknown[][]];
      const rows = list.flat().map((r) => r.map((c) => (c == null ? "" : String(c).trim()))).filter((r) => r.some(Boolean));
      return { rows, text: rows.map((r) => r.join("\t")).join("\n"), images: [] };
    }
    if (name.endsWith(".pdf")) {
      const pdf = await readPdf(file, claude?.images ?? 0);
      if (!pdf.text && !pdf.images.length) throw new UnreadableFile("That PDF is a scan, and pictures can't be read here. Try a spreadsheet instead.");
      return pdf;
    }
    if (file.type.startsWith("image/")) {
      if (!claude?.images) throw new UnreadableFile("Pictures can't be read here. Try a spreadsheet or a PDF.");
      return { rows: null, text: "", images: [file] };
    }
    if (name.endsWith(".xls") || name.endsWith(".doc") || name.endsWith(".docx")) throw new UnreadableFile("Save that file as .xlsx, .csv or PDF first, then try again.");
    const text = await file.text();
    return { rows: parseTable(text), text, images: [] };
  } catch (e) {
    if (e instanceof UnreadableFile) throw e;
    throw new UnreadableFile("That file couldn't be opened. Try a .csv, .xlsx, PDF or photo.");
  }
}
