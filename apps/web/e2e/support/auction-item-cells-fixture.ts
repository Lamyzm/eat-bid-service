/** @module 책임: 공고 칸 요약 조회(getAuctionItemCells) 하나만 재현하는 브라우저 검증 전용 fixture 응답기다. 상세 화면의 비슷한 공고 판을 그리려면 이 응답이 필요하다. */
import {
  auctionItemCellsV1ResponseSchema,
  auctionV1Operations
} from '@eatbid/contracts/api/v1/auctions';

const operation = auctionV1Operations.itemCells;
const CELLS_PATH_PATTERN = new RegExp(
  `^${operation.openApiPath.replace('{auctionId}', '([^/]+)')}$`
);

/** 참가제한지역이 둘인 공고다. 지역 고르개가 보이는지 본다. */
export const TWO_AREA_AUCTION_ID = '9001';
/** 참가제한지역을 모르는 공고다. */
const AREA_UNKNOWN_AUCTION_ID = '9105';

const rate = (value: string) => ({ value, unit: 'percentage-points' as const });
const statistics = (amount: string, bidders: number) => ({
  medianBaseAmount: { amount, currency: 'KRW' as const },
  medianBidderCount: bidders
});
const AREAS = {
  '15653': {
    codeValueId: '15653',
    code: '15653',
    scheme: 'eat:eligibility-area',
    label: '경남/김해시'
  },
  '15670': {
    codeValueId: '15670',
    code: '15670',
    scheme: 'eat:eligibility-area',
    label: '경남/양산시'
  }
} as const;

const SCHOOL_PERIOD = { from: '2025-12-01', to: '2026-11-30' };

const META = {
  build: {
    buildId: '629',
    sourceReleaseId: null,
    calcVersion: 'r13',
    computedAt: '2026-12-09T11:40:05Z',
    coverage: 'complete',
    regionScheme: null
  }
};

/**
 * 김해는 운영 mart에서 하한 90%·2026년 9~11월 개찰을 읽은 공고 수와 가운데 값이다(2026-12-10, 칸 일부만). 양산은 같은 꼴에 숫자만
 * 줄인 합성 값이다. 업체 이름은 싣지 않는다.
 */
function cells(areaId: keyof typeof AREAS) {
  const small = areaId === '15670';
  return {
    kind: 'cells',
    area: AREAS[areaId],
    areas: [AREAS['15653'], AREAS['15670']],
    floorRate: rate('90.000'),
    period: { from: '2026-09-01', to: '2026-11-30' },
    auctionItems: { kind: 'items', items: ['육류'] },
    cells: [
      {
        items: { kind: 'items', items: ['육류'] },
        matchesAuction: true,
        roundCount: small ? 31 : 112,
        statistics: statistics('10074500.00', small ? 21 : 68)
      },
      {
        items: { kind: 'items', items: ['육류', '가금류'] },
        matchesAuction: false,
        roundCount: small ? 40 : 141,
        statistics: statistics('7793700.00', small ? 22 : 68)
      },
      {
        items: { kind: 'no-item-restriction' },
        matchesAuction: false,
        roundCount: small ? 18 : 81,
        statistics: statistics('8641900.00', small ? 20 : 69)
      },
      {
        items: { kind: 'items', items: ['수산물'] },
        matchesAuction: false,
        roundCount: 16,
        statistics: statistics('3770080.00', 5)
      },
      {
        items: { kind: 'items', items: ['가금류', '가공식품'] },
        matchesAuction: false,
        roundCount: 1,
        statistics: null
      }
    ],
    areaTotal: {
      roundCount: small ? 106 : 351,
      statistics: statistics('9808480.00', small ? 21 : 68)
    },
    unknownItemRoundCount: 0
  };
}

/** 이 operation 경로가 아니면 null을 돌려줘 호출부가 다음 route로 넘어가게 한다. */
export function auctionItemCellsResponse(request: Request): Response | null {
  const url = new URL(request.url);
  const match = url.pathname.match(CELLS_PATH_PATTERN);
  if (!match) return null;
  const auctionId = decodeURIComponent(match[1]!);
  if (auctionId === AREA_UNKNOWN_AUCTION_ID) {
    return Response.json(
      auctionItemCellsV1ResponseSchema.parse({
        // 지역을 몰라도 학교 층은 선다. 이 학교는 앞선 공고가 하나도 없다(첫 공고).
        organization: {
          period: SCHOOL_PERIOD,
          counts: { roundCount: 0, statistics: null },
          priorRoundCount: 0
        },
        result: { kind: 'area-unobserved' },
        meta: META
      })
    );
  }
  const area = url.searchParams.get('area') ?? '15653';
  if (area !== '15653' && area !== '15670') {
    return Response.json(
      { type: 'about:blank', status: 400, code: 'VALIDATION_ERROR' },
      { status: 400 }
    );
  }
  return Response.json(
    auctionItemCellsV1ResponseSchema.parse({
      organization: {
        period: SCHOOL_PERIOD,
        counts: { roundCount: 14, statistics: statistics('2659000.00', 4) },
        priorRoundCount: 60
      },
      result: cells(area),
      meta: META
    })
  );
}
