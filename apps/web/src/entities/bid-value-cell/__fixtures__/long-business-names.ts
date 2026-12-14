import type { BidBoardValueCellWire } from '@eatbid/contracts/api/v1/me';

/**
 * 화면 조각(넣을 공고 값 칸·공고 상세 이름표)이 넘침·겹침을 재는 긴 업체 실명 10곳이다. eaT 낙찰 업체 실명(2026-12 운영 DB
 * `supplier_party`)에서 공백·괄호·`주식회사`·영문이 섞인 가장 긴 이름을 골랐다. 고객 배정은 싣지 않는다(PDR-0010).
 */
export const LONG_BUSINESS_NAMES = [
  '평창영월정선축산업협동조합 하나로마트 정선점',
  '수원화성오산축산업협동조합 축산물유통센타',
  '안양지구축산업협동조합(축산물유통사업장)',
  '농업회사법인 주식회사 경북로컬푸드센터',
  '광양농협 로컬푸드직매장 하나로마트 본점',
  '대구시지정한우전문판매점(그린축산식품)',
  '한국농협김치조합공동사업법인 전남지사',
  '헬스앤케어(Health&Care)부산티엠에스(TMS)',
  '농업회사법인 소백산한돈포크 주식회사',
  '(주)안심푸드에프엠비 농업회사법인'
] as const;

const position = (amount: string, rate: string) => ({
  amount: { amount, currency: 'KRW' as const },
  baseRelativeRate: { value: rate, unit: 'percentage-points' as const }
});

/**
 * 긴 이름 10곳에 서버 값 칸 갈래를 모두 한 번 이상 붙인 표본이다. 값이 나오는 곳 여섯(학습·이번 달·전국 값 둘), 계산 전·이용권 없음,
 * 지역 미정 하나·이 공고 지역 밖 하나. 사업장 id는 등록 id 꼴(선행 0 없는 10진 글)이다.
 */
const CELLS: readonly BidBoardValueCellWire[] = [
  {
    state: 'value',
    method: 'learned',
    position: position('48213500', '90.1125'),
    nationalReason: null
  },
  {
    state: 'value',
    method: 'market-pick',
    position: position('48190000', '90.0684'),
    nationalReason: null
  },
  {
    state: 'value',
    method: 'national-rule',
    position: position('48177200', '90.0442'),
    nationalReason: { reason: 'few-bids', bidCount: 3 }
  },
  {
    state: 'value',
    method: 'national-rule',
    position: position('48177200', '90.0442'),
    nationalReason: { reason: 'first-item' }
  },
  {
    state: 'value',
    method: 'learned',
    position: position('48230100', '90.1437'),
    nationalReason: null
  },
  {
    state: 'value',
    method: 'market-pick',
    position: position('48190000', '90.0684'),
    nationalReason: null
  },
  { state: 'not-computed' },
  { state: 'no-pass' },
  { state: 'not-receiving', reason: 'area-unset' },
  { state: 'out-of-area' }
];

export const LONG_NAME_CELLS = LONG_BUSINESS_NAMES.map((name, index) => ({
  registeredBusinessId: String(index + 101),
  name,
  cell: CELLS[index] ?? { state: 'not-computed' as const }
}));
