/** @module 책임: 이 학교 지난 낙찰 칸의 표본(열두 번의 낙찰 값, 내 값, eatbid 추천)과 그림 안의 세로 자리를 소유한다. */
export const PAST_AWARDS = [
  { month: 9, awarded: '90.415', mine: '91.110', eatbid: '88.710' },
  { month: 10, awarded: '89.834', mine: '89.330', eatbid: '88.670' },
  { month: 11, awarded: '88.834', mine: '90.950', eatbid: '88.750' },
  { month: 2, awarded: '88.611', mine: '89.730', eatbid: '89.610' },
  { month: 3, awarded: '89.550', mine: '90.410', eatbid: '89.360' },
  { month: 4, awarded: '89.554', mine: '90.740', eatbid: '90.010' },
  { month: 5, awarded: '91.371', mine: '89.520', eatbid: '89.020' },
  { month: 6, awarded: '89.078', mine: '89.720', eatbid: '89.020' },
  { month: 8, awarded: '88.848', mine: '89.060', eatbid: '89.050' },
  { month: 9, awarded: '89.089', mine: '88.870', eatbid: '89.050' },
  { month: 10, awarded: '90.622', mine: '89.890', eatbid: '88.640' },
  { month: 11, awarded: '88.619', mine: '88.639', eatbid: '88.641' }
] as const;

export type PastSeries = 'awarded' | 'mine' | 'eatbid';

const LOW = 88;
const HIGH = 92;

/** 그림 안의 자리(%)다. 위가 높은 값이다. */
export function pastPoint(index: number, value: string) {
  return {
    x: Math.round(((index + 0.5) / PAST_AWARDS.length) * 10_000) / 100,
    y: Math.round(((HIGH - Number(value)) / (HIGH - LOW)) * 10_000) / 100
  };
}
