/**
 * @module 책임: 운영자가 둘러보는 업체의 머리 줄(이름·사업자번호·같은 번호로 투찰한 다른 eaT 업체)과 판의 값 종류별 공고 수를 업체 장부와
 * 검색 후보에서 만든다(#403).
 *
 * 사업자번호 하나가 eaT 업체 여럿으로 이어지면 어느 쪽이 그 사업장인지 우리가 고르지 않는다. 같은 번호의 업체를 모두 늘어놓고 운영자가
 * 고르게 한다.
 */
import type {
  OperatorFirmCandidate,
  OperatorFirmLedgerRowWire,
  OperatorFirmLedgerV1Response
} from '@/api/operator';
import { firmName, presentFirmOption } from '@/capabilities/operator-firm-browse';
import { comparedRows } from '@/entities/auction-ledger/utils/ledger-score';
import { businessNumberDisplay } from '@/shared/lib/business-number-display';

import {
  buildReviewRoute,
  type ReviewRoute,
  type TrendMonths
} from '@/app/(workspace)/review/_utils/review-search';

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
  /** 같은 사업자번호로 투찰한 eaT 업체 전부(이 업체 포함)다. 이 업체 하나뿐이거나 확인하지 못했으면 비어 있다. */
  readonly sameNumber: readonly SameNumberFirm[];
  /**
   * 같은 번호 업체 검색이 실패했다. 빈 목록을 "이 업체 하나뿐"으로 읽으면 번호 하나가 eaT 업체 둘로 이어진 사실이 소리 없이 사라지므로
   * 확인하지 못했다는 것을 따로 든다.
   */
  readonly sameNumberUnchecked: boolean;
}

/** eatbid 값이 선 공고를 값 종류로 나눈 수다. 운영자 판만 학습 값과 계산식 값을 가른다(ADR 0089 결정 7). */
export interface ValueKindTally {
  readonly learned: number;
  readonly formula: number;
}

export interface FirmValueKinds {
  /** 위 석 달 칸(eatbid 값 합계 줄)이 센 달들의 값 종류다. */
  readonly report: ValueKindTally;
  /** `2026-09` 달마다의 값 종류다. 값이 선 공고가 없는 달은 없다. */
  readonly byMonth: Readonly<Record<string, ValueKindTally>>;
}

/** 합계 줄 머리 `낙찰 · N 중`과 같은 줄(견준 공고)만 센다. 유찰·결과 모름까지 세면 라벨 합이 N을 넘는다. */
function tallyOf(rows: readonly OperatorFirmLedgerRowWire[]): ValueKindTally {
  let learned = 0;
  let formula = 0;
  for (const row of comparedRows(rows)) {
    if (row.eatbid.state !== 'value') continue;
    if (row.eatbid.kind === 'learned') learned += 1;
    else formula += 1;
  }
  return { learned, formula };
}

/**
 * 합계 줄과 달 줄이 어떤 값으로 셈했는지 값 종류별 공고 수로 낸다. 같은 판에 학습 값과 계산식 값이 섞이면 성적이 한 방법의 것이 아니므로
 * 운영자가 숫자를 영업에 옮기기 전에 그 섞임이 보여야 한다.
 */
export function presentValueKinds(
  rows: readonly OperatorFirmLedgerRowWire[],
  reportMonths: readonly string[]
): FirmValueKinds {
  const months = new Set(reportMonths);
  const byMonth: Record<string, ValueKindTally> = {};
  for (const month of new Set(rows.map((row) => row.openedMonth))) {
    const tally = tallyOf(rows.filter((row) => row.openedMonth === month));
    if (tally.learned + tally.formula > 0) byMonth[month] = tally;
  }
  return { report: tallyOf(rows.filter((row) => months.has(row.openedMonth))), byMonth };
}

export function presentFirmHead(
  ledger: OperatorFirmLedgerV1Response,
  /** 같은 번호 업체 검색 결과다. 검색이 실패했으면 null이다. */
  found: readonly OperatorFirmCandidate[] | null,
  months: TrendMonths
): FirmHead {
  const candidates = found ?? [];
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
  return {
    firmId: firm.supplierPartyId,
    name: firmName(firm),
    businessNumber:
      number === null || firm.supplierLabel === null ? null : businessNumberDisplay(number),
    sameNumberUnchecked: number !== null && found === null,
    sameNumber:
      withSelf.length < 2
        ? []
        : withSelf.map((candidate) => ({
            firmId: candidate.supplierPartyId,
            name: firmName(candidate),
            href: buildReviewRoute({ months, business: null, firm: candidate.supplierPartyId }),
            latest: presentFirmOption(candidate).latest,
            current: candidate.supplierPartyId === firm.supplierPartyId
          }))
  };
}
