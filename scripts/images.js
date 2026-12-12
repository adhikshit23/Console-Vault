// Rebuild optimized storefront assets from the original catalog URLs.
import sharp from "sharp";
import sources from "./sources.json" with { type: "json" };
import { mkdir } from "node:fs/promises";
await mkdir("public/products", { recursive: true });
const files = Object.entries(sources);
async function worker() {
  while (files.length) {
    const [id, url] = files.pop();
    const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
    if (!response.ok) throw Error(url + " " + response.status);
    const data = sharp(await response.arrayBuffer());
    const { width, height, hasAlpha } = await data.metadata();
    console.log(id, width, height, hasAlpha);
    await data
      .resize({ width: 560, withoutEnlargement: true })
      .webp({ quality: 84 })
      .toFile("public/products/" + id + ".webp");
  }
}
await Promise.all(Array.from({ length: 4 }, worker));
