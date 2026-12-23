/** 홈 전국 칸의 시험이 쓰는 응답 조각이다. 이름은 지어낸 것이다. 기준 시각은 2026-11-23(월) 10:42 KST다. */
import type { IntakeOpeningsV1Response, RecentNoticesRead, RecentResultsRead } from '@/api/intake';

export const AS_OF = '2026-11-23T01:42:00Z';
const BUILD_ID = '11111111-1111-4111-8111-111111111111';

type Rows = Extract<IntakeOpeningsV1Response, { kind: 'rows' }>;
type SidoRow = Rows['bySido']['sidos'][number];

const region = (id: string, label: string) => ({
  codeValueId: id,
  code: id,
  scheme: 'eat.notice-region',
  label
});

const lineage = { buildId: BUILD_ID } as Rows['meta']['lineage'];

export function sidoRow(
  id: string,
  label: string,
  count: number,
  shapeKeys: SidoRow['shapeKeys']
): SidoRow {
  return { sido: region(id, label), shapeKeys, count };
}

/** 시안의 2026-11-23 개찰 3,567건 가운데 시도별 수다. 전남과 광주는 eaT 공고지역에서 `전남광주` 하나다. */
export const NATIONAL_SIDOS: readonly SidoRow[] = [
  sidoRow('41', '경기', 669, ['gyeonggi']),
  sidoRow('11', '서울', 511, ['seoul']),
  sidoRow('26', '부산', 386, ['busan']),
  sidoRow('45', '전북', 384, ['north-jeolla']),
  sidoRow('48', '경남', 327, ['south-gyeongsang']),
  sidoRow('46', '전남광주', 315, ['south-jeolla', 'gwangju']),
  sidoRow('28', '인천', 188, ['incheon']),
  sidoRow('27', '대구', 164, ['daegu']),
  sidoRow('47', '경북', 131, ['north-gyeongsang']),
  sidoRow('42', '강원', 118, ['gangwon']),
  sidoRow('44', '충남', 104, ['south-chungcheong']),
  sidoRow('43', '충북', 92, ['north-chungcheong']),
  sidoRow('30', '대전', 71, ['daejeon']),
  sidoRow('31', '울산', 58, ['ulsan']),
  sidoRow('36', '세종', 29, ['sejong']),
  sidoRow('50', '제주', 20, ['jeju'])
];

export function openingsResponse(input: Partial<Rows> = {}): Rows {
  return {
    kind: 'rows',
    day: '2026-11-23',
    today: true,
    total: 3567,
    bySido: { sidos: [...NATIONAL_SIDOS], unknownRegionCount: 0 },
    meta: { asOf: AS_OF, lineage, calculationVersion: 'intake-openings-v1' },
    ...input
  };
}

type NoticeRow = RecentNoticesRead['recent']['rows'][number];
type ResultRow = RecentResultsRead['recent']['rows'][number];

const base = {
  runId: null,
  runRowCount: 1,
  arrivedAt: '2026-11-23T01:30:00Z',
  organization: { organizationId: '900', label: '새봄초등학교' },
  title: null,
  displayBidNo: null,
  region: { sido: region('48', '경남'), sigungu: null },
  baseAmount: { amount: '4326580.00', currency: 'KRW' },
  floorRate: null
} as const;

export function noticeWire(input: Partial<NoticeRow> = {}): NoticeRow {
  return {
    ...base,
    auctionAttemptId: '101',
    itemLabel: '육류',
    closesAt: null,
    opensAt: '2026-11-24T02:00:00Z',
    ...input
  };
}

export function resultWire(input: Partial<ResultRow> = {}): ResultRow {
  return {
    ...base,
    auctionAttemptId: '201',
    openedAt: '2026-11-23T00:00:00Z',
    winner: { supplierPartyId: '7001', label: '주식회사 가나푸드' },
    awardedBidRate: { value: '88.1270', unit: 'percentage-points' } as ResultRow['awardedBidRate'],
    listCount: 167,
    ...input
  };
}

export function noticesRead(
  recent: Partial<RecentNoticesRead['recent']> = {},
  asked: Partial<RecentNoticesRead['asked']> = {}
): RecentNoticesRead {
  return {
    asked: { sido: null, item: null, q: '', ...asked },
    recent: { total: 0, rows: [], lastNoticeDay: null, ...recent },
    bySido: { sidos: [], unknownRegionCount: 0 },
    meta: { asOf: AS_OF, lineage } as RecentNoticesRead['meta']
  };
}

export function resultsRead(
  recent: Partial<RecentResultsRead['recent']> = {},
  sido: string | null = null
): RecentResultsRead {
  return {
    asked: { sido },
    recent: { total: 0, rows: [], ...recent },
    meta: { asOf: AS_OF, lineage } as RecentResultsRead['meta']
  };
}
