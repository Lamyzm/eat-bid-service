/** @module 책임: 체험 계정으로 읽은 공고와 값에서 고객이 무엇을 보는지 센다. 처음 목록의 값 비율, 자리 안의 빈칸, 값의 범위와 겹침, 사이트와 확장의 차이가 여기서 정해진다. */
import { opensInSeatAreas } from "@eatbid/domain";

/** 기초금액 대비 %를 정수(0.0001%p 단위)로 읽는다. 서버는 늘 소수 넷째 자리까지 준다. */
export function rateUnits(text) {
  if (!/^\d+\.\d{4}$/u.test(text)) throw new Error(`기초금액 대비 %의 꼴이 다릅니다: ${text}`);
  return Number(text.replace(".", ""));
}

/** 화면과 같은 셋째 자리 버림이다. */
export const percentText = (units) => `${Math.floor(units / 10_000)}.${String(Math.floor((units % 10_000) / 10)).padStart(3, "0")}%`;
/** 두 값의 차이다. 작은 차이를 0으로 보이지 않게 버리지 않는다. */
export const gapText = (units) => `${(units / 10_000).toFixed(4)}%p`;
const wonOf = (position) => position.amount.amount.split(".")[0];

const tally = (keys) => {
  const counts = new Map();
  for (const key of keys) counts.set(key, (counts.get(key) ?? 0) + 1);
  return [...counts].sort((left, right) => right[1] - left[1]);
};

/** 자리의 지역에 열린 공고다. 값을 주는 공고는 지역으로만 정하고 품목은 보지 않는다(ADR 0156 결정 1). */
export const noticesInSeat = (notices, { areaCodes }) => [...notices.values()].filter(({ eligibilityAreas }) => opensInSeatAreas((eligibilityAreas ?? []).map(({ code }) => code), areaCodes));

const isValued = (row) => row !== undefined && row.businesses.some(({ cell }) => cell.state === "value");

/** 값이 하나도 없는 공고의 까닭이다. 사업장마다 다르면 다른 대로 이어 적는다. */
function absentReason(row) {
  if (row === undefined) return "no-answer";
  if (row.businesses.length === 0) return "no-business";
  return [...new Set(row.businesses.map(({ cell }) => cell.state))].toSorted().join("+");
}

/**
 * 공고 묶음 하나에서 값이 나온 공고를 센다.
 *
 * @param {readonly string[]} ids 공고 id. 화면의 차례다.
 */
function countValued(ids, values) {
  const absent = ids.filter((id) => !isValued(values.get(id)));
  return { total: ids.length, valued: ids.length - absent.length, reasons: tally(absent.map((id) => absentReason(values.get(id)))) };
}

/**
 * 처음 목록과 자리다. 목록은 마감이 가까운 것부터 한 번에 100건을 그린다. 자리의 지역과 품목에 맞는 공고 가운데 `missingFromFirst`는 그 마지막 공고보다 먼저
 * 마감하는데도 빠진 공고이고, `afterFirst`는 그보다 늦게 마감해 목록을 더 내려야 나오는 공고다.
 *
 * @param {{ shownIds: readonly string[], notices: ReadonlyMap<string, object>, values: ReadonlyMap<string, object>, seat: { areaCodes: readonly string[], items: ReadonlySet<string> } }} input
 */
export function countLists({ shownIds, notices, values, seat }) {
  const shown = new Set(shownIds);
  const inSeat = noticesInSeat(notices, seat);
  const seatIds = new Set(inSeat.map(({ id }) => id));
  const lastClosesAt = shownIds.map((id) => notices.get(id)?.closesAt ?? "").toSorted().at(-1) ?? "";
  const hidden = inSeat.filter(({ id, items }) => !shown.has(id) && items.some((item) => seat.items.has(item)));
  const shownItems = shownIds.map((id) => notices.get(id)?.items ?? []);
  return {
    first: countValued(shownIds, values),
    seat: countValued([...seatIds], values),
    missingFromFirst: hidden.filter(({ closesAt }) => closesAt < lastClosesAt).map(({ id }) => id),
    afterFirst: hidden.filter(({ closesAt }) => closesAt >= lastClosesAt).length,
    valuedOutsideSeat: shownIds.filter((id) => isValued(values.get(id)) && !seatIds.has(id)),
    mainItem: shownItems.filter((items) => items.some((item) => seat.items.has(item))).length,
    items: tally(shownItems.flatMap((items) => (items.length === 0 ? ["품목 모름"] : items))),
  };
}

/** 값의 범위, 같은 %가 되풀이되는 정도, 한 공고에서 사업장들의 금액이 겹치는 정도다. 값이 없으면 null이다. */
export function measureValues(values) {
  const rows = [...values.values()].map(({ auctionId, businesses }) => ({
    auctionId,
    cells: businesses.filter(({ cell }) => cell.state === "value").map(({ businessId, cell }) => ({ businessId, method: cell.method, won: wonOf(cell.position), rate: rateUnits(cell.position.baseRelativeRate.value) })),
  }));
  const cells = rows.flatMap((row) => row.cells);
  if (cells.length === 0) return null;
  const rates = cells.map(({ rate }) => rate).toSorted((left, right) => left - right);
  const compared = rows.filter((row) => row.cells.length > 1);
  const gaps = compared.flatMap(({ cells: same }) => {
    const sorted = same.map(({ rate }) => rate).toSorted((left, right) => left - right);
    return sorted.slice(1).map((rate, index) => rate - sorted[index]);
  });
  const [[commonRate, commonCount]] = tally(rates);
  return {
    count: cells.length,
    lowest: rates[0],
    middle: rates[Math.floor((rates.length - 1) / 2)],
    highest: rates.at(-1),
    different: new Set(rates).size,
    mostCommon: { rate: commonRate, count: commonCount },
    methods: tally(cells.map(({ method }) => method)),
    comparedNotices: compared.length,
    sameAmountNotices: compared.filter(({ cells: same }) => new Set(same.map(({ won }) => won)).size < same.length).map(({ auctionId }) => auctionId),
    closestGap: gaps.length === 0 ? null : Math.min(...gaps),
  };
}

/** 확장 패널이 값 대신 보이는 까닭과, 같은 뜻인 사이트 값 칸의 상태다. */
const PANEL_REASONS = {
  "not-computed": ["value.not-yet"],
  "not-offered": ["value.not-offered"],
  "floor-rate-excluded": ["value.not-offered"],
  "no-pass": ["value.pass-waiting", "value.pass-ended"],
};

/** 값 칸 하나의 뜻을 견줄 수 있는 글로 적는다. 값이면 원 단위 금액이다. */
const meaningOf = (cell) => (cell === undefined ? "답 없음" : cell.state === "value" ? `${wonOf(cell.position)}원` : cell.state);

/** 목록, 공고 상세, 확장 패널이 같은 사업장에 같은 답을 보였는가. 다르면 세 답을 그대로 돌려준다. */
export function compareAnswers({ list, detail, panel }) {
  const answers = { list: meaningOf(list), detail: meaningOf(detail), panel: panel.won === null ? (panel.reason ?? panel.state) : `${panel.won.replaceAll(/[^\d]/gu, "")}원` };
  const samePanel = list?.state === "value"
    ? answers.panel === answers.list && panel.percent === percentText(rateUnits(list.position.baseRelativeRate.value))
    : (PANEL_REASONS[list?.state] ?? []).includes(panel.reason);
  return { same: answers.list === answers.detail && samePanel, answers };
}

/**
 * 확장에서 열어 볼 공고와 사업장의 짝이다. 값이 있는 공고를 목록 전체에서 고르게 뽑아 사업장을 돌려 가며 맞추고, 값이 없는 공고도 까닭마다 하나씩 넣는다.
 */
export function choosePairs({ shownIds, values, limit }) {
  const valued = shownIds.filter((id) => isValued(values.get(id)));
  const step = Math.max(1, valued.length / limit);
  const pairs = Array.from({ length: Math.min(limit, valued.length) }, (_, index) => valued[Math.floor(index * step)]).map((auctionId, index) => {
    const withValue = values.get(auctionId).businesses.filter(({ cell }) => cell.state === "value");
    return { auctionId, businessId: withValue[index % withValue.length].businessId };
  });
  const seen = new Set();
  for (const id of shownIds) {
    const row = values.get(id);
    const reason = absentReason(row);
    if (row === undefined || row.businesses.length === 0 || isValued(row) || seen.has(reason)) continue;
    seen.add(reason);
    pairs.push({ auctionId: id, businessId: row.businesses[0].businessId });
  }
  return pairs;
}

/** 값을 낸 방식의 이름이다. 고객 화면에는 `eatbid 추천` 하나만 보이므로(docs/product/ui-words.md) 어느 이름이든 나오면 적는다. */
const MODEL_NAME = /(?<![\p{L}\p{N}])(?:K1|K2|E1|V6|B0)(?![\p{L}\p{N}])/gu;
export const modelNamesIn = (text) => [...new Set(text.match(MODEL_NAME) ?? [])].toSorted();
