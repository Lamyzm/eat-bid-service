import type { OperatorSeatAccount, OperatorSeatsV1Response } from '@/api/operator';

type Area = OperatorSeatsV1Response['areaGroups'][number]['sido'];

export const SEATS_AS_OF = '2027-01-01T03:00:00Z';

/** 표본 지역이다. code value id를 코드와 다르게 두어, 둘을 섞어 쓰면 시험이 진다. */
export const areaOf = (code: string, label: string): Area => ({
  codeValueId: `9${code}`,
  scheme: 'eat:eligibility-area',
  code,
  label
});

export const BUSAN = areaOf('02000', '부산/전체');
export const GYEONGNAM = areaOf('15000', '경남/전체');
export const GIMHAE = areaOf('15653', '경남/김해시');
export const CHANGWON = areaOf('15714', '경남/창원시');
export const NAMHAE = areaOf('15801', '경남/남해군');
export const UIRYEONG = areaOf('15802', '경남/의령군');

export const seatAccount = (
  workspaceId: string,
  text: string,
  over: Partial<OperatorSeatAccount> = {}
): OperatorSeatAccount => ({
  accountSeatId: `7${workspaceId}`,
  workspaceId,
  name: { kind: 'operator', text },
  active: true,
  addedAt: '2026-12-31T01:00:00Z',
  ...over
});

/** 부산 전체와 경남 네 곳이다. 김해시 육류에 홍길동만 있고, 의령군은 최근 1년 공고가 없다. 서버처럼 코드 차례로 둔다. */
export function seatsResponse(
  over: Partial<OperatorSeatsV1Response> = {}
): OperatorSeatsV1Response {
  return {
    areaGroups: [
      { sido: BUSAN, areas: [BUSAN] },
      { sido: GYEONGNAM, areas: [GIMHAE, CHANGWON, NAMHAE, UIRYEONG] }
    ],
    occupied: [
      { areaCodeValueId: GIMHAE.codeValueId, item: '육류', accounts: [seatAccount('12', '홍길동')] }
    ],
    auctionCounts: {
      period: { fromKst: '2026-01-01', throughKst: '2026-12-31' },
      lineage: {
        buildId: '901',
        sourceReleaseId: '00000000-0000-4000-8000-000000000001',
        calcVersion: 'v1',
        computedAt: SEATS_AS_OF,
        coverage: null,
        regionScheme: 'eat:eligibility-area'
      },
      areas: [
        { areaCodeValueId: BUSAN.codeValueId, auctionCount: 1200 },
        { areaCodeValueId: GIMHAE.codeValueId, auctionCount: 340 },
        { areaCodeValueId: NAMHAE.codeValueId, auctionCount: 12 },
        { areaCodeValueId: UIRYEONG.codeValueId, auctionCount: 0 },
        { areaCodeValueId: CHANGWON.codeValueId, auctionCount: 560 }
      ]
    },
    asOf: SEATS_AS_OF,
    ...over
  };
}
