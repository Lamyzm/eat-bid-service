/** @module 책임: 센 결과에서 사람이나 AI가 확인할 것을 고른다. 정상으로 볼 것과 볼 수 없는 것의 기준이 여기에만 있다. */

/** 가장 큰 내용이 보이기까지의 시간(LCP)이다. web.dev가 `좋음`으로 보는 범위의 끝이다. */
const SLOW_PAINT_MILLISECONDS = 2_500;
/** 사이트의 방문 집계다. 점검이 방문 수에 들지 않게 일부러 막는다. */
const EXPECTED_BLOCKED_HOSTS = new Set(["static.cloudflareinsights.com"]);

/** 값이 없는 까닭의 이름이다. 하한율 88% 공고에는 값을 내지 않기로 해서 정상이다. */
export const REASON_NAMES = {
  "floor-rate-excluded": "하한율 88%",
  "not-computed": "계산 전",
  "not-offered": "값을 낼 수 없음",
  "no-pass": "이용권 없음",
  "not-opened": "아직 열지 않음",
  "no-business": "사업장 없음",
  "no-answer": "답 없음",
  "value.not-yet": "계산 전",
  "value.not-offered": "값을 드리지 않음",
  "value.pass-waiting": "이용권 없음",
  "value.pass-ended": "이용권 만료",
};
/** 사업장마다 까닭이 다르면 `+`로 이어져 온다(`count.mjs`). */
export const reasonName = (reason) => reason.split("+").map((part) => REASON_NAMES[part] ?? part).join(", ");

/** 견준 답 하나를 읽을 글로 바꾼다. 금액은 천 단위로 끊는다. */
export const answerText = (answer) => (/^\d+원$/u.test(answer) ? answer.replaceAll(/\B(?=(?:\d{3})+원)/gu, ",") : reasonName(answer));

function listProblems({ first, seat, missingFromFirst, valuedOutsideSeat }) {
  const unexplained = seat.reasons.filter(([reason]) => reason !== "floor-rate-excluded");
  return [
    ...(first.total === 0 ? ["처음 목록이 비어 있습니다."] : []),
    ...(seat.total === 0 ? ["이 지역에 마감 전 공고가 없어 값을 셀 수 없습니다."] : []),
    ...unexplained.map(([reason, count]) => `자리 지역의 공고 ${count}건에 값이 없습니다(${reasonName(reason)}).`),
    ...(missingFromFirst.length === 0 ? [] : [`지역과 품목이 맞는 공고 ${missingFromFirst.length}건이 처음 목록에서 빠졌습니다.`]),
    ...(valuedOutsideSeat.length === 0 ? [] : [`자리 밖의 공고 ${valuedOutsideSeat.length}건에 값이 보입니다.`]),
  ];
}

const pairProblems = (pairs) => pairs.flatMap(({ label, skipped, same, answers, complete }) => {
  if (skipped !== undefined) return [`${label}: 확장으로 확인하지 못했습니다(${skipped}).`];
  return [
    ...(same ? [] : [`${label}: 답이 다릅니다. 목록 ${answerText(answers.list)}, 상세 ${answerText(answers.detail)}, 확장 ${answerText(answers.panel)}.`]),
    ...(complete ? [] : [`${label}: 확장 패널에 기다려도 채워지지 않은 칸이 있습니다.`]),
  ];
});

function fillProblems(fill) {
  if (fill === null) return [];
  const { result, amount, won, bidButtonPresses } = fill;
  return [
    ...(result === "filled" && amount === won ? [] : [`확장의 넣기가 추천 금액과 다릅니다. 추천 ${won}원, 칸 ${amount}원(${result}).`]),
    ...(bidButtonPresses === 0 ? [] : ["확장이 입찰 단추를 눌렀습니다."]),
  ];
}

function screenProblems({ name, address, status, landedOn, models, paint, overflow }) {
  return [
    ...(status === null || status >= 400 ? [`${name}: ${status ?? "응답 없음"}으로 열렸습니다.`] : []),
    ...(landedOn === address ? [] : [`${name}: ${address}를 열었는데 ${landedOn}로 옮겨졌습니다.`]),
    ...(models.length === 0 ? [] : [`${name}: 값 방식의 이름이 보입니다(${models.join(", ")}).`]),
    ...(paint > SLOW_PAINT_MILLISECONDS ? [`${name}: 가장 큰 내용이 보이기까지 ${(paint / 1000).toFixed(1)}초 걸렸습니다.`] : []),
    ...(overflow > 0 ? [`${name}: 화면이 가로로 ${overflow}px 넘칩니다.`] : []),
  ];
}

/** 여러 화면에서 되풀이된 것을 한 번만 적고 화면 이름을 모은다. */
function repeatedIn(screens, kind) {
  const names = new Map();
  for (const screen of screens) for (const text of new Set(screen[kind])) names.set(text, [...(names.get(text) ?? []), screen.name]);
  return [...names].map(([text, where]) => `${text} (${where.join(", ")})`);
}

/** 확인할 것의 목록이다. 비어 있으면 셀 수 있는 것에서는 이상을 찾지 못한 것이다. */
export function findProblems({ lists, values, pairs, fill, screens, outsideRequests }) {
  const hosts = [...new Set(outsideRequests.map((url) => new URL(url).host))].filter((host) => !EXPECTED_BLOCKED_HOSTS.has(host));
  return [
    ...listProblems(lists),
    ...(values === null || values.sameAmountNotices.length === 0 ? [] : [`한 공고에서 사업장 둘 이상이 같은 금액을 받은 공고가 ${values.sameAmountNotices.length}건입니다.`]),
    ...pairProblems(pairs),
    ...fillProblems(fill),
    ...screens.flatMap(screenProblems),
    ...repeatedIn(screens, "failures").map((failure) => `요청이 실패했습니다: ${failure}`),
    ...repeatedIn(screens, "pageErrors").map((error) => `화면 오류가 났습니다: ${error}`),
    ...(hosts.length === 0 ? [] : [`eatbid가 아닌 곳으로 보내려던 요청을 막았습니다(${hosts.join(", ")}).`]),
  ];
}
