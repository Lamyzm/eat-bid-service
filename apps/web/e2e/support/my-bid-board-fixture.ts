/**
 * @module 책임: 넣을 공고 한 장(getMyBidBoard) 하나만 재현하는 브라우저 검증 전용 fixture 응답기다. 제품 코드는 import하지 않는다.
 *
 * 표본은 넣을 공고 표시 테스트가 쓰는 것과 같다. 사업장 지역(`businessAreas`)은 서버처럼 `areaBasis=business`일 때만 싣는다(#419).
 * 운영자가 `firm`으로 업체 하나를 둘러보면 같은 공고에 그 업체의 `browse`를 실어 돌려주고, 모르는 업체는 404다(#251). `include=firm-cell`이면
 * 서버처럼 줄마다 업체 칸(`firmCell`)을 싣는다(#963) — 하한 90% 공고는 그 업체의 학습 값(이번 달 맞춤과 다른 값), 하한 88%는 드리지 않는
 * 값이다. 화면이 맞춤 칸이 아니라 이 칸을 그리는지 보려고 일부러 맞춤 값과 다르게 둔다. `include=external-bid-id`이면 줄마다 eaT 공고 id를 싣는다(#1446).
 */
import {
  myBidBoardV1Operations,
  myBidBoardV1ResponseSchema,
  type BidBoardRowWire
} from '@eatbid/contracts/api/v1/me';

import { board } from '../../src/app/(workspace)/work/__fixtures__/bid-board';
import { BROWSE_FIRM, OTHER_FIRM } from './operator-firms-fixture';

const operation = myBidBoardV1Operations.getMyBidBoard;

const area = (codeValueId: string, code: string, label: string) => ({
  codeValueId,
  code,
  scheme: 'eat:eligibility-area',
  label
});

/** 둘러볼 수 있는 업체다. 두 곳을 두어 업체를 바꿔 가며 보는 길을 검증한다. */
const BROWSE: Record<
  string,
  { firm: typeof BROWSE_FIRM | typeof OTHER_FIRM; eligibilityAreas: ReturnType<typeof area>[] }
> = {
  [BROWSE_FIRM.supplierPartyId]: {
    firm: BROWSE_FIRM,
    eligibilityAreas: [area('4901', '15653', '경남/김해시')]
  },
  [OTHER_FIRM.supplierPartyId]: {
    firm: OTHER_FIRM,
    eligibilityAreas: [area('4902', '15611', '경남/창원시'), area('4900', '15000', '경남/전체')]
  }
};

/** 업체의 학습 값이다. 공고마다 다르고 이번 달 맞춤 한 장(모든 공고 같은 값)과 다르다. */
function firmCellOf(row: BidBoardRowWire): BidBoardRowWire['firmCell'] {
  if (row.floorRate?.value === '88.000') return { state: 'not-offered' };
  if (row.baseAmount === null) return { state: 'not-computed' };
  const offset = Number(BigInt(row.auctionId) % BigInt(9));
  const rate = `88.${String(5870 - offset * 113).padStart(4, '0')}`;
  const units = BigInt(rate.replace('.', ''));
  const base = BigInt(row.baseAmount.amount.replace('.00', ''));
  return {
    state: 'value',
    method: 'learned',
    position: {
      amount: { amount: `${((base * units) / BigInt(1_000_000)).toString()}.00`, currency: 'KRW' },
      baseRelativeRate: { value: rate, unit: 'percentage-points' }
    },
    nationalReason: null
  };
}

export function myBidBoardResponse(request: Request): Response | undefined {
  const url = new URL(request.url);
  if (url.pathname !== operation.openApiPath) return undefined;
  const firm = url.searchParams.get('firm');
  const { businessAreas, ...withoutAreas } = board;
  if (firm === null) {
    const own =
      url.searchParams.get('areaBasis') === 'business'
        ? { ...withoutAreas, businessAreas }
        : withoutAreas;
    return Response.json(myBidBoardV1ResponseSchema.parse(own));
  }
  const browse = BROWSE[firm];
  if (browse === undefined) {
    const problem = operation.problemResponses[404].schema.parse({
      type: 'about:blank',
      title: '업체를 찾을 수 없음',
      status: 404,
      code: 'NOT_FOUND',
      requestId: 'fixture-request-firm-404'
    });
    return Response.json(problem, { status: 404 });
  }
  const include = url.searchParams.getAll('include');
  const rows = withoutAreas.rows.map((row) => ({
    ...row,
    ...(include.includes('firm-cell') ? { firmCell: firmCellOf(row) } : {}),
    ...(include.includes('external-bid-id')
      ? { externalBidId: `9${row.auctionId.slice(-11).padStart(11, '0')}` }
      : {})
  }));
  return Response.json(myBidBoardV1ResponseSchema.parse({ ...withoutAreas, rows, browse }));
}
