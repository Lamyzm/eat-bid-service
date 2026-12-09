/**
 * @module 책임: 운영자가 둘러보는 업체의 머리 줄 — 이름·사업자번호·같은 번호로 투찰한 다른 eaT 업체·값 종류별 공고 수 — 를 업체 장부와
 * 검색 후보에서 만든다(#403).
 *
 * 사업자번호 하나가 eaT 업체 여럿으로 이어지면 어느 쪽이 그 사업장인지 우리가 고르지 않는다. 같은 번호의 업체를 모두 늘어놓고 운영자가
 * 고르게 한다.
 */
import type { OperatorFirmCandidate, OperatorFirmLedgerV1Response } from '@/api/operator';
import { firmName, presentFirmOption } from '@/capabilities/operator-firm-browse';
import { businessNumberDisplay } from '@/shared/lib/business-number-display';

import { buildReviewRoute, type ReviewRoute, type TrendMonths } from '@/app/(workspace)/review/_utils/review-search';

export interface SameNumberFirm {
  readonly firmId: string;
  readonly name: string;
  readonly href: ReviewRoute;
  /** "마지막 개찰 2026년 11월 28일 · 김해시 공고"다. 같은 번호 업체는 이름도 같기 쉬워 이 줄로 가른다. */
  readonly latest: string | null;
  /** 지금 보는 업체다. */
  readonly current: boolean;
}

export interface FirmHead {
  readonly firmId: string;
  readonly name: string;
  /** "123-45-67890"이다. 관측된 번호가 없거나, 이름이 없어 번호가 이미 이름 자리에 섰으면 null이다. */
  readonly businessNumber: string | null;
  /** 같은 사업자번호로 투찰한 eaT 업체 전부(이 업체 포함)다. 이 업체 하나뿐이면 비어 있다. */
  readonly sameNumber: readonly SameNumberFirm[];
  /** 장부 창(12달) 안에서 넣은 공고 중 학습 값·계산식 값이 있던 공고 수다. */
  readonly learned: number;
  readonly formula: number;
}

export function presentFirmHead(
  ledger: OperatorFirmLedgerV1Response,
  candidates: readonly OperatorFirmCandidate[],
  months: TrendMonths
): FirmHead {
  const firm = ledger.firm;
  const number = firm.businessNumber;
  const same =
    number === null ? [] : candidates.filter((candidate) => candidate.businessNumber === number);
  // 검색이 이 업체를 못 돌려줘도(후보 상한) 이 업체는 늘 목록에 선다.
  const withSelf: readonly OperatorFirmCandidate[] = same.some(
    (candidate) => candidate.supplierPartyId === firm.supplierPartyId
  )
    ? same
    : [{ ...firm, lastOpenedAt: null, latestEligibilityAreas: null }, ...same];
  const count = (kind: 'learned' | 'formula') =>
    ledger.rows.filter((row) => row.eatbid.state === 'value' && row.eatbid.kind === kind).length;
  return {
    firmId: firm.supplierPartyId,
    name: firmName(firm),
    businessNumber:
      number === null || firm.supplierLabel === null ? null : businessNumberDisplay(number),
    sameNumber:
      withSelf.length < 2
        ? []
        : withSelf.map((candidate) => ({
            firmId: candidate.supplierPartyId,
            name: firmName(candidate),
            href: buildReviewRoute({ months, business: null, firm: candidate.supplierPartyId }),
            latest: presentFirmOption(candidate).latest,
            current: candidate.supplierPartyId === firm.supplierPartyId
          })),
    learned: count('learned'),
    formula: count('formula')
  };
}
