import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { addRecheck, addRound, EMPTY_HISTORY, median, nextWork, roundTable } from "./judge.mjs";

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
const round = (build, ...measures) => ({ build, measuredAt: "2027-01-02T03:37:00.000Z", measures });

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

test("다시 재지 못한 화면은 빈 값으로 적어 끝없이 다시 재지 않는다", () => {
  const history = addRound(recorded(10), round("new", home(steady(1_800))));
  const missed = addRecheck(history, []);
  assert.equal(lastMeasure(missed).recheck, null);
  assert.equal(lastMeasure(missed).verdict, "suspect");
  assert.deepEqual(nextWork(missed, "new"), { kind: "none" });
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
  history = addRecheck(addRound(history, round("feedbee", home(steady(1_800)))), [home(steady(1_750))]);
  assert.deepEqual({ ...history, rounds: history.rounds.slice(-2) }, example);
});
