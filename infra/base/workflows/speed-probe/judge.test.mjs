import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { addRecheck, addRound, EMPTY_HISTORY, isHistory, median, nextWork, roundTable } from "./judge.mjs";

const steady = (milliseconds) => Array.from({ length: 7 }, () => milliseconds);
const home = (milliseconds, extra = {}) => ({
  screen: "home",
  label: "홈",
  kind: "first",
  milliseconds,
  warmupMilliseconds: 2_400,
  rows: 40,
  slowestReads: [{ path: "/api/v1/me/home", milliseconds: 420 }],
  ...extra,
});
const round = (build, ...measures) => ({ build, measuredAt: "2027-01-02T03:37:00.000Z", measures, unmeasured: [] });
const noSample = { screen: "auction", label: "공고 상세", reason: "no-sample" };

/** 같은 값으로 `count`회를 채운 기록이다. */
function recorded(count, milliseconds = 1_000, extra = {}) {
  let history = EMPTY_HISTORY;
  for (let index = 0; index < count; index += 1)
    history = addRound(history, round(`build-${index}`, home(steady(milliseconds), extra)));
  return history;
}
const lastMeasure = (history) => history.rounds.at(-1).measures[0];

test("중앙값은 짝수 개여도 가운데 두 값으로 낸다", () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([1, 2, 3, 10]), 3);
});

test("앞선 회차가 다섯이 안 되면 비교하지 않는다", () => {
  const history = addRound(recorded(4), round("new", home(steady(2_900))));
  assert.equal(lastMeasure(history).verdict, "no-baseline");
  assert.equal(lastMeasure(history).baselineMilliseconds, null);
  assert.equal(lastMeasure(history).previousMedianMilliseconds, 1_000);
});

test("기준은 앞선 다섯 회차의 중앙값이라 직전 회차 하나가 우연히 빨라도 느려진 것으로 보지 않는다", () => {
  const lucky = addRound(recorded(5), round("lucky", home(steady(500))));
  const history = addRound(lucky, round("new", home(steady(1_000))));
  assert.equal(lastMeasure(history).baselineMilliseconds, 1_000);
  assert.equal(lastMeasure(history).verdict, "steady");
});

test("30%를 넘지 않았거나 일곱 번 가운데 다섯 번만 느리면 의심하지 않는다", () => {
  for (const milliseconds of [steady(1_300), [900, 900, 1_400, 1_400, 1_400, 1_400, 1_400]])
    assert.equal(lastMeasure(addRound(recorded(10), round("new", home(milliseconds)))).verdict, "steady");
});

test("비율로는 크게 느려졌어도 차이가 300ms를 넘지 않으면 의심하지 않는다", () => {
  assert.equal(lastMeasure(addRound(recorded(10, 400), round("new", home(steady(700))))).verdict, "steady");
  assert.equal(lastMeasure(addRound(recorded(10, 400), round("new", home(steady(701))))).verdict, "suspect");
});

test("한 번 느린 것은 의심으로만 적고, 다음 회차에 그 화면만 다시 재서 또 느릴 때만 느려진 것으로 정한다", () => {
  const work = home(steady(900), { screen: "work", label: "넣을 공고" });
  let history = EMPTY_HISTORY;
  for (let index = 0; index < 10; index += 1) history = addRound(history, round(`build-${index}`, home(steady(1_000)), work));
  history = addRound(history, round("new", home(steady(1_800)), work));
  assert.deepEqual(history.rounds.at(-1).measures.map(({ verdict }) => verdict), ["suspect", "steady"]);
  assert.deepEqual(nextWork(history, "new"), { kind: "recheck", screens: ["home"] });

  const again = addRecheck(history, [home(steady(1_700))]);
  assert.equal(lastMeasure(again).verdict, "slow");
  assert.deepEqual(lastMeasure(again).reasons, ["slower"]);
  assert.equal(lastMeasure(again).recheck.medianMilliseconds, 1_700);
  assert.deepEqual(nextWork(again, "new"), { kind: "none" });

  const recovered = addRecheck(history, [home(steady(1_050))]);
  assert.equal(lastMeasure(recovered).verdict, "steady");
  assert.deepEqual(nextWork(recovered, "new"), { kind: "none" });
});

/** 느린 버전 `count`개를 이어서 배포한 기록이다. `isRechecked`가 아니면 다시 재기 전에 다음 버전이 나온 것이다. */
function slowedDown(count, isRechecked) {
  let history = recorded(10);
  for (let index = 0; index < count; index += 1) {
    history = addRound(history, round(`slow-${index}`, home(steady(2_000))));
    if (isRechecked) history = addRecheck(history, [home(steady(2_000))]);
  }
  return history;
}

test("느려진 버전과 느린지 아직 모르는 버전은 기준에 넣지 않아, 느린 채로 버전이 이어져도 풀리지 않는다", () => {
  for (const [isRechecked, verdict] of [[true, "slow"], [false, "suspect"]]) {
    const { measures } = slowedDown(8, isRechecked).rounds.at(-1);
    assert.equal(measures[0].baselineMilliseconds, 1_000);
    assert.equal(measures[0].verdict, verdict);
  }
});

test("느려진 채로 열여섯 버전이 지나면 비교할 기준이 없어지고, 다섯 버전을 더 재면 지금 속도가 기준이 된다", () => {
  assert.equal(lastMeasure(slowedDown(16, true)).verdict, "slow");
  for (const count of [17, 21]) assert.equal(lastMeasure(slowedDown(count, true)).verdict, "no-baseline");
  assert.equal(lastMeasure(slowedDown(22, true)).baselineMilliseconds, 2_000);
});

test("앞선 버전보다 느려지지 않고 예산만 넘긴 버전은 기준에 넣는다", () => {
  assert.equal(lastMeasure(recorded(8, 3_200)).baselineMilliseconds, 3_200);
});

test("다시 잰 화면에 보이는 줄 수가 처음과 30% 넘게 다르면 다시 잰 값으로 정하지 않고 재지 못했다고 적는다", () => {
  const history = addRound(recorded(10), round("new", home(steady(1_800))));
  for (const [milliseconds, rows] of [[1_000, 20], [2_500, 90]]) {
    const other = addRecheck(history, [home(steady(milliseconds), { rows })]);
    assert.equal(lastMeasure(other).verdict, "suspect");
    assert.deepEqual(other.rounds.at(-1).unmeasured, [{ screen: "home", label: "홈", reason: "no-recheck" }]);
    assert.deepEqual(nextWork(other, "new"), { kind: "none" });
  }
});

test("첫 접속이 3초를 넘으면 기준이 없거나 기준만큼 느려도 의심한다", () => {
  assert.deepEqual(lastMeasure(recorded(1, 3_200)).reasons, ["over-budget"]);
  assert.deepEqual(lastMeasure(recorded(8, 3_200)).reasons, ["over-budget"]);
  assert.equal(lastMeasure(recorded(8, 3_200, { kind: "again" })).verdict, "steady");
});

test("보이는 줄 수가 기준보다 30% 넘게 다르면 비교하지 않고 자료가 달라졌다고 적는다", () => {
  const more = addRound(recorded(10), round("new", home(steady(1_900), { rows: 53 })));
  assert.equal(lastMeasure(more).verdict, "data-changed");
  assert.equal(lastMeasure(more).baselineMilliseconds, null);
  assert.equal(lastMeasure(addRound(recorded(10), round("new", home(steady(1_900), { rows: 52 })))).verdict, "suspect");
});

test("처음 열 회차는 기록만 하는 회차로 표시하고, 느리지 않은 화면도 한 번 더 잰다", () => {
  const history = recorded(11);
  assert.deepEqual(history.rounds.map(({ recordOnly }) => recordOnly), [...Array(10).fill(true), false]);
  assert.deepEqual(nextWork(recorded(3), "build-2"), { kind: "recheck", screens: ["home"] });
  assert.deepEqual(nextWork(addRecheck(recorded(3), [home(steady(1_010))]), "build-2"), { kind: "none" });
  assert.deepEqual(nextWork(history, "build-10"), { kind: "none" });
});

test("의심한 화면을 다시 재지 못하면 느려진 것이 아니라 재지 못한 것으로 적고, 끝없이 다시 재지 않는다", () => {
  const both = round("new", home(steady(1_800)), home(steady(1_800), { kind: "again" }));
  let history = EMPTY_HISTORY;
  for (let index = 0; index < 10; index += 1)
    history = addRound(history, round(`build-${index}`, home(steady(1_000)), home(steady(1_000), { kind: "again" })));
  const missed = addRecheck(addRound(history, both), []);
  assert.equal(lastMeasure(missed).recheck, null);
  assert.equal(lastMeasure(missed).verdict, "suspect");
  assert.deepEqual(missed.rounds.at(-1).unmeasured, [{ screen: "home", label: "홈", reason: "no-recheck" }]);
  assert.deepEqual(nextWork(missed, "new"), { kind: "none" });
});

test("재지 못한 화면은 판정에 넣지 않고 화면마다 한 번만 적는다", () => {
  const noTile = { screen: "home", label: "홈", reason: "no-tile" };
  const history = addRound(recorded(10), { ...round("new", home(steady(1_000))), unmeasured: [noSample, noTile, noTile] });
  assert.deepEqual(history.rounds.at(-1).measures.map(({ verdict }) => verdict), ["steady"]);
  assert.deepEqual(history.rounds.at(-1).unmeasured, [noSample, noTile]);
  assert.deepEqual(nextWork(history, "new"), { kind: "none" });
  assert.match(roundTable(history), /재지 못함: 공고 상세\(열린 공고가 없음\)\n재지 못함: 홈\(펼칠 칸을 찾지 못함\)$/u);
});

test("홈의 첫 칸이 다른 칸으로 바뀌면 앞선 회차와 비교하지 않는다", () => {
  const history = recorded(10, 200, { kind: "tile", tile: "clock" });
  const same = addRound(history, round("new", home(steady(900), { kind: "tile", tile: "clock" })));
  const changed = addRound(history, round("new", home(steady(900), { kind: "tile", tile: "results" })));
  assert.equal(lastMeasure(same).verdict, "suspect");
  assert.equal(lastMeasure(changed).verdict, "no-baseline");
});

test("이 판정이 만든 기록만 결과 파일로 받는다", () => {
  assert.equal(isHistory(EMPTY_HISTORY), true);
  assert.equal(isHistory(recorded(3)), true);
  for (const broken of [null, [], {}, { schemaVersion: 2, rounds: [] }, { schemaVersion: 1 }, { schemaVersion: 1, rounds: [{ build: "a" }] }])
    assert.equal(isHistory(broken), false);
});

test("아직 재지 않은 버전이면 처음부터 잰다", () => {
  assert.deepEqual(nextWork(EMPTY_HISTORY, "any"), { kind: "measure" });
  assert.deepEqual(nextWork(recorded(2), "newer"), { kind: "measure" });
});

test("기록은 최근 스무 회차만 남기고, 스물을 넘겨도 기록만 하는 회차로 돌아가지 않는다", () => {
  const history = recorded(25);
  assert.equal(history.rounds.length, 20);
  assert.equal(history.rounds[0].build, "build-5");
  assert.equal(history.rounds.at(-1).recordOnly, false);
});

test("표에는 두 버전과 화면마다 이번 값, 직전 버전의 값, 판정, 느린 API가 보인다", () => {
  const table = roundTable(addRound(recorded(10), round("abcdef0123", home(steady(1_800)))));
  assert.match(table, /버전 build-9 → abcdef0/u);
  assert.match(table, /\| 홈 \| 첫 접속 \| 1800ms \| 1000ms \| 1000ms \| – \| 40 \| 느려짐 의심 \| \/api\/v1\/me\/home 420ms \|/u);
});

test("dataplane의 알림 시험이 읽는 예시 파일은 이 판정이 만드는 결과와 같다", () => {
  const example = JSON.parse(readFileSync(new URL("./history.example.json", import.meta.url), "utf8"));
  let history = recorded(10);
  history = addRecheck(addRound(history, { ...round("feedbee", home(steady(1_800))), unmeasured: [noSample] }), [home(steady(1_750))]);
  assert.deepEqual({ ...history, rounds: history.rounds.slice(-2) }, example);
});
