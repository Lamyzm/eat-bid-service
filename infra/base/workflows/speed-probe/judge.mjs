/**
 * @module 책임: 배포마다 잰 화면 속도를 앞선 회차와 비교해 느려졌는지 정하고, 다음 회차에 무엇을 다시 잴지와 결과 파일의 꼴을 소유한다(ADR 0152).
 * 브라우저와 파일을 모르는 순수 함수만 둔다. 재는 일은 `probe.mjs`가, 알리는 일은 dataplane의 `monitoring/screen_speed.py`가 맡는다.
 */

/** 처음 이만큼은 기록만 하고 알리지 않는다. 같은 버전을 두 번 잰 차이를 모아 아래 기준값을 다시 정하기 위해서다. */
export const RECORD_ONLY_ROUNDS = 10;
export const KEPT_ROUNDS = 20;
/** 직전 회차 하나와만 비교하면 그 회차가 우연히 빨랐을 때 느려졌다고 잘못 알린다. */
const BASELINE_ROUNDS = 5;
const SLOWER_RATIO = 1.3;
const SLOWER_BY_MILLISECONDS = 300;
const SLOWER_SAMPLES = 6;
/** 첫 접속 예산(`apps/web/e2e/support/first-visit-budgets.ts`)과 같은 값이다. 기준보다 느려지지 않았어도 넘으면 알린다. */
const FIRST_VISIT_BUDGET_MILLISECONDS = 3_000;
const ROW_CHANGE_RATIO = 0.3;

export const EMPTY_HISTORY = Object.freeze({ schemaVersion: 1, rounds: [] });

export function median(values) {
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle] : Math.round((sorted[middle - 1] + sorted[middle]) / 2);
}

const isSame = (left) => (right) => left.screen === right.screen && left.kind === right.kind;

/** 느리다고 볼 까닭의 목록이다. 비어 있으면 느리지 않다. */
function slowReasons({ kind, milliseconds }, baselineMilliseconds) {
  const middle = median(milliseconds);
  const reasons = [];
  if (kind === "first" && middle > FIRST_VISIT_BUDGET_MILLISECONDS) reasons.push("over-budget");
  if (
    baselineMilliseconds !== null &&
    middle > baselineMilliseconds * SLOWER_RATIO &&
    middle > baselineMilliseconds + SLOWER_BY_MILLISECONDS &&
    milliseconds.filter((value) => value > baselineMilliseconds).length >= SLOWER_SAMPLES
  )
    reasons.push("slower");
  return reasons;
}

function judge(measure, rounds) {
  const earlier = rounds.flatMap((round) => round.measures.filter(isSame(measure)));
  const compared = earlier.slice(-BASELINE_ROUNDS);
  const isComparable = compared.length === BASELINE_ROUNDS;
  const usualRows = isComparable ? median(compared.map(({ rows }) => rows)) : null;
  // 보이는 자료의 양이 달라지면 걸린 시간을 비교해도 버전의 차이를 알 수 없다.
  const isDataChanged = usualRows !== null && Math.abs(measure.rows - usualRows) > usualRows * ROW_CHANGE_RATIO;
  const baselineMilliseconds =
    isComparable && !isDataChanged ? median(compared.map(({ medianMilliseconds }) => medianMilliseconds)) : null;
  const reasons = slowReasons(measure, baselineMilliseconds);
  return {
    ...measure,
    medianMilliseconds: median(measure.milliseconds),
    previousMedianMilliseconds: earlier.at(-1)?.medianMilliseconds ?? null,
    baselineMilliseconds,
    reasons,
    verdict: reasons.length > 0 ? "suspect" : isDataChanged ? "data-changed" : isComparable ? "steady" : "no-baseline",
  };
}

/** 새 버전을 잰 회차를 더한다. 한 번 느린 것은 아직 `suspect`이고 알리지 않는다. */
export function addRound(history, { build, measuredAt, measures }) {
  const round = {
    build,
    measuredAt,
    recordOnly: history.rounds.length < RECORD_ONLY_ROUNDS,
    measures: measures.map((measure) => judge(measure, history.rounds)),
  };
  return { ...history, rounds: [...history.rounds, round].slice(-KEPT_ROUNDS) };
}

/** 아직 두 번째 값을 기다리는 화면이다. 기록만 하는 회차는 느리지 않은 화면도 기다린다. */
const isWaiting = (round) => (measure) =>
  measure.recheck === undefined && (round.recordOnly || measure.verdict === "suspect");

/** 같은 버전을 다시 잰 값을 마지막 회차에 적는다. 두 번 다 느린 것만 `slow`가 되고 이것만 알림이 된다. */
export function addRecheck(history, measures) {
  const last = history.rounds.at(-1);
  const checked = last.measures.map((measure) => {
    if (!isWaiting(last)(measure)) return measure;
    const again = measures.find(isSame(measure));
    // 표본이나 칸이 사라져 다시 재지 못했다. 빈 값을 적어 두지 않으면 회차마다 같은 화면을 끝없이 다시 잰다.
    if (again === undefined) return { ...measure, recheck: null };
    const isStillSlow = slowReasons(again, measure.baselineMilliseconds).length > 0;
    return {
      ...measure,
      recheck: { milliseconds: again.milliseconds, medianMilliseconds: median(again.milliseconds) },
      verdict: measure.verdict === "suspect" ? (isStillSlow ? "slow" : "steady") : measure.verdict,
    };
  });
  return { ...history, rounds: [...history.rounds.slice(0, -1), { ...last, measures: checked }] };
}

/**
 * 이번 회차에 할 일이다. 새 버전은 처음부터 재고, 의심이 난 화면은 그다음 회차가 두 번째로 잰다. 기록만 하는 동안에는 의심이 없어도 모두
 * 다시 재서 같은 버전의 두 값이 얼마나 다른지 모은다.
 */
export function nextWork(history, build) {
  const last = history.rounds.at(-1);
  if (last?.build !== build) return { kind: "measure" };
  const waiting = last.measures.filter(isWaiting(last));
  if (waiting.length === 0) return { kind: "none" };
  return { kind: "recheck", screens: [...new Set(waiting.map(({ screen }) => screen))] };
}

const KIND_LABELS = { first: "첫 접속", again: "다시 열기", tile: "칸 펼치기" };
const VERDICT_LABELS = {
  "no-baseline": "기준 없음",
  "data-changed": "자료가 달라짐",
  steady: "그대로",
  suspect: "느려짐 의심",
  slow: "느려짐",
};
const shown = (milliseconds) => (milliseconds === null || milliseconds === undefined ? "–" : `${milliseconds}ms`);
const shortBuild = (build) => build.slice(0, 7);

/** 마지막 회차를 사람이 읽는 표로 적는다. Workflow 로그에 남아 직전 버전과의 차이를 여기서 본다. */
export function roundTable(history) {
  const [previous, last] = [history.rounds.at(-2), history.rounds.at(-1)];
  const heads = ["화면", "구분", "이번", "직전 버전", "기준", "다시 잰 값", "줄 수", "판정", "느린 API"];
  const lines = last.measures.map((measure) => [
    measure.label,
    KIND_LABELS[measure.kind],
    shown(measure.medianMilliseconds),
    shown(measure.previousMedianMilliseconds),
    shown(measure.baselineMilliseconds),
    shown(measure.recheck?.medianMilliseconds),
    String(measure.rows),
    VERDICT_LABELS[measure.verdict],
    measure.slowestReads.map(({ path, milliseconds }) => `${path} ${milliseconds}ms`).join(", ") || "없음",
  ]);
  return [
    `버전 ${previous ? shortBuild(previous.build) : "(처음)"} → ${shortBuild(last.build)}, ${last.measuredAt}${last.recordOnly ? ", 기록만 함" : ""}`,
    ...[heads, heads.map(() => "---"), ...lines].map((cells) => `| ${cells.join(" | ")} |`),
  ].join("\n");
}
