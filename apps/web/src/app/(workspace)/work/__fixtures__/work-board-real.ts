// 넣을 공고를 확정 시안 core9 work.html과 나란히 찍는 화면 대조 전용 표본이다(#1106). 시험 표본(`work-board.ts`)은 줄마다 기초금액·값이
// 같아 시안과 견줄 수 없어서 따로 둔다. 사업장은 열두 곳이고 이름은 2026-12 운영 DB의 낙찰 업체 실명(짧은 것·긴 것 섞음)이다 — 고객
// 배정은 싣지 않는다. 학교는 김해·양산 실제 학교, 기초금액·하한율(88/90)·품목·값은 줄마다 다르게 정해진 수로 만든다(난수 아님).
// 브라우저 대조는 fixture 서버를 `EATBID_FIXTURE_WORK_SAMPLE=real`(지역 미정 없음) 또는 `real-unset`(두 곳 지역 미정)으로 띄워 쓴다.
import type {
  BidBoardBusinessAreaWire,
  BidBoardBusinessCellWire,
  BidBoardRowWire,
  BidBoardValueCellWire,
  MyBidBoardFacetsV1Response,
  RegisteredBusiness
} from '@eatbid/contracts/api/v1/me';

import { GIMHAE, WORK_AS_OF, YANGSAN, kst } from './work-board';

const NAMES = [
  '대성푸드',
  '주식회사 진성푸드',
  '하나푸드',
  '(주)정원푸드서비스',
  '원우식품',
  '농업회사법인 호천식품(주)',
  '다산푸드',
  '다해유통 주식회사',
  '신일유통',
  '농업회사법인(주)대성식품팔도맛김치',
  '케이에이치푸드',
  '안성축산업협동조합'
] as const;

/** 검증번호가 맞는 합성 사업자등록번호다(901-00-0xxxx). 실제 납품업체의 번호를 쓰지 않는다. */
function businessNumber(index: number): string {
  const head = `9010003${String(index).padStart(2, '0')}`;
  const weights = [1, 3, 7, 1, 3, 7, 1, 3, 5];
  const digits = [...head].map(Number);
  const sum = digits.reduce((total, digit, at) => total + digit * weights[at]!, 0);
  const check = (10 - ((sum + Math.floor((digits[8]! * 5) / 10)) % 10)) % 10;
  return `${head}${check}`;
}

export const REAL_BUSINESSES: readonly RegisteredBusiness[] = NAMES.map((name, index) => ({
  businessId: String(index + 201),
  businessNumber: businessNumber(index),
  registeredAt: '2026-11-02T01:00:00Z',
  supplier: { kind: 'linked', supplierPartyId: String(index + 8001) },
  location: null,
  supplierLabel: name
}));

/** 사업장마다 넣는 지역이다. 홀수 차례는 김해만, 짝수 차례는 김해·양산. `unset`이면 마지막 두 곳은 지역 미정이다. */
export function realBusinessAreas(unset: boolean): readonly BidBoardBusinessAreaWire[] {
  return REAL_BUSINESSES.map((business, index) => ({
    registeredBusinessId: business.businessId,
    source: unset && index >= 10 ? 'unset' : 'past-bids',
    eligibilityAreas: unset && index >= 10 ? [] : index % 2 === 0 ? [GIMHAE, YANGSAN] : [GIMHAE]
  }));
}

/** 마감 시각, 학교, 품목 묶음이다. 한 학교가 품목별로 공고를 여럿 내면 이어진 줄이 된다. */
const NOTICES: readonly (readonly [string, string, readonly string[], 'G' | 'Y'])[] = [
  ['08:00', '김해삼방고등학교', ['품목 모름', '육류', '수산물'], 'G'],
  ['08:00', '김해외동초등학교', ['수산물'], 'G'],
  ['09:00', '김해여자고등학교', ['농산물, 김치류', '육류', '수산물'], 'G'],
  ['09:00', '양산중학교', ['육류'], 'Y'],
  ['09:00', '김해분성고등학교', ['농산물'], 'G'],
  ['09:00', '김해율산초등학교', ['육류, 가금류', '수산물'], 'G'],
  ['09:00', '양산여자고등학교', ['품목 모름', '육류'], 'Y'],
  ['09:30', '김해모산초등학교', ['가금류'], 'G'],
  ['10:00', '김해대청고등학교', ['품목 모름', '육류', '수산물'], 'G'],
  ['10:00', '김해합성초등학교', ['육류'], 'G'],
  ['10:00', '양산제일고등학교', ['농산물', '육류'], 'Y'],
  ['10:00', '김해봉황초등학교', ['김치류'], 'G'],
  ['10:00', '김해율하고등학교', ['육류, 가금류', '수산물'], 'G'],
  ['10:00', '김해삼계중학교', ['육류'], 'G'],
  ['12:00', '양산중앙중학교', ['수산물'], 'Y'],
  ['13:00', '김해구산중학교', ['육류'], 'G']
];

/** 정해진 수열로 0 이상 `range` 미만의 정수를 낸다. 같은 입력이면 늘 같은 값이라 사진을 다시 찍어도 같다. */
function pick(seed: number, range: number): number {
  return ((seed * 7919 + 104_729) % 9973) % range;
}

function position(base: bigint, seed: number) {
  // 89.900~90.230% 사이 소수 셋째 자리까지. 금액은 기초금액 × 비율을 원 단위로 내린다.
  const thousandths = 89_900 + pick(seed, 331);
  const rate = `${Math.floor(thousandths / 1000)}.${String(thousandths % 1000).padStart(3, '0')}0`;
  const amount = (base * BigInt(thousandths)) / BigInt(100_000);
  return {
    amount: { amount: `${amount}.00`, currency: 'KRW' as const },
    baseRelativeRate: { value: rate, unit: 'percentage-points' as const }
  };
}

function cellOf(
  business: number,
  rowSeed: number,
  base: bigint,
  floor88: boolean,
  inArea: boolean,
  unset: boolean
): BidBoardValueCellWire {
  if (unset && business >= 10) return { state: 'not-receiving', reason: 'area-unset' };
  if (!inArea) return { state: 'out-of-area' };
  if (floor88) return { state: 'not-offered' };
  const seed = rowSeed * 31 + business;
  const kind = pick(seed, 20);
  if (kind === 0) return { state: 'not-computed' };
  if (kind <= 2)
    return {
      state: 'value',
      method: 'national-rule',
      position: position(base, seed),
      nationalReason: kind === 1 ? { reason: 'few-bids', bidCount: 2 } : { reason: 'first-item' }
    };
  return {
    state: 'value',
    method: kind % 2 === 0 ? 'learned' : 'market-pick',
    position: position(base, seed),
    nationalReason: null
  };
}

function rows(unset: boolean): readonly BidBoardRowWire[] {
  const out: BidBoardRowWire[] = [];
  let seed = 0;
  for (const [time, school, items, area] of NOTICES) {
    for (const item of items) {
      seed += 1;
      const auctionId = String(7_700_000 + seed);
      const base = BigInt(2_000_000 + pick(seed, 58) * 1_000_000 + pick(seed + 3, 997) * 1000);
      const floor88 = item === '품목 모름' || pick(seed, 7) === 0;
      const cells: BidBoardBusinessCellWire[] = REAL_BUSINESSES.map((business, index) => ({
        registeredBusinessId: business.businessId,
        cell: cellOf(index, seed, base, floor88, area === 'G' || index % 2 === 0, unset)
      }));
      out.push({
        auctionId,
        closesAt: kst('2026-12-14', time),
        organizationLabel: school,
        title: `${school} ${item} 구매`,
        itemLabel: item,
        displayBidNo: `E26121${auctionId}-0`,
        baseAmount: { amount: `${base}.00`, currency: 'KRW' },
        floorRate: { value: floor88 ? '88.000' : '90.000', unit: 'percentage-points' },
        bidCount: 20 + pick(seed, 40),
        observedAt: WORK_AS_OF,
        rule: null,
        market: null,
        businessCells: cells
      });
    }
  }
  return out;
}

export const REAL_ROWS = rows(false);
export const REAL_ROWS_UNSET = rows(true);

/** 공고별 참가제한지역이다. 표본의 학교 글자가 아니라 묶음의 지역 기호로 정했다. */
export const REAL_ROW_AREAS: Readonly<Record<string, string>> = Object.fromEntries(
  REAL_ROWS.map((row) => [
    row.auctionId,
    (row.organizationLabel ?? '').startsWith('양산') ? YANGSAN.codeValueId : GIMHAE.codeValueId
  ])
);

export function realFacets(unset: boolean): MyBidBoardFacetsV1Response {
  const source = unset ? REAL_ROWS_UNSET : REAL_ROWS;
  const count = (id: string) =>
    source.filter((row) =>
      (row.businessCells ?? []).some(
        (entry) =>
          entry.registeredBusinessId === id &&
          entry.cell.state !== 'out-of-area' &&
          entry.cell.state !== 'not-receiving'
      )
    ).length;
  return {
    asOf: WORK_AS_OF,
    openAuctionBuildId: '10',
    total: source.length,
    byBusiness: REAL_BUSINESSES.map((business) => ({
      businessId: business.businessId,
      count: count(business.businessId)
    })),
    byArea: [
      {
        eligibilityAreaId: GIMHAE.codeValueId,
        count: source.filter((row) => REAL_ROW_AREAS[row.auctionId] === GIMHAE.codeValueId).length
      },
      {
        eligibilityAreaId: YANGSAN.codeValueId,
        count: source.filter((row) => REAL_ROW_AREAS[row.auctionId] === YANGSAN.codeValueId).length
      }
    ],
    byItem: [
      { item: '육류', count: source.filter((row) => row.itemLabel?.includes('육류')).length },
      { item: '수산물', count: source.filter((row) => row.itemLabel?.includes('수산물')).length },
      { item: '농산물', count: source.filter((row) => row.itemLabel?.includes('농산물')).length }
    ],
    byDue: [{ due: 'today', count: source.length }]
  };
}
