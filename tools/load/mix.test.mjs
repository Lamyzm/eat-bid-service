import { test } from "node:test";
import assert from "node:assert/strict";

import { operationRates, population, screenRates, webScreens } from "./mix.mjs";

test("화면 비율의 합은 1이다", () => {
  const total = webScreens.reduce((sum, screen) => sum + screen.share, 0);
  assert.ok(Math.abs(total - 1) < 1e-9, `합 ${total}`);
});

test("동시 1,000명 모형은 문서의 평균 약 170 rps·몰림 약 350 rps와 같다(operation-budget.md 4절)", () => {
  const { web, extension } = screenRates();
  assert.ok(Math.abs(web - 800 / 30) < 1e-9);
  assert.ok(Math.abs(extension - 200 / 60) < 1e-9);
  const total = [...operationRates().values()].reduce((sum, rate) => sum + rate, 0);
  assert.ok(total > 165 && total < 175, `평균 ${total} rps`);
  assert.ok(total * population.burstFactor > 330 && total * population.burstFactor < 350, `몰림 ${total * population.burstFactor} rps`);
});
