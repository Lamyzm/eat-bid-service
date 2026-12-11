import assert from "node:assert/strict";
import test from "node:test";

import { inspectDecisionDocs, LEDGER } from "./check-decision-docs.mjs";

const ledger = [
  "# 사장님 결정 장부",
  "",
  "### OD-20261211-1 — 등록한 사업장은 모두 값을 받는다",
  "- 날짜: 2026-12-11",
  "- 영역: 값",
  '- 원문: "…"',
  "- 한 줄: 등록 사업장은 모두 받는다.",
  "- 반영: ADR 0118",
  "- 상태: 유효",
  "",
].join("\n");

const rules = [
  "# 값 지금 규칙",
  "",
  "1.1 등록 사업장은 모두 값을 받는다. [OD-20261211-1 · ADR 0118]",
  "    시각: infra/base/workflows/learned-pick-values.yaml",
  "",
].join("\n");

const newAdr = (extra = "") =>
  `# 0120 — 새 결정\n\n- Status: Accepted\n- Date: 2026-12-12\n- Supersedes: 없음\n- Area: 값\n${extra}\n## Decision\n`;

function sources(extra = {}) {
  return new Map(
    Object.entries({
      [LEDGER]: ledger,
      "docs/rules/value.md": rules,
      "docs/adr/0118-every-registered-business-gets-its-own-value.md": "# 0118\n\n- Status: Accepted\n",
      ...extra,
    }),
  );
}

test("근거 꼬리표와 코드 위치를 갖춘 지금 규칙과 꼴을 갖춘 장부는 통과한다", () => {
  assert.deepEqual(inspectDecisionDocs({ sources: sources() }), []);
});

test("지금 규칙에 시각이나 cron을 베끼면 코드 위치를 적으라고 막는다", () => {
  const page = `${rules}2.1 저녁에 계산한다(17:10). [ADR 0118]\n2.2 예약은 \`54 7-22 * * *\`다. [ADR 0118]\n`;
  const messages = inspectDecisionDocs({ sources: sources({ "docs/rules/value.md": page }) }).map((v) => v.message);

  assert.equal(messages.filter((message) => /시각·cron/u.test(message)).length, 2);
});

test("근거 꼬리표가 없거나 없는 장부 번호·ADR을 가리키는 규칙 줄을 막는다", () => {
  const page = `${rules}1.2 꼬리표 없는 규칙.\n1.3 없는 번호. [OD-20991231-9]\n1.4 없는 ADR. [ADR 0999]\n`;
  const messages = inspectDecisionDocs({ sources: sources({ "docs/rules/value.md": page }) }).map((v) => v.message);

  assert.equal(messages.length, 3);
});

test("장부 항목에 칸이 빠지거나 번호가 겹치면 막는다", () => {
  const broken = `${ledger}### OD-20261211-1 — 같은 번호\n- 날짜: 2026-12-11\n`;
  const messages = inspectDecisionDocs({ sources: sources({ [LEDGER]: broken }) }).map((v) => v.message);

  assert.ok(messages.some((message) => /두 번/u.test(message)));
  assert.ok(messages.some((message) => /칸이 없습니다/u.test(message)));
});

test("고친 ADR 머리말이 부분 대체를 선언하면 막는다", () => {
  const file = "docs/adr/0093-x.md";
  const source = "# 0093\n\n- Status: Accepted\n- Date: 2026-12-10\n- Supersedes: 0089 결정 4만 대체\n";
  const violations = inspectDecisionDocs({ sources: sources({ [file]: source }), changedPaths: [file] });

  assert.match(violations[0].message, /부분 대체/u);
});

test("새 ADR은 영역이 있어야 하고, 영역의 지금 규칙을 같은 변경에서 고쳐야 한다", () => {
  const file = "docs/adr/0120-new.md";
  const withoutArea = inspectDecisionDocs({
    sources: sources({ [file]: newAdr().replace("- Area: 값\n", "") }),
    changedPaths: [file],
  });
  assert.match(withoutArea[0].message, /Area/u);

  const alone = inspectDecisionDocs({ sources: sources({ [file]: newAdr() }), changedPaths: [file] });
  assert.match(alone[0].message, /docs\/rules\/value\.md/u);

  const together = inspectDecisionDocs({
    sources: sources({ [file]: newAdr() }),
    changedPaths: [file, "docs/rules/value.md"],
  });
  assert.deepEqual(together, []);
});

test("새 ADR이 길이 상한을 넘으면 막는다", () => {
  const file = "docs/adr/0120-new.md";
  const long = newAdr("\n".repeat(200));
  const violations = inspectDecisionDocs({
    sources: sources({ [file]: long }),
    changedPaths: [file, "docs/rules/value.md"],
  });

  assert.ok(violations.some((violation) => /줄 이하/u.test(violation.message)));
});

test("결정 문서와 코드를 한 변경에 섞으면 막고, 결정 문서만 바꾸면 통과한다", () => {
  const mixed = inspectDecisionDocs({ sources: sources(), changedPaths: ["docs/rules/value.md", "apps/server/src/a.ts"] });
  assert.match(mixed[0].message, /섞지 않습니다/u);

  assert.deepEqual(inspectDecisionDocs({ sources: sources(), changedPaths: ["docs/rules/value.md", "docs/README.md"] }), []);
});

test("내려진 기록(Superseded·Deprecated)은 머리말의 옛 부분 대체 문장을 그대로 둘 수 있다", () => {
  const file = "docs/adr/0093-x.md";
  const source = "# 0093\n\n- Status: Deprecated\n- Date: 2026-12-10\n- Superseded-in-part-by: 0118 결정 1만 대체\n";

  assert.deepEqual(inspectDecisionDocs({ sources: sources({ [file]: source }), changedPaths: [file] }), []);
});
