/** @module 책임: `오늘 전국 개찰` 칸의 표본 — 시도마다 개찰 건수와 격자 자리 — 을 둔다. 실제 지도 도형은 홈 화면이 소유한다. */
export interface Region {
  readonly name: string;
  readonly count: number;
  readonly column: number;
  readonly row: number;
}

export const REGIONS: readonly Region[] = [
  { name: '서울', count: 511, column: 1, row: 0 },
  { name: '경기', count: 669, column: 2, row: 0 },
  { name: '강원', count: 122, column: 3, row: 0 },
  { name: '인천', count: 118, column: 0, row: 1 },
  { name: '세종', count: 21, column: 1, row: 1 },
  { name: '충북', count: 96, column: 2, row: 1 },
  { name: '경북', count: 148, column: 3, row: 1 },
  { name: '충남', count: 141, column: 0, row: 2 },
  { name: '대전', count: 88, column: 1, row: 2 },
  { name: '대구', count: 167, column: 2, row: 2 },
  { name: '울산', count: 52, column: 3, row: 2 },
  { name: '전북', count: 384, column: 0, row: 3 },
  { name: '경남', count: 327, column: 2, row: 3 },
  { name: '부산', count: 386, column: 3, row: 3 },
  { name: '전남광주', count: 304, column: 0, row: 4 },
  { name: '제주', count: 33, column: 1, row: 4 }
];

export const REGION_TOTAL = REGIONS.reduce((total, region) => total + region.count, 0);

export const TOP_REGIONS = REGIONS.toSorted((left, right) => right.count - left.count).slice(0, 5);

/** 가장 많은 시도를 1로 본 진하기다. 가장 적은 곳도 바탕과 구분되게 바닥을 둔다. */
export function regionWeight({ count }: Region): number {
  const most = TOP_REGIONS[0]?.count ?? 1;
  return Math.round((0.22 + 0.78 * (count / most)) * 100) / 100;
}

const SCHOOLS = ['중앙초등학교', '제일고등학교', '동부중학교', '여자고등학교', '남산초등학교'];
const AWARDS = ['89.703', '90.114', '88.619', '89.469', '90.520'] as const;
const FIRMS = ['나래푸드', '아람푸드', '온새미', '솔푸드', '해담푸드'];

export function openedNotices(region: string | null) {
  return Array.from({ length: 24 }, (_, index) => {
    const place = region ?? REGIONS[(index * 5) % REGIONS.length]?.name ?? '';
    return {
      key: `${place}-${index}`,
      school: `${place} ${SCHOOLS[index % SCHOOLS.length]}`,
      time: `10:${String(41 - index).padStart(2, '0')}`,
      firms: 21 + ((index * 17) % 70),
      awarded: AWARDS[index % AWARDS.length] ?? '89.703',
      winner: FIRMS[(index * 3) % FIRMS.length] ?? ''
    };
  });
}
