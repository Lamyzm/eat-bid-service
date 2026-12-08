/**
 * @module 책임: 확장 아이콘 원본(art/icon.svg)에서 manifest가 쓰는 PNG(public/icon/16·32·48·128)를 만든다. PNG를 손으로 고치지 않고
 * 원본을 고친 뒤 이 스크립트로 다시 만든다.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "@playwright/test";

import { ICON_SIZES } from "./icon-sizes.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE = readFileSync(path.join(ROOT, "art/icon.svg"), "utf8");
const OUTPUT = path.join(ROOT, "public/icon");

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  mkdirSync(OUTPUT, { recursive: true });
  for (const { size, artwork } of ICON_SIZES) {
    const inset = (size - artwork) / 2;
    const svg = SOURCE.replace(/width="96" height="96"/u, `width="${artwork}" height="${artwork}"`);
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(
      `<body style="margin:0;background:transparent"><div style="position:absolute;left:${inset}px;top:${inset}px;width:${artwork}px;height:${artwork}px;display:flex">${svg}</div></body>`,
    );
    const png = await page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
    writeFileSync(path.join(OUTPUT, `${size}.png`), png);
    console.log(`public/icon/${size}.png`);
  }
} finally {
  await browser.close();
}
