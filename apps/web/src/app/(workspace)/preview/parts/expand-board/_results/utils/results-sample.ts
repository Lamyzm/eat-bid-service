/** @module 책임: `이번 달 낙찰` 칸의 표본 — 날짜마다 개찰 건수와 결과 셋(낙찰·하한 위·하한미달), 하루치 공고 — 을 시안 11월 값으로 둔다. */
export interface DayResult {
  readonly day: number;
  readonly won: number;
  readonly above: number;
  readonly below: number;
}

export const DAY_RESULTS: readonly DayResult[] = [
  { day: 16, won: 0, above: 0, below: 1 },
  { day: 17, won: 0, above: 4, below: 3 },
  { day: 18, won: 0, above: 7, below: 4 },
  { day: 19, won: 2, above: 6, below: 6 },
  { day: 20, won: 0, above: 11, below: 13 },
  { day: 23, won: 0, above: 3, below: 6 }
];

export const openedCount = ({ won, above, below }: DayResult) => won + above + below;

export const MONTH_TOTAL = DAY_RESULTS.reduce(
  (total, { won, above, below }) => ({
    won: total.won + won,
    above: total.above + above,
    below: total.below + below
  }),
  { won: 0, above: 0, below: 0 }
);

/** 11월의 월~금이다. 첫 주는 2일 월요일에 시작한다. */
export const WEEKDAYS: readonly number[] = [
  2, 3, 4, 5, 6, 9, 10, 11, 12, 13, 16, 17, 18, 19, 20, 23, 24, 25, 26, 27, 30
];

const SCHOOLS = [
  '한들새싹초등학교',
  '가람고등학교',
  '하늘제일고등학교',
  '솔빛고등학교',
  '한들여자고등학교',
  '다솔중학교',
  '늘봄중학교',
  '한들푸른고등학교',
  '은빛고등학교'
];
const BIDS = ['88.639', '90.520', '89.685', '88.640', '90.219'] as const;
const AWARDS = ['89.703', '89.469', '87.938', '90.520', '88.619'] as const;

export type Outcome = 'won' | 'above' | 'below';

/** 고른 날의 공고다. 결과 차례(낙찰, 하한 위, 하한미달)로 선다. */
export function noticesOf(result: DayResult) {
  const outcomes: readonly Outcome[] = [
    ...Array.from({ length: result.won }, () => 'won' as const),
    ...Array.from({ length: result.above }, () => 'above' as const),
    ...Array.from({ length: result.below }, () => 'below' as const)
  ];
  return outcomes.map((outcome, index) => ({
    key: `${result.day}-${index}`,
    school: SCHOOLS[(result.day + index) % SCHOOLS.length] ?? '',
    outcome,
    mine: BIDS[index % BIDS.length] ?? '88.639',
    awarded: AWARDS[index % AWARDS.length] ?? '89.703'
  }));
}
