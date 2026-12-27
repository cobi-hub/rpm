/** A square portrait, small enough to live in the person's own record. */
export async function readPhoto(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    if (!side) throw new Error("empty");
    const c = document.createElement("canvas");
    c.width = c.height = Math.min(320, side);
    const g = c.getContext("2d")!;
    g.imageSmoothingQuality = "high";
    // Faces sit in the upper part of a tall picture.
    g.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 3, side, side, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}
export const isPhoto = (s: unknown): s is string => typeof s === "string" && /^data:image\/jpeg;base64,/.test(s);
