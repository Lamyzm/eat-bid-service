/** @module 책임: 크롬 웹 스토어에 올리는 zip을 manifest `key` 없이 만든다(ADR 0079). 직접 설치용 zip과 번들·주소는 같고 `key`만 다르다. */
import { spawnSync } from "node:child_process";

const result = spawnSync("pnpm", ["exec", "wxt", "zip"], {
  stdio: "inherit",
  shell: process.platform === "win32",
  env: { ...process.env, EATBID_EXTENSION_FOR_STORE: "1" },
});
process.exit(result.status ?? 1);
