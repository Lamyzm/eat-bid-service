/**
 * @module 책임: 넣을 공고 응답의 사업장 값 칸(서버가 학습 맞춤 → 이번 달 맞춤 → 전국 규칙 순서로 고른 값이나 못 내는 까닭)을 화면의
 * 사업장 값 칸 글로 옮기고, 그 칸으로 이달 값 판을 세울지 가르는 일을 소유한다(#533).
 *
 * 순서를 여기서 다시 정하지 않는다. 확장 패널이 같은 칸을 그리므로 화면이 따로 고르면 같은 공고에 두 값이 보인다. 까닭은 상태 사전의
 * 고객 말로만 말한다 — 이용권이 없으면 `이용권 없음`, 기다리면 오는 값은 `계산 전`, 이 공고에 내지 않는 값은 `드리지 않아요`다.
 */
import type { BidBoardRowWire, BusinessValueWire } from '@eatbid/contracts/api/v1/me';
import { customerStateCopy } from '@eatbid/state-words';

import { bidFigure } from '@/entities/bid-figure/bid-figure';

export const NOT_YET = '아직 계산 전이에요';
export const NOT_OFFERED = '이 공고는 값을 드리지 않아요';
const NO_PASS = customerStateCopy('value.pass-waiting').title;

/** 사업장 하나의 값 글이다. 값을 낼 수 없으면 `value`가 null이고 `reason`이 그 까닭이다. */
export interface ValueText {
  readonly value: string | null;
  readonly reason: string | null;
}

export function valueText(cell: BusinessValueWire): ValueText {
  switch (cell.state) {
    case 'value':
      return { value: bidFigure(cell.position, null).baseRelative, reason: null };
    case 'no-pass':
      return { value: null, reason: NO_PASS };
    case 'not-computed':
      return { value: null, reason: NOT_YET };
    case 'not-offered':
      return { value: null, reason: NOT_OFFERED };
  }
}

/** 이 응답이 사업장 값 칸을 실었는가다. 둘러보기 응답은 칸이 없어 옛 맞춤·규칙 칸으로 그린다. */
export function carriesServerValues(rows: readonly BidBoardRowWire[]): boolean {
  return rows.some((row) => row.businessValues !== undefined);
}

/**
 * 공고 한 줄에서 사업장마다의 값 글이다. 사업장 id로 짝짓는다 — 화면 목록과 응답의 순서가 어긋나면 남의 값을 그리게 된다. 사업장
 * 목록을 못 읽어 id가 없으면 응답 순서(등록 순)를 쓴다. 칸이 없는 사업장은 값을 지어내지 않고 계산 전이라 말한다.
 */
export function rowValueTexts(
  row: BidBoardRowWire,
  businessIds: readonly (string | undefined)[]
): ValueText[] {
  const cells = row.businessValues ?? [];
  return businessIds.map((id, index) => {
    const cell =
      id === undefined ? cells[index] : cells.find((entry) => entry.registeredBusinessId === id);
    return cell === undefined ? { value: null, reason: NOT_YET } : valueText(cell.value);
  });
}

/**
 * 이달 값 판이다. 기초금액이 있는 하한 90% 공고마다 모든 사업장이 이번 달 맞춤 값을 받고 그 값이 공고마다 같을 때만 판 하나로
 * 낸다 — 이번 달 맞춤은 공고와 무관한 배수라 판에 담기지만, 학습 값과 전국 규칙 값은 공고마다 달라 공고가 하나뿐이어도 판에 담으면
 * 다른 공고의 값처럼 읽힌다. 판이 서지 않으면 빈 배열이고, 그 달은 공고마다 칸을 싣는다.
 */
export function serverMonthValues(
  rows90: readonly BidBoardRowWire[],
  businessIds: readonly (string | undefined)[]
): ValueText[] {
  const based = rows90.filter((row) => row.baseAmount !== null);
  const monthly = based.every((row) =>
    (row.businessValues ?? []).every(
      (cell) => cell.value.state === 'value' && cell.value.method === 'market-pick'
    )
  );
  const [first, ...rest] = based.map((row) => rowValueTexts(row, businessIds));
  if (!monthly || first === undefined || first.some((entry) => entry.value === null)) return [];
  const key = (texts: readonly ValueText[]) => texts.map((entry) => entry.value).join('|');
  return rest.every((texts) => key(texts) === key(first)) ? first : [];
}
