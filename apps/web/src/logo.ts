/** Small enough to keep beside the restaurant's other details, sharp enough for the top of every screen. */
export interface Logo {
  src: string;
  /** Pale artwork with no background of its own: needs black behind it to be seen. */
  onBlack: boolean;
}
export class LogoProblem extends Error {}

const SIDE = 480;
const MAX_CHARS = 150_000;

type Pixels = { data: Uint8ClampedArray; width: number; height: number };

/** The part that isn't empty margin, and whether what's there is pale artwork on nothing. */
export function measure({ data, width, height }: Pixels): { x: number; y: number; w: number; h: number; onBlack: boolean } | null {
  const bg = [data[0]!, data[1]!, data[2]!, data[3]!];
  const clear = bg[3]! < 20;
  let [x0, y0, x1, y1, light, n] = [width, height, -1, -1, 0, 0];
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = (y * width + x) * 4;
    const [r, g, b, a] = [data[i]!, data[i + 1]!, data[i + 2]!, data[i + 3]!];
    const margin = clear ? a < 20 : Math.abs(r - bg[0]!) + Math.abs(g - bg[1]!) + Math.abs(b - bg[2]!) + Math.abs(a - bg[3]!) < 30;
    if (margin) continue;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    light += (r * 0.3 + g * 0.59 + b * 0.11) * (a / 255);
    n += a / 255;
  }
  if (!n) return null;
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, onBlack: clear && light / n > 200 };
}

export async function readLogo(file: File): Promise<Logo> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode().catch(() => { throw new LogoProblem("That file couldn't be opened. Use a PNG, JPG or SVG."); });
    // An SVG may not say how big it is.
    const [w, h] = [img.naturalWidth || SIDE, img.naturalHeight || SIDE];
    const draw = (sx: number, sy: number, sw: number, sh: number, side: number) => {
      const k = Math.min(side / sw, side / sh);
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(sw * k));
      c.height = Math.max(1, Math.round(sh * k));
      const g = c.getContext("2d", { willReadFrequently: true })!;
      g.imageSmoothingQuality = "high";
      g.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
      return { c, g };
    };
    const first = draw(0, 0, w, h, SIDE);
    const m = measure(first.g.getImageData(0, 0, first.c.width, first.c.height));
    if (!m) throw new LogoProblem("That picture looks blank. Try another file.");
    const k = w / first.c.width;
    for (const side of [SIDE, 320, 200]) {
      const { c } = draw(m.x * k, m.y * k, m.w * k, m.h * k, side);
      const webp = c.toDataURL("image/webp", 0.9);
      const src = webp.startsWith("data:image/webp") ? webp : c.toDataURL("image/png");
      if (src.length <= MAX_CHARS) return { src, onBlack: m.onBlack };
    }
    throw new LogoProblem("That picture is too detailed to use as a logo. Try a simpler file.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Only ever draw a picture we made ourselves. */
export const asLogo = (d: Record<string, unknown> | undefined): Logo | null =>
  typeof d?.["src"] === "string" && /^data:image\/(webp|png);base64,/.test(d["src"]) ? { src: d["src"], onBlack: d["onBlack"] === true } : null;
