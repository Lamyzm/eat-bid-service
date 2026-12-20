/**
 * @module 책임: 운영자가 둘러보는 eaT 업체 하나의 성적(#403)을 업체 장부와 같은 번호 업체 검색으로 조립해 화면 상태 하나로 모은다. 판은
 * 사장님 사업장 판과 같은 셈(`presentReport`·`presentTrend`)을 지나고, 머리 줄만 운영자 것이다. 옛 성적 화면의 업체 모드를 운영 업체 화면
 * 아래로 옮긴 것이다(#1176).
 *
 * 사장님 사업장 목록을 읽지 않는다. 영업 상대처럼 이 계정에 등록되지 않은 업체도 보기 때문이다. 같은 번호 업체 검색이 실패해도 판은 선다 —
 * 성적 판은 업체 장부 하나로 서기 때문이다. 다만 머리 줄은 같은 번호 업체를 확인하지 못했다고 말한다. 다시 계산한 성적 칸(#444)도 같은
 * 까닭으로 읽기 실패가 판을 넘어뜨리지 않는다.
 *
 * 조회 함수를 주입받는 이유는 RSC의 서버 요청과 시험이 같은 조립을 지나게 하려는 것이다. 장부는 진행 중인 달을 뺀 앞 12달을 읽는다 —
 * 성적은 끝난 달만 세고, 12달 보기가 가장 길다. 읽기 실패(5xx·시간 초과)는 던져 route의 `error.tsx`가 받는다.
 */
import { Temporal } from '@eatbid/domain';

import type {
  OperatorFirmCandidate,
  OperatorFirmLedgerRead,
  OperatorFirmSearchV1Response
} from '@/api/operator/server';
import {
  checkRangeOf,
  loadFirmCheck,
  type FirmCheck,
  type FirmCheckInput
} from '@/capabilities/operator-firm-review';
import { closedMonths } from '@/entities/auction-ledger/utils/ledger-score';
import {
  presentReport,
  reportPeriod,
  type BusinessReport
} from '@/entities/auction-ledger/utils/present-report';
import { presentTrend, type TrendView } from '@/entities/auction-ledger/utils/present-trend';

import { presentCheckRange, type CheckRangeView } from './_check/utils/check-range';
import {
  presentFirmHead,
  presentValueKinds,
  type FirmHead,
  type FirmValueKinds
} from './_firm/utils/present-firm';
import {
  buildReviewRoute,
  DEFAULT_TREND_MONTHS,
  TREND_MONTHS,
  type ReviewSearch,
  type TrendOption
} from './_utils/review-search';

/** 장부 창의 달 수다. 계약이 한 번에 싣는 최대(12달)이고, 12달 보기가 이만큼을 쓴다. */
const LEDGER_MONTHS = 12;

const WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일'] as const;

export interface FirmBoard {
  readonly report: BusinessReport;
  readonly trend: TrendView;
  /** 운영자 업체 판만 값 종류(학습 값·계산식 값)를 가른다. 사장님 판은 가르지 않는다(ADR 0089 결정 7). */
  readonly valueKinds: FirmValueKinds;
}

export interface FirmReviewBoard {
  readonly kind: 'firm';
  /** 위 석 달 칸의 기간 "9월부터 11월"이다. */
  readonly rangeText: string;
  readonly trendOptions: readonly TrendOption[];
  /** 제목 옆 "오늘 2026년 12월 7일 월요일"이다. */
  readonly todayText: string;
  readonly head: FirmHead;
  readonly check: FirmCheck;
  /** 다시 계산한 성적의 기간 단추와 고른 범위다(#1041). */
  readonly checkRange: CheckRangeView;
  readonly board: FirmBoard;
}

export type FirmReviewView =
  | FirmReviewBoard
  /** 이 계정으로 볼 수 없다. 운영 틀이 먼저 운영자를 가리지만 서버 guard가 권위라 따로 든다. */
  | { readonly kind: 'forbidden' }
  /** 주소의 업체가 eaT 업체에 없다. 화면은 404로 보낸다. */
  | { readonly kind: 'not-found' };

export interface FirmReviewInput {
  readonly firmId: string;
  readonly search: ReviewSearch;
  /** 오늘 KST 날짜(`2026-12-07`)다. 시계는 부르는 쪽이 한 번 정한다. */
  readonly today: string;
  readonly readFirmLedger: (input: {
    readonly supplierPartyId: string;
    readonly fromMonth: string;
    readonly throughMonth: string;
  }) => Promise<OperatorFirmLedgerRead>;
  readonly searchFirms: (q: string) => Promise<OperatorFirmSearchV1Response>;
  readonly listCheckTargets: FirmCheckInput['listTargets'];
  readonly readCheckScore: FirmCheckInput['readScore'];
}

function todayText(today: Temporal.PlainDate): string {
  return `오늘 ${today.year}년 ${today.month}월 ${today.day}일 ${WEEKDAYS[today.dayOfWeek - 1]}요일`;
}

/** 진행 중인 달을 뺀 앞 12달 창이다. */
export function reviewLedgerWindow(current: Temporal.PlainYearMonth): {
  readonly fromMonth: string;
  readonly throughMonth: string;
} {
  const months = closedMonths(current, LEDGER_MONTHS);
  return {
    fromMonth: (months[0] ?? current).toString(),
    throughMonth: (months[months.length - 1] ?? current).toString()
  };
}

async function sameNumberCandidates(
  businessNumber: string | null,
  searchFirms: FirmReviewInput['searchFirms']
): Promise<readonly OperatorFirmCandidate[] | null> {
  if (businessNumber === null) return [];
  const found = await searchFirms(businessNumber).catch(() => null);
  return found === null ? null : found.firms;
}

export async function loadFirmReview(input: FirmReviewInput): Promise<FirmReviewView> {
  const { firmId } = input;
  const today = Temporal.PlainDate.from(input.today);
  const current = today.toPlainYearMonth();
  const months = input.search.months ?? DEFAULT_TREND_MONTHS;
  const period = reportPeriod(current);
  const read = await input.readFirmLedger({
    supplierPartyId: firmId,
    ...reviewLedgerWindow(current)
  });
  if (read.kind === 'forbidden') return { kind: 'forbidden' };
  if (read.kind === 'not-found') return { kind: 'not-found' };
  const ledger = read.response;
  const range = checkRangeOf(current, input.search);
  const [candidates, check] = await Promise.all([
    sameNumberCandidates(ledger.firm.businessNumber, input.searchFirms),
    loadFirmCheck({
      supplierPartyId: firmId,
      businessNumber: ledger.firm.businessNumber,
      listTargets: input.listCheckTargets,
      readScore: input.readCheckScore,
      range,
      current
    })
  ]);
  const head = presentFirmHead(ledger, candidates, months);
  return {
    kind: 'firm',
    rangeText: period.rangeText,
    trendOptions: TREND_MONTHS.map((option) => ({
      months: option,
      href: buildReviewRoute({ firmId, months: option }),
      selected: option === months
    })),
    todayText: todayText(today),
    head,
    check,
    checkRange: presentCheckRange({ current, range, firmId, trendMonths: months }),
    board: {
      report: presentReport(
        { businessId: `firm-${firmId}`, name: head.name, rows: ledger.rows },
        period,
        current
      ),
      trend: presentTrend(ledger.rows, current, months),
      valueKinds: presentValueKinds(ledger.rows, period.months)
    }
  };
}
