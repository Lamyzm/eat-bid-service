/**
 * @module 책임: 월별 보고가 셈할 공고의 정의 — 장부 줄 꼴, 낙찰방식 (eaT, 낙찰방식, `003`)과 결과·금액·eatbid 값 조건, 셈 밖 까닭과 그 말 — 를
 * 소유한다(PDR-0018 결정 1·§1.1, #1147). 낙찰방식이 관측되지 않은 공고는 최저가 낙찰이라고 추측하지 않고 따로 센다(AGENTS 3).
 */
import type { AuctionLedgerRowWire } from '@eatbid/contracts/api/v1/me';
import { CODE_SCHEME_NAMES } from '@eatbid/contracts/atoms/code-scheme-names';

/** 월별 보고가 세는 낙찰방식이다. 이름은 화면 글일 뿐이고 고르는 열쇠는 체계와 코드다(AGENTS 2·6). */
const LOWEST_PRICE_AWARD = { scheme: CODE_SCHEME_NAMES.awardMethod, code: '003' } as const;

export type ReportRow = Pick<
  AuctionLedgerRowWire,
  | 'auctionId'
  | 'openedAt'
  | 'openedMonth'
  | 'organization'
  | 'floor'
  | 'outcome'
  | 'own'
  | 'eatbid'
  | 'awardMethod'
>;

/** 셈 밖 까닭이다. 순서는 먼저 걸리는 것부터다 — 한 공고는 까닭 하나로만 센다. */
export const EXCLUSION_REASONS = [
  'award-method-unknown',
  'not-lowest-price',
  'result-unknown',
  'failed',
  'no-amount',
  'outside-pass',
  'no-value'
] as const;
export type ExclusionReason = (typeof EXCLUSION_REASONS)[number];

export const EXCLUSION_WORD: Record<ExclusionReason, string> = {
  'award-method-unknown': '낙찰방식 모름',
  'not-lowest-price': '최저가 낙찰이 아닌 공고',
  'result-unknown': '결과 모름',
  failed: '유찰',
  'no-amount': '금액 없음',
  'outside-pass': '그때 값을 받을 수 없던 공고',
  'no-value': '그때 eatbid 값 없음'
};

/** 넣은 공고 하나가 셈에 드는지, 안 들면 그 까닭이다. 넣지 않은 공고는 부르지 않는다. */
export function exclusionOf(row: ReportRow): ExclusionReason | null {
  const method = row.awardMethod ?? null;
  if (method === null) return 'award-method-unknown';
  if (method.scheme !== LOWEST_PRICE_AWARD.scheme || method.code !== LOWEST_PRICE_AWARD.code)
    return 'not-lowest-price';
  if (row.outcome.state === 'undetermined') return 'result-unknown';
  if (row.outcome.state === 'failed') return 'failed';
  if (row.own?.value === null || row.own?.value === undefined) return 'no-amount';
  if (row.eatbid.state === 'none')
    return row.eatbid.reason === 'outside-pass' ? 'outside-pass' : 'no-value';
  return null;
}
