/** @module 책임: e2e가 쓰는 확장 산출물을 가짜 Server·가짜 eaT 주소(127.0.0.1)로 빌드한다. 배포 zip 빌드와 주소만 다르다. */
import { spawnSync } from "node:child_process";

import { E2E_FAKE_EAT_ORIGIN, E2E_SITE_ORIGIN } from "../e2e/ports.mjs";

const result = spawnSync("pnpm", ["exec", "wxt", "build"], {
  stdio: "inherit",
  shell: process.platform === "win32",
  env: { ...process.env, EATBID_EXTENSION_SITE_ORIGIN: E2E_SITE_ORIGIN, EATBID_EXTENSION_TEST_EAT_ORIGIN: E2E_FAKE_EAT_ORIGIN },
});
process.exit(result.status ?? 1);
