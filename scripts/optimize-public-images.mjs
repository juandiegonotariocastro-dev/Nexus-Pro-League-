import sharp from "sharp";
import { readFile, writeFile, stat } from "node:fs/promises";

const assets = [
  { path: "nexus-perf-brand-crest.webp", width: 192, quality: 88 },
  { path: "nexus-perf-relampago-night.webp", width: 512, quality: 88 },
  { path: "nexus-perf-relampago-midnight.webp", width: 512, quality: 88 },
];

for (const asset of assets) {
  const before = await stat(asset.path);
  const input = await readFile(asset.path);
  const output = await sharp(input, { failOn: "error" })
    .resize({ width: asset.width, height: asset.width, fit: "inside", withoutEnlargement: true })
    .webp({ quality: asset.quality, effort: 6, smartSubsample: true })
    .toBuffer();
  if (output.length >= input.length) {
    console.log(`Keeping ${asset.path}: optimized output was not smaller (${input.length} bytes).`);
    continue;
  }
  await writeFile(asset.path, output);
  console.log(`${asset.path}: ${before.size} -> ${output.length} bytes (${Math.round((1-output.length/before.size)*100)}% smaller)`);
}
