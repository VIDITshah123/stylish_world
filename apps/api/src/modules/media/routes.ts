import fsSync from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { Errors } from "../../lib/errors.js";
import { requireAnyPermission } from "../auth/middleware.js";
import { processAndStoreImage } from "./storage.js";

function resolvePlaceholdersDir(): string {
  const candidates = [
    path.resolve(
      path.dirname(fileURLToPath(import.meta.url)),
      "../../../assets/placeholders",
    ),
    path.resolve(process.cwd(), "apps/api/assets/placeholders"),
    path.resolve(process.cwd(), "assets/placeholders"),
  ];
  for (const c of candidates) {
    if (fsSync.existsSync(c)) return c;
  }
  return candidates[0]!;
}

const placeholderAssetsDir = resolvePlaceholdersDir();

const PLACEHOLDER_LABELS: Record<string, { title: string; subtitle: string }> =
  {
    clothing: { title: "CLOTHING", subtitle: "European Flax Linen" },
    shoes: { title: "SHOES", subtitle: "Full-Grain Calfskin" },
    watches: { title: "WATCHES", subtitle: "Sapphire Automatic" },
    perfumes: { title: "PERFUMES", subtitle: "Eau de Parfum" },
    other: { title: "ACCESSORIES", subtitle: "Vegetable-Tanned Leather" },
    editorial: { title: "STYLISH WORLD", subtitle: "Quiet Permanence" },
    "shirt-1": { title: "SHIRT", subtitle: "Front View" },
    "shirt-2": { title: "SHIRT", subtitle: "Linen Weave" },
    "shoes-1": { title: "DERBY", subtitle: "3/4 Profile" },
    "shoes-2": { title: "DERBY", subtitle: "Side Profile" },
    "watch-1": { title: "NOIR 39", subtitle: "Dial Macro" },
    "watch-2": { title: "NOIR 39", subtitle: "Wrist View" },
    "perfume-1": { title: "CEDAR & RAIN", subtitle: "Eau de Parfum" },
    "perfume-2": { title: "CEDAR & RAIN", subtitle: "Boxed Edition" },
    "belt-1": { title: "BELT", subtitle: "Reversible Leather" },
    "polo-1": { title: "PIMA KNIT POLO", subtitle: "Fine-Gauge Cotton" },
    "trousers-1": { title: "GURKHA TROUSERS", subtitle: "European Linen" },
    "loafer-1": { title: "SUEDE LOAFER", subtitle: "Unlined Calfskin" },
    "sneaker-1": { title: "MINIMAL SNEAKER", subtitle: "Court Calfskin" },
    "field-watch-1": { title: "SOLSTICE 38", subtitle: "Field Automatic" },
    "chrono-watch-1": { title: "HERITAGE 40", subtitle: "Dual-Time Chrono" },
    "oud-perfume-1": { title: "VELVET ROSE & OUD", subtitle: "Eau de Parfum" },
    "vetiver-perfume-1": {
      title: "BERGAMOT VETIVER",
      subtitle: "Eau de Parfum",
    },
    "wallet-1": { title: "CARDHOLDER", subtitle: "Emerald Calfskin" },
    "sunglasses-1": { title: "OPTICAL FRAME", subtitle: "Japanese Acetate" },
  };

export async function registerMediaRoutes(app: FastifyInstance): Promise<void> {
  app.post(
    "/api/v1/admin/media/upload",
    {
      preHandler: requireAnyPermission([
        "catalog:write",
        "cms:write",
        "expenses:write",
      ]),
    },
    async (req, reply) => {
      const file = await req.file();
      if (!file) throw Errors.validation("No file uploaded");
      const buf = await file.toBuffer();
      const processed = await processAndStoreImage(buf, app.ctx.mediaStorage);
      return reply.code(201).send({ media: processed });
    },
  );

  app.get("/api/v1/media/files/:filename", async (req, reply) => {
    const { filename } = z
      .object({
        filename: z.string().regex(/^[a-f0-9]+-\d+\.(avif|webp|jpeg)$/),
      })
      .parse(req.params);

    const data = await app.ctx.mediaStorage.get(filename);
    if (!data) throw Errors.notFound("Media file not found");

    const ext = filename.split(".").pop();
    const mime =
      ext === "avif"
        ? "image/avif"
        : ext === "webp"
          ? "image/webp"
          : "image/jpeg";

    return reply
      .header("Content-Type", mime)
      .header("Cache-Control", "public, max-age=31536000, immutable")
      .header("X-Content-Type-Options", "nosniff")
      .send(data);
  });

  // Clean 4:5 editorial placeholder SVGs for seeded catalog before real photography is uploaded
  const escapeXml = (s: string) =>
    s
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  app.get("/api/v1/media/placeholder/:name", async (req, reply) => {
    const { name } = z
      .object({ name: z.string().regex(/^[a-z0-9-]+$/) })
      .parse(req.params);

    const webpPath = path.join(placeholderAssetsDir, `${name}.webp`);
    try {
      const imgBuf = await fs.readFile(webpPath);
      return reply
        .header("Content-Type", "image/webp")
        .header("Cache-Control", "public, max-age=86400")
        .header("X-Content-Type-Options", "nosniff")
        .send(imgBuf);
    } catch {
      // Fall back to editorial SVG if no raster asset exists for this name
    }

    const meta = PLACEHOLDER_LABELS[name] ?? {
      title: name.toUpperCase(),
      subtitle: "Stylish World",
    };
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1000" fill="none">
  <rect width="800" height="1000" fill="#F3EFE6"/>
  <rect x="48" y="48" width="704" height="904" stroke="#E3DDD1" stroke-width="1"/>
  <line x1="280" y1="500" x2="520" y2="500" stroke="#18241E" stroke-width="1"/>
  <text x="400" y="476" text-anchor="middle" fill="#18241E" font-family="Georgia, serif" font-size="34" letter-spacing="6">${escapeXml(meta.title)}</text>
  <text x="400" y="534" text-anchor="middle" fill="#645E55" font-family="system-ui, sans-serif" font-size="18" letter-spacing="2">${escapeXml(meta.subtitle)}</text>
</svg>`;
    return reply
      .header("Content-Type", "image/svg+xml; charset=utf-8")
      .header("Cache-Control", "public, max-age=86400")
      .send(svg);
  });
}
