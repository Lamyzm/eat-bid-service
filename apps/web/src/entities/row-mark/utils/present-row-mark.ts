/**
 * @module 책임: 내 사업장 줄의 상태 이름을 줄 앞 모양 일곱 중 하나와 숨은 낱말로 옮긴다. 여러 상태가 한 모양을 나눠 쓰는 매핑의 주인이다.
 */

/**
 * 줄 앞 모양을 붙이는 내 사업장 상태다(부품판 `KIT.GL`, 08 §8.4). 모양은 일곱이지만 상태는 더 많다 — 기다리는 상태(명단 나오기 전·개찰 전·계산 전)는
 * 점선 원 하나, 답이 없는 상태(유찰·결과 모름·값 없음)는 막대 원 하나를 나눠 쓴다. 숨은 낱말은 모양 이름이 아니라 상태 이름이라
 * 낭독기는 `명단 나오기 전`과 `개찰 전`을 가려 읽는다.
 */
export type RowMarkKind =
  | 'value-ready'
  | 'entered'
  | 'value-pending'
  | 'roster-waiting'
  | 'before-opening'
  | 'no-value'
  | 'failed'
  | 'result-unknown'
  | 'above-floor'
  | 'under-floor'
  | 'my-win';

/** 모양 일곱. `win`(체크)은 내 사업장이 딴 줄 하나의 뜻이라 다른 상태가 빌려 쓰지 않는다. */
export type RowMarkShape = 'ready' | 'entered' | 'pending' | 'none' | 'win' | 'above' | 'under';

export interface RowMarkView {
  readonly shape: RowMarkShape;
  readonly label: string;
}

const ROW_MARKS: Readonly<Record<RowMarkKind, RowMarkView>> = {
  'value-ready': { shape: 'ready', label: '값 나옴' },
  entered: { shape: 'entered', label: 'eaT에 들어감' },
  'value-pending': { shape: 'pending', label: '계산 전' },
  'roster-waiting': { shape: 'pending', label: '명단 나오기 전' },
  'before-opening': { shape: 'pending', label: '개찰 전' },
  'no-value': { shape: 'none', label: '값 없음' },
  failed: { shape: 'none', label: '유찰' },
  'result-unknown': { shape: 'none', label: '결과 모름' },
  'above-floor': { shape: 'above', label: '하한 위' },
  'under-floor': { shape: 'under', label: '하한미달' },
  'my-win': { shape: 'win', label: '낙찰' }
};

export function presentRowMark(kind: RowMarkKind): RowMarkView {
  return ROW_MARKS[kind];
}
