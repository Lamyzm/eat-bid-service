/**
 * @module 책임: 성적 화면의 두 조회(등록 사업장·사업장별 공고 장부)를 주입받아 실행하고, 사업장 없음·연결된 사업장 없음·조회 실패·
 * 성적(사업장마다 지난 석 달 판과 달별 추이)을 화면 상태 하나로 모은다.
 *
 * 조회 함수를 주입받는 이유는 RSC의 서버 요청과 시험이 같은 조립을 지나게 하려는 것이다. 실패를 던지지 않고 상태로 돌려주는 이유는
 * 상태마다 사용자가 할 일이 달라서다. 장부는 진행 중인 달을 뺀 앞 12달을 읽는다 — 성적은 끝난 달만 세고, 12달 보기가 가장 길다.
 */
import { Temporal } from '@eatbid/domain';

import type { BusinessAuctionLedgerRead, MyBusinessesRead } from '@/api/account/server';
import { closedMonths } from '@/entities/auction-ledger/utils/ledger-score';

import { presentReport, reportPeriod, type BusinessReport } from './_report/utils/present-report';
import { presentTrend, type TrendView } from './_trend/utils/present-trend';
import {
  DEFAULT_TREND_MONTHS,
  TREND_MONTHS,
  buildReviewRoute,
  type ReviewSearch,
  type TrendOption
} from './_utils/review-search';

/** 장부 창의 달 수다. 계약이 한 번에 싣는 최대(12달)이고, 12달 보기가 이만큼을 쓴다. */
const LEDGER_MONTHS = 12;

export interface BusinessBoard {
  readonly report: BusinessReport;
  readonly trend: TrendView;
}

export interface ReviewBoard {
  readonly kind: 'ready';
  /** 위 석 달 칸의 기간 "9월부터 11월"이다. */
  readonly rangeText: string;
  readonly trendOptions: readonly TrendOption[];
  readonly businesses: readonly BusinessBoard[];
  /** 제목 옆 "오늘 2026년 12월 7일 월요일"이다. */
  readonly todayText: string;
}

export type ReviewView =
  | ReviewBoard
  | { readonly kind: 'no-business' }
  | { readonly kind: 'unlinked' }
  | { readonly kind: 'failed' };

interface Dependencies {
  readonly search: ReviewSearch;
  /** 오늘 KST 날짜(`2026-12-07`)다. */
  readonly today: string;
  readonly readBusinesses: () => Promise<MyBusinessesRead>;
  readonly readLedger: (input: {
    readonly businessId: string;
    readonly fromMonth: string;
    readonly throughMonth: string;
  }) => Promise<BusinessAuctionLedgerRead>;
}

/** 원본 업체로 이어진 사업장만 장부가 있다. 이름이 관측되지 않았으면 등록 순번으로 부른다(결과 화면과 같은 규칙). */
function linkedBusinesses(read: Extract<MyBusinessesRead, { kind: 'businesses' }>) {
  return read.response.businesses.flatMap((business, index) =>
    business.supplier.kind === 'linked'
      ? [
          {
            businessId: business.businessId,
            name: business.supplierLabel ?? `${index + 1}번 사업장`
          }
        ]
      : []
  );
}

const WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일'] as const;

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

export async function loadReviewPage(dependencies: Dependencies): Promise<ReviewView> {
  try {
    const today = Temporal.PlainDate.from(dependencies.today);
    const current = today.toPlainYearMonth();
    const listed = await dependencies.readBusinesses();
    if (listed.kind !== 'businesses') return { kind: 'failed' };
    if (listed.response.businesses.length === 0) return { kind: 'no-business' };
    const businesses = linkedBusinesses(listed);
    if (businesses.length === 0) return { kind: 'unlinked' };
    const window = reviewLedgerWindow(current);
    const reads = await Promise.all(
      businesses.map(async (business) => ({
        business,
        read: await dependencies.readLedger({ businessId: business.businessId, ...window })
      }))
    );
    // 목록을 읽은 뒤 지운 사업장은 그 사업장만 뺀다.
    const ledgers = reads.flatMap(({ business, read }) =>
      read.kind === 'ledger' ? [{ ...business, rows: read.response.rows }] : []
    );
    if (ledgers.length === 0) return { kind: 'unlinked' };
    const period = reportPeriod(current);
    const months = dependencies.search.months ?? DEFAULT_TREND_MONTHS;
    return {
      kind: 'ready',
      rangeText: period.rangeText,
      trendOptions: TREND_MONTHS.map((option) => ({
        months: option,
        href: buildReviewRoute(option),
        selected: option === months
      })),
      businesses: ledgers.map((ledger) => ({
        report: presentReport(ledger, period, current),
        trend: presentTrend(ledger.rows, current, months)
      })),
      todayText: todayText(today)
    };
  } catch {
    return { kind: 'failed' };
  }
}
