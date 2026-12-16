export const STICKER_CATEGORY_NAME = "mejor sticker";

export function normalizeCategoryName(name: string) {
  return name
    .trim()
    .toLocaleLowerCase("es")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");
}

export function isStickerCategory(category: { name: string } | null | undefined) {
  if (!category?.name) return false;
  const normalized = normalizeCategoryName(category.name).replace(/[^a-z0-9 ]/g, "").trim();
  return normalized === STICKER_CATEGORY_NAME || normalized.includes(STICKER_CATEGORY_NAME);
}

export const STICKER_ACCEPT = "image/*,.webp,.gif";
export const STICKER_ALLOWED_IMAGE_MIMES = new Set([
  "image/webp",
  "image/gif",
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/pjpeg",
  "image/apng",
  "image/avif",
  "image/bmp",
  "image/x-icon",
  "image/vnd.microsoft.icon",
  "image/heic",
  "image/heif",
]);

export type SniffedImage = {
  mime: string;
  ext: string;
  animated?: boolean;
};

function ascii(bytes: Uint8Array, start: number, length: number) {
  return String.fromCharCode(...bytes.slice(start, start + length));
}

export function sniffImage(bytes: Uint8Array): SniffedImage | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mime: "image/jpeg", ext: "jpg" };
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    // APNG: presence of "acTL" chunk somewhere in file indicates animation.
    let animated = false;
    const text = ascii(bytes, 0, Math.min(bytes.length, 4096));
    if (text.includes("acTL")) animated = true;
    return { mime: "image/png", ext: "png", animated };
  }
  if (bytes.length >= 6) {
    const header = ascii(bytes, 0, 6);
    if (header === "GIF87a" || header === "GIF89a") {
      return { mime: "image/gif", ext: "gif", animated: true };
    }
  }
  if (bytes.length >= 12 && ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP") {
    const animated = hasWebpAnimation(bytes);
    return { mime: "image/webp", ext: "webp", animated };
  }
  if (bytes.length >= 2 && ascii(bytes, 0, 2) === "BM") {
    return { mime: "image/bmp", ext: "bmp" };
  }
  if (bytes.length >= 12 && ascii(bytes, 4, 4) === "ftyp") {
    const brand = ascii(bytes, 8, 4);
    if (["avif", "avis"].includes(brand)) return { mime: "image/avif", ext: "avif" };
    if (["heic", "heix", "hevc", "hevx", "mif1", "msf1"].includes(brand)) {
      return { mime: "image/heic", ext: "heic" };
    }
  }
  if (
    bytes.length >= 4 &&
    ((bytes[0] === 0x00 && bytes[1] === 0x00 && bytes[2] === 0x01 && bytes[3] === 0x00) ||
      (bytes[0] === 0x00 && bytes[1] === 0x00 && bytes[2] === 0x02 && bytes[3] === 0x00))
  ) {
    return { mime: "image/x-icon", ext: "ico" };
  }
  return null;
}

function hasWebpAnimation(bytes: Uint8Array) {
  // Walk RIFF chunks: offset 12 onward: 4cc + uint32le size + payload (+ pad)
  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const chunkType = ascii(bytes, offset, 4);
    const size =
      bytes[offset + 4] |
      (bytes[offset + 5] << 8) |
      (bytes[offset + 6] << 16) |
      (bytes[offset + 7] << 24);
    const payloadStart = offset + 8;
    if (chunkType === "ANIM") return true;
    if (chunkType === "ANMF") return true; // animation frame implies animated
    if (chunkType === "VP8X" && payloadStart < bytes.length) {
      // VP8X feature flags byte: bit 1 (0x02) = animation flag
      const flags = bytes[payloadStart];
      if ((flags & 0x02) === 0x02) return true;
    }
    if (size < 0) break;
    const chunkTotal = 8 + size + (size % 2);
    if (chunkTotal <= 0) break;
    offset += chunkTotal;
  }
  // Fallback: search tokens in header area
  const head = ascii(bytes, 0, Math.min(bytes.length, 256));
  return head.includes("ANIM") || head.includes("ANMF");
}

export async function validateStickerImageFile(file: File) {
  const buffer = new Uint8Array(await file.arrayBuffer());
  const sniffed = sniffImage(buffer);
  const name = (file.name || "").toLowerCase();
  const ext = name.includes(".") ? name.split(".").pop() || "" : "";

  if (!sniffed) {
    return { ok: false as const, error: "El archivo debe ser una imagen válida (incluye WebP estático/animado o GIF)." };
  }

  // Accept any real image format; this preserves existing allowed formats while ensuring real type.
  // Also explicitly allow webp/gif (requested).
  const mimeOk = sniffed.mime.startsWith("image/");
  if (!mimeOk) {
    return { ok: false as const, error: "El archivo debe ser una imagen." };
  }

  // If browser provided a MIME, it must not contradict a clearly different non-image type.
  // (We don't reject on mismatch like image/png vs image/jpeg; sniffed wins.)
  void ext;
  return { ok: true as const, sniffed, buffer };
}

export function stickerFileName(originalName: string, sniffed: SniffedImage | null) {
  const safeBase = (originalName || "sticker")
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/\s+/g, "-")
    .replace(/\.+/g, ".")
    .replace(/^\.-+/, "")
    .slice(0, 120) || "sticker";

  // If name already has a known image extension, keep it. Otherwise append sniffed ext.
  const lower = safeBase.toLowerCase();
  const hasExt = /\.(webp|gif|png|jpe?g|apng|avif|bmp|ico|heic|heif)$/.test(lower);
  if (hasExt || !sniffed) return safeBase;
  return `${safeBase}.${sniffed.ext}`;
}
