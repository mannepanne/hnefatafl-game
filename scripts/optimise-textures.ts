#!/usr/bin/env bun
// ABOUT: One-time script to optimise raw game-piece textures for browser delivery.
// ABOUT: Resizes 8 source PNGs to 1024×1024 POT with transparent padding; writes to public/textures/.

import sharp from "sharp";
import { mkdirSync, statSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..");
const SRC_BASE = join(ROOT, "SPECIFICATIONS/ORIGINAL_IDEA/Gamepieces");
const DST_BASE = join(ROOT, "public/textures");

const SIZE = 1024;

const SOURCES: Array<{ src: string; dst: string }> = [
  { src: "King-brutal/king-front.png", dst: "king/front.png" },
  { src: "King-brutal/king-back.png", dst: "king/back.png" },
  { src: "King-brutal/king-left.png", dst: "king/left.png" },
  { src: "King-brutal/king-right.png", dst: "king/right.png" },
  { src: "Soldier-one/warrior-front.png", dst: "warrior/front.png" },
  { src: "Soldier-one/warrior-back.png", dst: "warrior/back.png" },
  { src: "Soldier-one/warrior-left.png", dst: "warrior/left.png" },
  { src: "Soldier-one/warrior-right.png", dst: "warrior/right.png" },
];

async function optimise(src: string, dst: string): Promise<void> {
  const srcPath = join(SRC_BASE, src);
  const dstPath = join(DST_BASE, dst);

  mkdirSync(join(DST_BASE, dst.split("/")[0]), { recursive: true });

  await sharp(srcPath)
    .resize(SIZE, SIZE, {
      fit: "contain",
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png({ compressionLevel: 9, effort: 10 })
    .toFile(dstPath);

  const { size } = statSync(dstPath);
  console.log(`✓ ${dst} (${Math.round(size / 1024)} KB)`);
}

console.log(`Optimising ${SOURCES.length} textures → ${DST_BASE}`);
await Promise.all(SOURCES.map(({ src, dst }) => optimise(src, dst)));
console.log("Done.");
