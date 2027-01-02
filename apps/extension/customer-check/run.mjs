/**
 * @module 책임: 고객 화면 점검(`pnpm check:customer`)의 차례를 소유한다. 체험 계정으로 로그인한 시험 크롬을 열고, 사이트와 확장을 보고, 센 결과를 저장소 밖에 적는다.
 * `--keep-open`이면 AI가 이어서 눌러 볼 수 있게 크롬을 열어 둔다(`drive.mjs`).
 */
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";

import { startLocalServer } from "../e2e/local-server.mjs";
import { TRIAL_FAKE_EAT_ORIGIN, TRIAL_FAKE_EAT_PORT } from "../e2e/ports.mjs";
import { openTrialBench } from "../e2e/trial-bench.mjs";
import { PRODUCTION_SITE_ORIGIN } from "../e2e/walled-browser.mjs";
import { buildWithFakeEat } from "../scripts/fake-eat-build.mjs";
import { checkCustomer } from "./check.mjs";
import { holdOpen } from "./hold-open.mjs";
import { renderReport } from "./report.mjs";
import { newResultDirectory } from "./result-directory.mjs";
import { requestTrialCookies } from "./trial-cookies.mjs";

const VIEWPORT = { width: 1440, height: 900 };
const USAGE = "pnpm check:customer -- --business 900-00-10023 [--business …] --area <지역> --item <품목> [--pairs 8] [--keep-open]";

function readArguments() {
  const { values } = parseArgs({
    args: process.argv.slice(2).filter((argument) => argument !== "--"),
    options: {
      business: { type: "string", multiple: true, default: [] },
      area: { type: "string", multiple: true, default: [] },
      item: { type: "string", multiple: true, default: [] },
      pairs: { type: "string", default: "8" },
      "keep-open": { type: "boolean", default: false },
    },
  });
  const pairs = Number(values.pairs);
  if (values.business.length === 0 || values.area.length === 0 || values.item.length === 0 || !Number.isSafeInteger(pairs) || pairs < 1) throw new Error(`이렇게 부르세요: ${USAGE}`);
  return { businessNumbers: values.business, areas: values.area, items: values.item, pairs, keepOpen: values["keep-open"] };
}

async function run() {
  const { keepOpen, ...request } = readArguments();
  const extensionDirectory = buildWithFakeEat({ siteOrigin: PRODUCTION_SITE_ORIGIN, eatOrigin: TRIAL_FAKE_EAT_ORIGIN, output: "chrome-mv3-trial" });
  const stopEat = await startLocalServer("fake-eat/serve.mjs", { origin: TRIAL_FAKE_EAT_ORIGIN, env: { EATBID_FAKE_EAT_PORT: TRIAL_FAKE_EAT_PORT, EATBID_EXTENSION_DIR: extensionDirectory } });
  try {
    const bench = await openTrialBench({ siteOrigin: PRODUCTION_SITE_ORIGIN, fakeEatOrigin: TRIAL_FAKE_EAT_ORIGIN, extensionDirectory, requestCookies: requestTrialCookies, viewport: VIEWPORT });
    try {
      const { directory, startedAt } = await newResultDirectory();
      const result = await checkCustomer(bench, { ...request, siteOrigin: PRODUCTION_SITE_ORIGIN, directory });
      await writeFile(path.join(directory, "result.json"), `${JSON.stringify({ startedAt, ...result }, null, 2)}\n`);
      await writeFile(path.join(directory, "report.md"), renderReport({ startedAt, ...result }));
      console.log(`확인할 것 ${result.problems.length}가지. 결과: ${path.join(directory, "report.md")}`);
      if (keepOpen) await holdOpen(bench, { directory, siteOrigin: PRODUCTION_SITE_ORIGIN, notice: result.noticeToOpen });
    } finally {
      await bench.close();
    }
  } finally {
    stopEat();
  }
}

await run().catch((error) => {
  console.error(`점검하지 못했습니다: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
