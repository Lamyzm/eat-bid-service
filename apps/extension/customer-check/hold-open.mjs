/**
 * @module 책임: 점검이 끝난 시험대를 AI가 이어서 눌러 볼 수 있게 열어 둔다. 사이트, 가짜 eaT, 확장 패널을 탭으로 세우고 Playwright 명령줄이 붙을 이름을 단다.
 *
 * 이 프로세스가 세션을 계속 새로 받는다. `drive.mjs stop`이 표지를 남기거나 정한 시간이 지나면 끝낸다.
 */
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { promisify } from "node:util";

import { clearOpen, markOpen } from "./result-directory.mjs";

/** Playwright 명령줄이 이 크롬을 찾는 이름이다. 점검은 한 번에 하나만 열려 한 이름을 쓴다(`result-directory.mjs`의 `open.json`). */
const SESSION = "eatbid-customer-check";
const STOP_MARK = ".stop";
const LONGEST_MILLISECONDS = 2 * 60 * 60_000;
const TICK_MILLISECONDS = 2_000;

const CLI = createRequire(import.meta.url).resolve("@playwright/test/cli");

/** Playwright 명령줄은 쓴 폴더에 화면 기록을 남긴다. 공고와 업체 이름이 들어 있어 결과 폴더에서만 부른다. */
export const playwrightCli = (directory, ...command) => promisify(execFile)(process.execPath, [CLI, "cli", ...command], { cwd: directory, windowsHide: true, maxBuffer: 32 * 1024 * 1024 });
export const driveArguments = (command) => [`-s=${SESSION}`, ...command];
export const stopMarkIn = (directory) => path.join(directory, STOP_MARK);

/**
 * @param {Awaited<ReturnType<typeof import("../e2e/trial-bench.mjs").openTrialBench>>} bench
 * @param {{ directory: string, siteOrigin: string, notice: { firmName: string, businessNumber: string, bidNo: string, baseAmount: string } | null }} input `notice`는 가짜 eaT에 띄울 공고다.
 */
export async function holdOpen(bench, { directory, siteOrigin, notice }) {
  if (notice !== null) await bench.openNotice(notice);
  const site = await bench.context.newPage();
  await site.goto(`${siteOrigin}/home`);
  const browser = bench.context.browser();
  if (browser === null) throw new Error("시험 크롬에 이름을 달 수 없습니다");
  await browser.bind(SESSION);
  try {
    await playwrightCli(directory, "attach", SESSION, `--session=${SESSION}`);
    await markOpen(directory);
    console.log("크롬을 열어 두었습니다. `pnpm check:customer:drive -- snapshot`으로 보고, 끝나면 `pnpm check:customer:drive -- stop`을 부르세요.");
    const until = performance.now() + LONGEST_MILLISECONDS;
    while (!existsSync(stopMarkIn(directory)) && performance.now() < until) {
      await bench.keepSignedIn();
      await wait(TICK_MILLISECONDS);
    }
  } finally {
    await clearOpen();
    await playwrightCli(directory, ...driveArguments(["detach"])).catch(() => undefined);
  }
}
