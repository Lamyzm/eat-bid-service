/** @module 책임: `이 학교 최다 낙찰` 칸의 표본(업체와 낙찰 번수)을 시안 값으로 둔다. */
export const TOP_FIRM = { name: '가야유통', wins: 3 };

export const OTHER_FIRMS = [
  { name: '다올푸드', wins: 2 },
  { name: '가나푸드', wins: 2 },
  { name: '아주푸드', wins: 2 },
  { name: '하나푸드', wins: 1 },
  { name: '온누리', wins: 1 },
  { name: '용푸드', wins: 1 }
] as const;
