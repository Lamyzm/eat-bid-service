/** @module 책임: 목록 줄에 적는 공고의 사실(품목, 지역, 기초금액, 하한율)을 글로 옮긴다. 첫 화면의 목록과 사업장 하나의 목록이 같은 글을 쓴다. */
import { UNKNOWN, type NoticeLine } from './present-notices';

export const baseText = (amount: string | null) =>
  amount === null || amount === UNKNOWN ? '기초금액 모름' : `${amount}원`;

export interface RowFacts {
  /** 자리가 모자라면 이 둘만 줄인다. 좁은 줄에는 짧은 쪽이 선다. */
  readonly subject: string;
  readonly brief: string;
  readonly rest: string;
  readonly base: string;
  readonly floor: string;
  /** 지역을 적을 폭이 없는 줄에서 `rest`를 대신한다. 값을 넣을 때 보는 하한율이 선다. */
  readonly rate: string;
}

export function rowFacts(line: NoticeLine): RowFacts {
  const { subject, brief, areas, change, baseAmount, floorRate } = line;
  const floor = `하한율 ${floorRate}`;
  const withChange = (fact: string) => (change === null ? fact : `${fact}, ${change}`);
  return {
    subject,
    brief,
    rest: withChange(areas === UNKNOWN ? '지역 모름' : areas),
    base: baseText(baseAmount),
    floor,
    rate: withChange(floor)
  };
}
