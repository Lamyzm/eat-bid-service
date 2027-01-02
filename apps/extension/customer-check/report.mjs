/** @module 책임: 점검 결과를 사람이 읽는 한 장으로 적는다. 업체 이름과 번호가 들어가므로 저장소 밖에만 쓴다. */
import { gapText, percentText } from "./count.mjs";
import { answerText, reasonName } from "./problems.mjs";

const share = (count, total) => (total === 0 ? "없음" : `${total}건 가운데 ${count}건(${Math.round((count / total) * 100)}%)`);
const reasons = (entries) => (entries.length === 0 ? "없음" : entries.map(([reason, count]) => `${reasonName(reason)} ${count}건`).join(", "));
const cell = (text) => String(text).replaceAll("|", "\\|").replaceAll("\n", " ");
const table = (head, rows) => [`| ${head.join(" | ")} |`, `|${head.map(() => "---").join("|")}|`, ...rows.map((row) => `| ${row.map(cell).join(" | ")} |`)].join("\n");

function valuesSection(values) {
  if (values === null) return "값이 나온 공고가 없습니다.";
  const { count, lowest, middle, highest, different, mostCommon, methods, comparedNotices, sameAmountNotices, closestGap } = values;
  return table(["셀 것", "결과"], [
    ["값의 수(공고 × 사업장)", `${count}개`],
    ["범위", `${percentText(lowest)} ~ ${percentText(highest)}, 가운데 ${percentText(middle)}`],
    ["서로 다른 %", `${different}개. 가장 많이 나온 값은 ${percentText(mostCommon.rate)}이고 ${mostCommon.count}번`],
    ["사업장끼리 같은 금액인 공고", comparedNotices === 0 ? "견줄 사업장이 없음" : share(sameAmountNotices.length, comparedNotices)],
    ["사업장끼리 가장 가까운 차이", closestGap === null ? "견줄 사업장이 없음" : gapText(closestGap)],
    ["서버가 값을 낸 방식", methods.map(([method, times]) => `${method} ${times}개`).join(", ")],
  ]);
}

const pairsSection = (pairs) => (pairs.length === 0 ? "열어 본 공고가 없습니다." : table(
  ["공고와 사업장", "목록", "공고 상세", "확장", "같은가"],
  pairs.map(({ label, skipped, same, answers }) => (skipped === undefined ? [label, ...[answers.list, answers.detail, answers.panel].map(answerText), same ? "같음" : "다름"] : [label, "", "", "", `확인 못 함: ${skipped}`])),
));

const screensSection = (screens) => table(
  ["화면", "보이기까지", "오래 걸린 요청", "거절된 쓰기", "사진"],
  screens.map(({ name, paint, slowest, refusedWrites, file }) => [name, `${(paint / 1000).toFixed(1)}초`, slowest.map(({ path, milliseconds }) => `${path} ${milliseconds}ms`).join(", "), refusedWrites.length, `[${file}](${file})`]),
);

/** @param {{ startedAt: string, seatName: string, businessCount: number, lists: object, values: object | null, pairs: object[], screens: object[], problems: readonly string[] }} result */
export function renderReport({ startedAt, seatName, businessCount, lists, values, pairs, screens, problems }) {
  const { first, seat, missingFromFirst, afterFirst, mainItem, items } = lists;
  return `# 고객 화면 점검 ${startedAt}

**${problems.length === 0 ? "셀 수 있는 것에서는 이상을 찾지 못했습니다." : `확인할 것이 ${problems.length}가지 있습니다.`}** 사업장 ${businessCount}곳, 자리 ${seatName}.

## 확인할 것

${problems.length === 0 ? "없습니다." : problems.map((problem) => `- ${problem}`).join("\n")}

## 처음 목록

${table(["셀 것", "결과"], [
    ["값이 나온 공고", share(first.valued, first.total)],
    ["값이 없는 까닭", reasons(first.reasons)],
    ["주로 넣는 품목의 공고", share(mainItem, first.total)],
    ["품목마다의 공고", items.map(([item, count]) => `${item} ${count}건`).join(", ") || "없음"],
    ["자리 지역의 공고 가운데 값이 나온 공고", share(seat.valued, seat.total)],
    ["자리 지역에서 값이 없는 까닭", reasons(seat.reasons)],
    ["지역과 품목이 맞는데 처음 목록에서 빠진 공고", `${missingFromFirst.length}건. 마감이 늦어 목록을 더 내려야 나오는 공고는 ${afterFirst}건`],
  ])}

## 값

${valuesSection(values)}

## 사이트와 확장

${pairsSection(pairs)}

## 화면

체험 계정은 값을 열 때마다 번호를 다시 계산해 고객보다 조금 늦습니다. 빠르기는 속도 점검의 기록으로 봅니다. 세션이 읽기 전용이라 쓰기는 서버가 거절하며, 그 수는 정상입니다.

${screensSection(screens)}
`;
}
