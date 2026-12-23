/** @module 책임: `놓쳤지만 eatbid면 낙찰` 칸의 표본 — 달마다 건수와 공고 목록 — 을 시안 값(995건 중 24건)으로 둔다. */
export const MISSED_BY_MONTH = [
  { month: 12, count: 1 },
  { month: 1, count: 0 },
  { month: 2, count: 1 },
  { month: 3, count: 3 },
  { month: 4, count: 3 },
  { month: 5, count: 4 },
  { month: 6, count: 1 },
  { month: 7, count: 2 },
  { month: 8, count: 2 },
  { month: 9, count: 3 },
  { month: 10, count: 4 },
  { month: 11, count: 0 }
] as const;

export const MISSED_TOTAL = MISSED_BY_MONTH.reduce((total, { count }) => total + count, 0);
export const MOST_IN_MONTH = Math.max(...MISSED_BY_MONTH.map(({ count }) => count));

const SCHOOLS = [
  '한들새싹초등학교',
  '솔빛고등학교',
  '다솔중학교',
  '늘봄중학교',
  '한들푸른고등학교',
  '하늘제일고등학교'
];
const VALUES = [
  { eatbid: '88.641', awarded: '88.702', mine: '88.512' },
  { eatbid: '89.018', awarded: '89.113', mine: '89.640' },
  { eatbid: '88.640', awarded: '88.655', mine: '90.219' }
] as const;

export const MISSED_NOTICES = Array.from({ length: MISSED_TOTAL }, (_, index) => ({
  key: String(index),
  date: `${10 - (index % 9)}월 ${29 - index}일`,
  school: SCHOOLS[index % SCHOOLS.length] ?? '',
  ...(VALUES[index % VALUES.length] ?? VALUES[0])
}));
