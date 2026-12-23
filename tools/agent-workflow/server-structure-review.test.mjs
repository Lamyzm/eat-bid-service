import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { serverStructureGate as gate } from "./server-structure-review.mjs";

// 칸을 채우는 규칙(리뷰어·회차·지적마다 처리)은 화면 게이트와 같은 판정기라 structure-review.test.mjs가 시험한다. 여기서는 서버 게이트가
// 무엇을 보고 무엇을 묻는지만 본다.
const READER = "apps/server/src/modules/procurement/auction-item-cells/infrastructure/drizzle/drizzle-auction-item-cells-reader.ts";
const DATAPLANE = "apps/dataplane/src/eatbid/loading/project.py";

const FILLED = {
  리뷰어: "새 서브에이전트(구현 세션과 다른 문맥)",
  회차: "1",
  "폴더를 지울 때 고칠 바깥 파일": "통과 — auction-item-cells 1곳(procurement.module.ts)",
  "요청 하나를 따라 읽는 길": "통과 — controller, use case, adapter 셋",
  "이름과 반환의 약속": "통과",
  "바뀌는 까닭": "고침 — 표시 글을 SQL에서 뺌",
  "함께 쓰는 코드의 자리": "해당 없음 — 함께 쓰는 코드를 안 건드림",
  "port의 값": "통과",
  "읽은 것": "eatbid-vertical-slice, ext-toss-frontend-fundamentals(FF-C1·FF-K1)",
};

function filledBody(overrides = {}) {
  const lines = Object.entries({ ...FILLED, ...overrides }).map(([label, value]) => `- ${label}: ${value}`);
  return ["Closes #1", "", gate.heading, "", ...lines, "", "### 지적과 처리", "", "지적 없음", "", "## 위험과 unknown"].join("\n");
}

/** `git diff -U0 --no-renames`가 내는 꼴로 파일 하나의 diff를 만든다. */
function fileDiff(path, added, { created = false, removed = [] } = {}) {
  return [
    `diff --git a/${path} b/${path}`,
    ...(created ? ["new file mode 100644"] : []),
    created ? "--- /dev/null" : `--- a/${path}`,
    `+++ b/${path}`,
    "@@ -10 +10 @@",
    ...removed.map((line) => `-${line}`),
    ...added.map((line) => `+${line}`),
  ].join("\n");
}

const ONE_LINE = ["Closes #1", "", gate.heading, "", "- 구조 변경: 없음 — 조건 하나만 고침"].join("\n");

test("대상은 서버와 dataplane의 운영 코드이고 시험·시험용 서버·생성 코드·다른 앱은 빠진다", () => {
  for (const path of [READER, DATAPLANE, "apps/server/src/main.ts", "apps/server/src/platform/database/database.module.ts"]) {
    assert.equal(gate.isReviewedPath(path), true, path);
  }
  for (const path of [
    READER.replace(".ts", ".test.ts"),
    "apps/server/src/testing/read-plan/plan-scenarios.ts",
    "apps/dataplane/src/eatbid/generated/ingestion.py",
    "apps/dataplane/tests/test_project.py",
    "apps/server/tools/check-architecture.ts",
    "apps/web/src/app/(workspace)/today/page.tsx",
    "packages/contracts/src/api/v1/auctions.ts",
  ]) {
    assert.equal(gate.isReviewedPath(path), false, path);
  }
});

test("서버 운영 파일을 바꿨는데 서버 구조 리뷰 절이 없으면 막고, 화면만 바꾼 PR은 보지 않는다", () => {
  const verdict = gate.judge({ changedPaths: [READER], body: "Closes #1" });
  assert.equal(verdict.ok, false);
  assert.match(gate.describe(verdict), /서버 구조 리뷰.*PULL_REQUEST_TEMPLATE/su);

  assert.equal(gate.judge({ changedPaths: ["apps/web/src/app/layout.tsx"], body: "" }).applies, false);
});

test("여섯 칸을 채우면 통과하고, 비운 템플릿은 칸마다 무엇이 비었는지 알려 준다", () => {
  assert.equal(gate.labels.length, 6);
  assert.deepEqual(gate.judge({ changedPaths: [READER], body: filledBody() }).problems, []);

  const template = readFileSync(new URL("../../.github/PULL_REQUEST_TEMPLATE.md", import.meta.url), "utf8");
  const joined = gate.judge({ changedPaths: [READER], body: template }).problems.join("\n");
  for (const label of [...Object.keys(FILLED), "지적과 처리"]) assert.equal(joined.includes(label), true, label);
});

test("칸 이름은 스킬의 여섯 칸과 글자까지 같다", () => {
  const skill = readFileSync(new URL("../../.agents/skills/eatbid-vertical-slice/SKILL.md", import.meta.url), "utf8");
  for (const label of gate.labels) assert.equal(skill.includes(`| ${label} |`), true, label);
});

test("dataplane만 바꾼 PR은 바깥 파일 칸을 해당 없음으로 적는다", () => {
  const body = filledBody({ "폴더를 지울 때 고칠 바깥 파일": "해당 없음 — 단계 패키지" });
  assert.deepEqual(gate.judge({ changedPaths: [DATAPLANE], body }).problems, []);

  const uncounted = gate.judge({ changedPaths: [READER], body: filledBody({ "폴더를 지울 때 고칠 바깥 파일": "통과 — 적음" }) });
  assert.match(uncounted.problems.join("\n"), /check-server-boundaries\.mjs --folders/u);
});

test("SQL과 함수 본문만 바꾼 PR은 구조 변경 없음 한 줄로 통과한다", () => {
  for (const [name, path, added, removed] of [
    ["SQL 조건", READER, ["      where attempt.closes_at >= ${openedFrom}", "        and item.quantity is not null"], ["      where attempt.closes_at > ${openedFrom}"]],
    ["상수 값", READER, ["const PAGE_SIZE = 50;"], ["const PAGE_SIZE = 20;"]],
    ["주석", READER, ["  // import 순서는 그대로 둔다", "   * class 이름을 바꾸지 않는다"], []],
    ["Python 본문", DATAPLANE, ["    if not rows:", "        return Projection(rows=[])", "    # def 이름을 바꾸지 않는다"], []],
  ]) {
    assert.deepEqual(gate.judge({ changedPaths: [path], body: ONE_LINE, diff: fileDiff(path, added, { removed }) }).problems, [], name);
  }
});

test("한 줄로 적었는데 새 파일·import·함수·port·주입이 바뀌었으면 그 파일을 짚어 막는다", () => {
  for (const [name, path, added, options] of [
    ["새 파일", READER, ["const a = 1;"], { created: true }],
    ["import", READER, ["import { DATABASE } from '../../../../../platform/database/database.tokens';"]],
    ["함수", READER, ["export function toCells(rows: readonly Row[]): Cells {"]],
    ["method", READER, ["  private async readAreas(noticeId: bigint): Promise<readonly Area[]> {"]],
    ["port", READER, ["  readonly find: (noticeId: bigint) => Effect.Effect<Cells, ReadFailed>;"]],
    ["주입", READER, ["    private readonly reader: AuctionItemCellsReader,"]],
    ["한 줄 생성자의 주입", READER, ["  constructor(private readonly reader: AuctionItemCellsReader, private readonly clock: Clock) {}"]],
    ["장식자 붙은 주입", READER, ["    @Inject(CLOCK) private readonly clock: Clock,"]],
    ["provider", READER, ["      provide: AUCTION_ITEM_CELLS_READER,"]],
    ["Python 함수", DATAPLANE, ["def project_items(rows: Sequence[Row]) -> Projection:"]],
    ["Python class", DATAPLANE, ["class ItemProjector:"]],
    ["Python import", DATAPLANE, ["from eatbid.domain.items import Item"]],
  ]) {
    const verdict = gate.judge({ changedPaths: [path], body: ONE_LINE, diff: fileDiff(path, added, options) });
    assert.equal(verdict.ok, false, name);
    assert.equal(verdict.problems.join("\n").includes(path), true, name);
  }
});
