/** @module 책임: `오늘 올라온 공고` 칸의 표본 — 품목마다 건수와 최근 공고 — 을 시안 값(894건)으로 둔다. */
export const NOTICE_TOTAL = 894;

export const ITEM_COUNTS = [
  { item: '육류', count: 236 },
  { item: '농산물', count: 214 },
  { item: '가공식품', count: 188 },
  { item: '수산물', count: 141 },
  { item: '가금류', count: 73 },
  { item: '곡류', count: 42 }
] as const;

export const MOST_ITEM_COUNT = Math.max(...ITEM_COUNTS.map(({ count }) => count));

const SCHOOLS = [
  { school: '별빛소프트웨어마이스터고등학교', region: '경북' },
  { school: '부산광역시 도담이마을', region: '부산' },
  { school: '샘솔중학교', region: '경기' },
  { school: '누리고등학교', region: '전북' },
  { school: '한들새싹초등학교', region: '경남' },
  { school: '솔빛고등학교', region: '경남' },
  { school: '다솔중학교', region: '경남' }
] as const;

export const NEW_NOTICES = Array.from({ length: 21 }, (_, index) => {
  const { school, region } = SCHOOLS[index % SCHOOLS.length] ?? SCHOOLS[0];
  return {
    key: String(index),
    school,
    region,
    opens: '30일 개찰',
    item: ITEM_COUNTS[index % ITEM_COUNTS.length]?.item ?? '육류',
    base: String(2_140_000 + index * 731_500)
  };
});
