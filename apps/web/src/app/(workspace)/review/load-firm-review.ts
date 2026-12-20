/**
 * @module 책임: 운영자가 둘러보는 eaT 업체 하나의 성적(#403)을 업체 장부와 같은 번호 업체 검색으로 조립한다. 판은 사장님 사업장 판과
 * 같은 셈(`presentReport`·`presentTrend`)을 지나고, 머리 줄만 운영자 것이다.
 *
 * 사장님 사업장 목록을 읽지 않는다. 영업 상대처럼 이 계정에 등록되지 않은 업체도 보기 때문이다. 같은 번호 업체 검색이 실패해도 판은 선다 —
 * 성적 판은 업체 장부 하나로 서기 때문이다. 다만 머리 줄은 같은 번호 업체를 확인하지 못했다고 말한다. 다시 계산한 성적 칸(#444)도 같은
 * 까닭으로 읽기 실패가 판을 넘어뜨리지 않는다.
 */
import type { Temporal } from '@eatbid/domain';

import type {
  OperatorFirmCandidate,
  OperatorFirmLedgerRead,
  OperatorFirmSearchV1Response
} from '@/api/operator/server';
import {
  checkRangeOf,
  loadFirmCheck,
  type FirmCheckInput
} from '@/capabilities/operator-firm-review';
import { presentReport, type ReportPeriod } from '@/entities/auction-ledger/utils/present-report';
import { presentTrend } from '@/entities/auction-ledger/utils/present-trend';

import { presentCheckRange } from './_check/utils/check-range';
import { presentFirmHead, presentValueKinds } from './_firm/utils/present-firm';
import { buildReviewRoute, TREND_MONTHS, type TrendMonths } from './_utils/review-search';
import type { ReviewBoard, ReviewView } from './load-review-page';

export interface FirmReviewInput {
  readonly firmId: string;
  readonly months: TrendMonths;
  readonly current: Temporal.PlainYearMonth;
  readonly period: ReportPeriod;
  readonly todayText: string;
  readonly window: { readonly fromMonth: string; readonly throughMonth: string };
  /** 다시 계산한 성적의 개찰 달 범위 주소 값이다(#1041). */
  readonly checkSearch?: { readonly checkFrom?: string | null; readonly checkTo?: string | null };
  readonly readFirmLedger: (input: {
    readonly supplierPartyId: string;
    readonly fromMonth: string;
    readonly throughMonth: string;
  }) => Promise<OperatorFirmLedgerRead>;
  readonly searchFirms: (q: string) => Promise<OperatorFirmSearchV1Response>;
  readonly listCheckTargets: FirmCheckInput['listTargets'];
  readonly readCheckScore: FirmCheckInput['readScore'];
}

async function sameNumberCandidates(
  businessNumber: string | null,
  searchFirms: FirmReviewInput['searchFirms']
): Promise<readonly OperatorFirmCandidate[] | null> {
  if (businessNumber === null) return [];
  const found = await searchFirms(businessNumber).catch(() => null);
  return found === null ? null : found.firms;
}

export async function loadFirmReview(input: FirmReviewInput): Promise<ReviewView> {
  const { firmId, months } = input;
  const base = {
    kind: 'ready' as const,
    rangeText: input.period.rangeText,
    trendOptions: TREND_MONTHS.map((option) => ({
      months: option,
      href: buildReviewRoute({ months: option, business: null, firm: firmId }),
      selected: option === months
    })),
    // 둘러보는 동안 내 사업장 고르개를 두지 않는다. 고르면 둘러보기를 빠져나가야 하는데 그 길은 업체 막대의 `내 업체로` 하나다.
    choices: [],
    todayText: input.todayText
  };
  const read = await input.readFirmLedger({ supplierPartyId: firmId, ...input.window });
  if (read.kind === 'forbidden') return { kind: 'forbidden' };
  if (read.kind === 'not-found')
    return { ...base, focus: { kind: 'firm-missing' } } satisfies ReviewBoard;
  const ledger = read.response;
  const range = checkRangeOf(input.current, input.checkSearch ?? {});
  const [candidates, check] = await Promise.all([
    sameNumberCandidates(ledger.firm.businessNumber, input.searchFirms),
    loadFirmCheck({
      supplierPartyId: firmId,
      businessNumber: ledger.firm.businessNumber,
      listTargets: input.listCheckTargets,
      readScore: input.readCheckScore,
      range,
      current: input.current
    })
  ]);
  const head = presentFirmHead(ledger, candidates, months);
  return {
    ...base,
    focus: {
      kind: 'firm',
      head,
      check,
      checkRange: presentCheckRange({ current: input.current, range, firmId, trendMonths: months }),
      board: {
        report: presentReport(
          { businessId: `firm-${firmId}`, name: head.name, rows: ledger.rows },
          input.period,
          input.current
        ),
        trend: presentTrend(ledger.rows, input.current, months),
        valueKinds: presentValueKinds(ledger.rows, input.period.months)
      }
    }
  };
}
