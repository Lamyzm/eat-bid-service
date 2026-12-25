// 업체 둘러보기의 표시 시험과 지역 분석의 브라우저 검증이 함께 쓰는 표본이다. 학교 이름은 지어낸 것이다. 기준 시각은 2026-12-14(월) 07:30 KST, 사업장은 긴 실명 10곳(entity
// `bid-value-cell` 표본) 가운데 값이 나오는 곳 여덟과 넣을 지역이 미정인 곳 둘이다. 공고는 오늘 09:00·10:00 마감과 내일·모레 마감이다.
import type {
  BidBoardBusinessAreaWire,
  BidBoardBusinessCellWire,
  BidBoardRowWire,
  BidBoardValueCellWire,
  MyBidBoardV1Response,
  RegisteredBusiness
} from '@eatbid/contracts/api/v1/me';
import { Temporal } from '@eatbid/domain';

import { LONG_BUSINESS_NAMES } from '@/entities/bid-value-cell/__fixtures__/long-business-names';

import { board } from './bid-board';

type ConfirmedBoard = Extract<MyBidBoardV1Response, { regionPreference: 'confirmed' }>;

export const WORK_AS_OF = kst('2026-12-14', '07:30');

export function kst(date: string, time: string): string {
  return Temporal.PlainDateTime.from(`${date}T${time}`)
    .toZonedDateTime('Asia/Seoul')
    .toInstant()
    .toString();
}

const area = (codeValueId: string, code: string, label: string) => ({
  codeValueId,
  code,
  scheme: 'eat:eligibility-area' as const,
  label
});

const GIMHAE = area('4901', '15653', '경남 김해시');
const YANGSAN = area('4903', '15655', '경남 양산시');

/** 검증번호가 맞는 합성 사업자등록번호다. 실제 납품업체의 번호를 쓰지 않는다. */
const BUSINESS_NUMBERS = [
  '9000002009',
  '9000002014',
  '9000002028',
  '9000002033',
  '9000002047',
  '9000002052',
  '9000002066',
  '9000002071',
  '9000002085',
  '9000002090'
] as const;

/** 사업장 id는 101부터 등록 순이다. 109·110은 넣을 지역을 아직 정하지 않았다. */
export const WORK_BUSINESSES: readonly RegisteredBusiness[] = LONG_BUSINESS_NAMES.map(
  (name, index) => ({
    businessId: String(index + 101),
    businessNumber: BUSINESS_NUMBERS[index]!,
    registeredAt: '2026-11-02T01:00:00Z',
    supplier: { kind: 'linked', supplierPartyId: String(index + 7001) },
    location: null,
    supplierLabel: name
  })
);

export const WORK_BUSINESS_AREAS: readonly BidBoardBusinessAreaWire[] = WORK_BUSINESSES.map(
  (business, index) => ({
    registeredBusinessId: business.businessId,
    source: index >= 8 ? 'unset' : index === 7 ? 'operator' : 'past-bids',
    eligibilityAreas: index >= 8 ? [] : index % 2 === 0 ? [GIMHAE, YANGSAN] : [GIMHAE]
  })
);

const position = (rate: string) => ({
  amount: { amount: '48190000.00', currency: 'KRW' as const },
  baseRelativeRate: { value: rate, unit: 'percentage-points' as const }
});

/** 김해 공고의 사업장 칸이다. 셋은 값, 하나는 전국 값, 하나는 계산 전이고 지역 미정인 둘은 값이 나오지 않는다. */
function gimhaeCells(seed: number): readonly BidBoardBusinessCellWire[] {
  const cells: BidBoardValueCellWire[] = [
    {
      state: 'value',
      method: 'learned',
      position: position(`90.1${seed}25`),
      nationalReason: null
    },
    {
      state: 'value',
      method: 'market-pick',
      position: position(`90.0${seed}84`),
      nationalReason: null
    },
    {
      state: 'value',
      method: 'national-rule',
      position: position('90.0442'),
      nationalReason: { reason: 'few-bids', bidCount: 3 }
    },
    {
      state: 'value',
      method: 'market-pick',
      position: position(`90.0${seed}84`),
      nationalReason: null
    },
    {
      state: 'value',
      method: 'learned',
      position: position(`90.1${seed}37`),
      nationalReason: null
    },
    { state: 'value', method: 'market-pick', position: position('90.0684'), nationalReason: null },
    { state: 'not-computed' },
    {
      state: 'value',
      method: 'national-rule',
      position: position('90.0442'),
      nationalReason: { reason: 'first-item' }
    },
    { state: 'not-receiving', reason: 'area-unset' },
    { state: 'not-receiving', reason: 'area-unset' }
  ];
  return cells.map((cell, index) => ({
    registeredBusinessId: WORK_BUSINESSES[index]!.businessId,
    cell
  }));
}

/** 양산 공고에는 양산에 넣는 사업장(짝수 차례)만 값을 받고 나머지는 지역 밖이다. */
function yangsanCells(): readonly BidBoardBusinessCellWire[] {
  return WORK_BUSINESSES.map((business, index) => ({
    registeredBusinessId: business.businessId,
    cell:
      index >= 8
        ? { state: 'not-receiving', reason: 'area-unset' }
        : index % 2 === 0
          ? {
              state: 'value',
              method: 'market-pick',
              position: position('89.9925'),
              nationalReason: null
            }
          : { state: 'out-of-area' }
  }));
}

function notOfferedCells(): readonly BidBoardBusinessCellWire[] {
  return WORK_BUSINESSES.map((business, index) => ({
    registeredBusinessId: business.businessId,
    cell: index >= 8 ? { state: 'not-receiving', reason: 'area-unset' } : { state: 'not-offered' }
  }));
}

function row(
  auctionId: string,
  closesAt: string,
  organizationLabel: string,
  businessCells: readonly BidBoardBusinessCellWire[],
  extra: Partial<BidBoardRowWire> = {}
): BidBoardRowWire {
  return {
    auctionId,
    closesAt,
    organizationLabel,
    title: `${organizationLabel} 식재료 구매`,
    itemLabel: '육류',
    displayBidNo: `E2612${auctionId}-0`,
    baseAmount: { amount: '53500000.00', currency: 'KRW' },
    floorRate: { value: '90.000', unit: 'percentage-points' },
    bidCount: 41,
    observedAt: WORK_AS_OF,
    rule: null,
    market: null,
    businessCells: [...businessCells],
    ...extra
  };
}

export const WORK_ROWS: readonly BidBoardRowWire[] = [
  row('501', kst('2026-12-14', '09:00'), '가온초등학교', gimhaeCells(1)),
  row('502', kst('2026-12-14', '09:00'), '가온초등학교', gimhaeCells(2), {
    itemLabel: '육류 , 가금류'
  }),
  row('503', kst('2026-12-14', '09:00'), '나래고등학교', yangsanCells()),
  row('504', kst('2026-12-14', '10:00'), '다온고등학교', yangsanCells()),
  row('505', kst('2026-12-14', '10:00'), '라온중학교', notOfferedCells(), {
    floorRate: { value: '88.000', unit: 'percentage-points' }
  }),
  row('506', kst('2026-12-15', '10:00'), '마루여자고등학교', gimhaeCells(3)),
  row('507', kst('2026-12-16', '09:00'), '보람초등학교', gimhaeCells(4))
];

/** 공고마다 걸린 참가제한지역이다. 브라우저 검증의 fixture 서버가 지역 조건을 이것으로 거른다. */
export const WORK_ROW_AREAS: Readonly<Record<string, string>> = {
  '501': GIMHAE.codeValueId,
  '502': GIMHAE.codeValueId,
  '503': YANGSAN.codeValueId,
  '504': YANGSAN.codeValueId,
  '505': GIMHAE.codeValueId,
  '506': GIMHAE.codeValueId,
  '507': GIMHAE.codeValueId
};

export function workBoardResponse(rows: readonly BidBoardRowWire[] = WORK_ROWS): ConfirmedBoard {
  return {
    ...board,
    asOf: WORK_AS_OF,
    closesBeforeDate: '2027-01-13',
    businessAreas: [...WORK_BUSINESS_AREAS],
    rows: [...rows],
    truncated: false
  };
}
