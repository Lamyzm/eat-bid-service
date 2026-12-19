/**
 * 공고 지도 시험 표본이다. 사업장 12곳 계정(경남 김해·양산과 전남광주에 넣는 업체들)을 본뜬다. 칸 배치는 시안 A의 경남·전남광주 배치이고
 * 숫자는 예시다.
 */
import type { AreaTileFigures, AreaTileMapV1Response } from '@eatbid/contracts/api/v1/analysis';
import type { MyAreaAwardsV1Response } from '@eatbid/contracts/api/v1/me';

const area = (codeValueId: string, code: string, label: string) => ({
  codeValueId,
  code,
  scheme: 'eat:eligibility-area',
  label
});

const figures = (awardedCount: number): AreaTileFigures => ({
  awardedCount,
  participants:
    awardedCount >= 50
      ? { kind: 'value', value: '71', count: awardedCount }
      : { kind: 'too-few', count: awardedCount },
  aboveFloorPp:
    awardedCount >= 50
      ? {
          kind: 'value',
          value: { value: '0.0360', unit: 'percentage-points' },
          count: awardedCount
        }
      : { kind: 'too-few', count: awardedCount }
});

/** 경남 시군구(시안 A 배치): [id, code, 이름, 행, 열, 30일 낙찰]. */
const GYEONGNAM: readonly (readonly [string, string, string, number, number, number])[] = [
  ['7651', '15651', '경남/거창군', 0, 1, 1],
  ['7669', '15669', '경남/합천군', 0, 2, 3],
  ['7663', '15663', '경남/창녕군', 0, 3, 4],
  ['7656', '15656', '경남/밀양시', 0, 4, 0],
  ['4903', '15659', '경남/양산시', 0, 5, 125],
  ['7668', '15668', '경남/함양군', 1, 0, 12],
  ['7658', '15658', '경남/산청군', 1, 1, 5],
  ['7660', '15660', '경남/의령군', 1, 2, 3],
  ['7667', '15667', '경남/함안군', 1, 3, 4],
  ['4904', '15714', '경남/창원시', 1, 4, 467],
  ['4901', '15653', '경남/김해시', 1, 5, 204],
  ['4910', '15666', '경남/하동군', 2, 0, 18],
  ['4905', '15661', '경남/진주시', 2, 1, 88],
  ['4906', '15657', '경남/사천시', 2, 2, 81],
  ['4909', '15652', '경남/고성군', 2, 3, 46],
  ['4911', '15654', '경남/남해군', 3, 1, 6],
  ['4908', '15665', '경남/통영시', 3, 3, 52],
  ['4907', '15650', '경남/거제시', 3, 4, 59]
];

const JEONNAM: readonly (readonly [string, string, string, number, number, number])[] = [
  ['8060', '18060', '전남광주/광산구', 0, 0, 788],
  ['8063', '18063', '전남광주/북구', 0, 1, 788],
  ['8064', '18064', '전남광주/서구', 1, 0, 786],
  ['8061', '18061', '전남광주/남구', 1, 1, 788],
  ['8577', '18577', '전남광주/목포시', 1, 2, 301]
];

const tilesOf = (rows: typeof GYEONGNAM) =>
  rows.map(([id, code, label, row, column, count]) => ({
    area: area(id, code, label),
    row,
    column,
    figures: figures(count)
  }));

export const tileMapResponse: AreaTileMapV1Response = {
  sidos: [
    { area: area('4000', '08000', '경기/전체'), row: 0, column: 1, figures: figures(3210) },
    { area: area('7090', '09000', '강원/전체'), row: 0, column: 2, figures: figures(388) },
    { area: area('7040', '04000', '인천/전체'), row: 1, column: 0, figures: figures(640) },
    { area: area('1000', '01000', '서울/전체'), row: 1, column: 1, figures: figures(1852) },
    { area: area('7100', '10000', '충북/전체'), row: 1, column: 2, figures: figures(96) },
    { area: area('7140', '14000', '경북/전체'), row: 1, column: 3, figures: figures(402) },
    { area: area('7110', '11000', '충남/전체'), row: 2, column: 0, figures: figures(120) },
    { area: area('7170', '17000', '세종/전체'), row: 2, column: 1, figures: figures(18) },
    { area: area('7060', '06000', '대전/전체'), row: 2, column: 2, figures: figures(720) },
    { area: area('2200', '03000', '대구/전체'), row: 2, column: 3, figures: figures(905) },
    { area: area('7070', '07000', '울산/전체'), row: 2, column: 4, figures: figures(210) },
    { area: area('1200', '12000', '전북/전체'), row: 3, column: 1, figures: figures(1104) },
    { area: area('4900', '15000', '경남/전체'), row: 3, column: 3, figures: figures(1131) },
    { area: area('2100', '02000', '부산/전체'), row: 3, column: 4, figures: figures(1490) },
    { area: area('1800', '18000', '전남광주/전체'), row: 4, column: 1, figures: figures(2010) },
    { area: area('7160', '16000', '제주/전체'), row: 5, column: 0, figures: figures(230) }
  ],
  grids: [
    { sido: area('4900', '15000', '경남/전체'), whole: figures(176), tiles: tilesOf(GYEONGNAM) },
    { sido: area('1800', '18000', '전남광주/전체'), whole: figures(14), tiles: tilesOf(JEONNAM) }
  ],
  unplaced: [{ area: area('7004', '05000', '광주/전체'), figures: figures(0) }],
  period: { fromKst: '2026-11-20', throughKst: '2026-12-19' },
  meta: {
    lineage: {
      buildId: '5301',
      sourceReleaseId: null,
      calcVersion: 'mart-r13',
      computedAt: '2026-12-19T01:20:00Z',
      coverage: null,
      regionScheme: 'eat:eligibility-area'
    },
    calculationVersion: 'area-tile-map-1',
    sampleCount: 4870
  }
};

/** 내 지역 → 그 지역을 넣는 내 사업장 수. 김해 다섯, 양산 넷, 경남 전체 하나, 광산구 셋, 북구 둘. */
export const myAreaBusinessCounts: ReadonlyMap<string, number> = new Map([
  ['4901', 5],
  ['4903', 4],
  ['4900', 1],
  ['8060', 3],
  ['8063', 2]
]);

const FIRMS = [
  '대성푸드',
  '한빛식품',
  '푸른유통',
  '경남축산',
  '동원축산',
  '청솔푸드',
  '미래식자재',
  '가야유통',
  '바다수산',
  '진영농산',
  '새벽식품',
  '하나로푸드'
] as const;

export const areaAwardsResponse: MyAreaAwardsV1Response = {
  period: { fromDate: '2026-11-20', throughDate: '2026-12-19' },
  businesses: FIRMS.map((_, index) => ({
    businessId: String(index + 1),
    areaSource: 'past-bids' as const
  })),
  areas: [
    { area: area('4901', '15653', '경남/김해시'), inUse: true },
    { area: area('4903', '15659', '경남/양산시'), inUse: true }
  ],
  total: 329,
  rows: FIRMS.map((firm, index) => ({
    auctionId: String(9100 + index),
    openedAt: `2026-12-19T0${Math.max(0, 1 - Math.floor(index / 6))}:${String(50 - index * 4).padStart(2, '0')}:00Z`,
    organization: { organizationId: String(400 + index), label: `김해${index + 1}초등학교` },
    displayBidNo: `2026-${1200 + index}`,
    title: '12월 식재료 구매',
    eligibilityAreas: [
      area(
        index % 3 === 0 ? '4903' : '4901',
        index % 3 === 0 ? '15659' : '15653',
        index % 3 === 0 ? '경남/양산시' : '경남/김해시'
      )
    ],
    winner: index === 4 ? null : { supplierPartyId: String(70 + index), name: firm },
    participantCount: 60 + index,
    awardedRate: {
      value: `87.${String(2000 + index * 371).padStart(4, '0')}`,
      unit: 'percentage-points'
    }
  })),
  nextCursor: null,
  meta: {
    asOf: '2026-12-19T02:00:00Z',
    calculationVersion: 'ledger-3',
    roundSummaryBuildId: '5301'
  }
};
