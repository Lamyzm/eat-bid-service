/** @module 책임: 지역 낙찰률 칸의 표본 — 구간마다 공고 수 — 을 시안 막대 높이로 둔다. */
const COUNTS = [
  22, 51, 142, 163, 355, 420, 564, 646, 610, 661, 574, 416, 414, 292, 128, 143, 24, 31
];

export const AWARD_BINS = COUNTS.map((count, index) => ({
  from: (88 + index * 0.25).toFixed(2),
  count
}));

export const MOST_IN_BIN = Math.max(...COUNTS);

/** 이 공고의 낙찰 값(88.619%)이 든 구간이다. */
export const THIS_AWARD_BIN = 2;
