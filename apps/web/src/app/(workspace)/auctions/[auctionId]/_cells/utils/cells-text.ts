/**
 * @module 책임: 비슷한 공고 판의 낱말 표기 — 품목 원자 잇기(와·과), 참가제한지역 이름, 기간, 하한율, 만 원 반올림, 산출 시각 — 를
 * 한곳에서 만든다. 문장 조립(`present-cells.ts`)과 바뀌는 이유가 다르다: 표기 규칙은 판의 층 구성과 무관하게 바뀐다.
 */
import type { AuctionItemCellsV1Response, ItemCellItems } from '@eatbid/contracts/api/v1/auctions';
import { Temporal } from '@eatbid/domain';

import { formatManWon } from '@/shared/lib/number-format';

type CellsResult = Extract<AuctionItemCellsV1Response['result'], { readonly kind: 'cells' }>;
type CellsArea = CellsResult['area'];
type AnalysisPeriod = CellsResult['period'];

/** 앞말 끝 글자에 받침이 있는가. `육류와`·`가공식품과`처럼 조사를 고른다. */
function hasFinalConsonant(word: string): boolean {
  const code = word.charCodeAt(word.length - 1);
  if (code < 0xac00 || code > 0xd7a3) return false;
  return (code - 0xac00) % 28 !== 0;
}

/** 원자 둘은 `육류와 가금류`, 셋 이상은 쉼표로 잇는다. 가운뎃점은 "둘 다"인지 읽히지 않는다. */
export function itemsText(items: ItemCellItems): string {
  if (items.kind === 'no-item-restriction') return '품목 제한 없음';
  const [first, second] = items.items;
  if (items.items.length === 2 && first !== undefined && second !== undefined) {
    return `${first}${hasFinalConsonant(first) ? '과' : '와'} ${second}`;
  }
  return items.items.join(', ');
}

/** 참가제한지역 라벨(`경남/김해시`)에서 화면 이름을 만든다. 라벨이 없으면 코드로 부른다. */
export function areaText(area: CellsArea): string {
  if (area.label === null) return area.code;
  const parts = area.label.split('/');
  const last = parts.at(-1) ?? area.label;
  return last === '전체' ? area.label.replace('/', ' ') : last;
}

function monthText(date: string): { readonly year: string; readonly month: string } {
  return { year: date.slice(0, 4), month: String(Number(date.slice(5, 7))) };
}

/** 칸 층의 석 달은 같은 해면 연도를 줄인다. 학교 층의 12달은 1월 공고면 한 해에 들어가 "올해"로 읽히므로 연도를 늘 적는다. */
export function periodText(period: AnalysisPeriod, alwaysYear = false): string {
  const from = monthText(period.from);
  const to = monthText(period.to);
  if (from.year === to.year && !alwaysYear) return `${from.month}월부터 ${to.month}월까지`;
  return `${from.year}년 ${from.month}월부터 ${to.year}년 ${to.month}월까지`;
}

/** 하한율 `90.000` → `90`, `87.745` → `87.745`. 끝의 0만 지운다. */
export function floorRateText(value: string): string {
  return value.includes('.') ? value.replace(/\.?0+$/, '') : value;
}

/** 기초금액은 원 단위가 읽히지 않는 크기라 만 원으로 반올림한다. 금액은 문자열 그대로 bigint로 센다(AGENTS 15). */
export function manWonText(amount: string): string {
  const [whole = '0'] = amount.split('.');
  const won = BigInt(whole);
  // web tsconfig 목표가 ES2020보다 낮아 bigint 리터럴 대신 BigInt()로 만든다.
  return formatManWon((won + BigInt(5_000)) / BigInt(10_000));
}

/** 산출 시각을 한국 시간 `12월 9일 오후 8시`로 쓴다. 시각은 Temporal로만 읽는다(AGENTS 15). */
export function computedAtText(computedAt: string): string {
  const at = Temporal.Instant.from(computedAt).toZonedDateTimeISO('Asia/Seoul');
  const half = at.hour < 12 ? '오전' : '오후';
  const hour = at.hour % 12 === 0 ? 12 : at.hour % 12;
  return `${at.month}월 ${at.day}일 ${half} ${hour}시`;
}
