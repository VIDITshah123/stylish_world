import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { getStore } from "@netlify/blobs";
import sharp from "sharp";
import { Errors } from "../../lib/errors.js";

export interface ProcessedImageResult {
  hash: string;
  baseUrl: string;
  width: number;
  height: number;
  lqipDataUrl: string;
  variants: Array<{
    width: number;
    format: "avif" | "webp" | "jpeg";
    url: string;
  }>;
}

export interface MediaStorage {
  put(key: string, data: Buffer): Promise<void>;
  get(key: string): Promise<Buffer | null>;
}

export class LocalDiskStorage implements MediaStorage {
  constructor(private readonly rootDir: string) {}

  private resolveSafe(key: string): string {
    const clean = key.replace(/^\/+/, "").replace(/\.\./g, "");
    const full = path.resolve(this.rootDir, clean);
    if (!full.startsWith(path.resolve(this.rootDir))) {
      throw Errors.forbidden("Invalid media path");
    }
    return full;
  }

  async put(key: string, data: Buffer): Promise<void> {
    const target = this.resolveSafe(key);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, data);
  }

  async get(key: string): Promise<Buffer | null> {
    const target = this.resolveSafe(key);
    try {
      return await fs.readFile(target);
    } catch {
      return null;
    }
  }
}

export class NetlifyBlobsStorage implements MediaStorage {
  constructor(private readonly storeName = "stylish-world-media") {}

  async put(key: string, data: Buffer): Promise<void> {
    const store = getStore(this.storeName);
    const ab = new Uint8Array(data).buffer;
    await store.set(key, ab);
  }

  async get(key: string): Promise<Buffer | null> {
    const store = getStore(this.storeName);
    const data = await store.get(key, { type: "arrayBuffer" });
    return data ? Buffer.from(data) : null;
  }
}

const RESPONSIVE_WIDTHS = [320, 640, 960, 1440] as const;

export async function processAndStoreImage(
  buffer: Buffer,
  storage: MediaStorage,
): Promise<ProcessedImageResult> {
  if (buffer.length === 0 || buffer.length > 10 * 1024 * 1024) {
    throw Errors.validation("Image file must be between 1 byte and 10 MB");
  }

  let metadata: sharp.Metadata;
  try {
    metadata = await sharp(buffer).metadata();
  } catch {
    throw Errors.validation("Unsupported or corrupt image file");
  }

  if (
    !metadata.format ||
    !["jpeg", "png", "webp", "avif", "tiff"].includes(metadata.format)
  ) {
    throw Errors.validation("Only JPEG, PNG, WebP, or AVIF images are allowed");
  }

  const width = metadata.width ?? 0;
  const height = metadata.height ?? 0;
  if (width < 100 || height < 100 || width > 8000 || height > 8000) {
    throw Errors.validation(
      "Image dimensions must be between 100×100 and 8000×8000 px",
    );
  }

  const hash = crypto
    .createHash("sha256")
    .update(buffer)
    .digest("hex")
    .slice(0, 24);
  const variants: ProcessedImageResult["variants"] = [];

  for (const w of RESPONSIVE_WIDTHS) {
    const targetW = Math.min(w, width);
    const pipeline = sharp(buffer)
      .rotate()
      .resize({ width: targetW, withoutEnlargement: true });

    const [avifBuf, webpBuf, jpegBuf] = await Promise.all([
      pipeline.clone().avif({ quality: 55 }).toBuffer(),
      pipeline.clone().webp({ quality: 80 }).toBuffer(),
      pipeline.clone().jpeg({ quality: 84, mozjpeg: true }).toBuffer(),
    ]);

    await Promise.all([
      storage.put(`${hash}-${w}.avif`, avifBuf),
      storage.put(`${hash}-${w}.webp`, webpBuf),
      storage.put(`${hash}-${w}.jpeg`, jpegBuf),
    ]);

    variants.push(
      {
        width: w,
        format: "avif",
        url: `/api/v1/media/files/${hash}-${w}.avif`,
      },
      {
        width: w,
        format: "webp",
        url: `/api/v1/media/files/${hash}-${w}.webp`,
      },
      {
        width: w,
        format: "jpeg",
        url: `/api/v1/media/files/${hash}-${w}.jpeg`,
      },
    );
  }

  const lqipBuf = await sharp(buffer)
    .rotate()
    .resize(20)
    .webp({ quality: 40 })
    .toBuffer();
  const lqipDataUrl = `data:image/webp;base64,${lqipBuf.toString("base64")}`;

  return {
    hash,
    baseUrl: `/api/v1/media/files/${hash}-960.webp`,
    width,
    height,
    lqipDataUrl,
    variants,
  };
}
