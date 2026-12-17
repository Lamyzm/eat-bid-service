/**
 * @module 책임: 성적 화면의 두 조회(등록 사업장·사업장별 공고 장부)를 주입받아 실행하고(운영자가 업체를 고르면 업체 성적 조립에 넘기고), 사업장 없음·연결된 사업장 없음·조회 실패·
 * 성적(사업장 고르개와, 전체면 사업장마다 한 줄 요약·사업장 하나면 그 사업장의 지난 석 달 판과 달별 추이)을 화면 상태 하나로 모은다.
 *
 * 조회 함수를 주입받는 이유는 RSC의 서버 요청과 시험이 같은 조립을 지나게 하려는 것이다. 실패를 던지지 않고 상태로 돌려주는 이유는
 * 상태마다 사용자가 할 일이 달라서다. 장부는 진행 중인 달을 뺀 앞 12달을 읽는다 — 성적은 끝난 달만 세고, 12달 보기가 가장 길다.
 * 사업장 하나를 고르면 그 사업장 장부만 읽는다. 사업장이 수십이어도 한 사업장 화면이 사업장 수만큼 느려지지 않게 한다.
 */
import { Temporal } from '@eatbid/domain';

import type { BusinessAuctionLedgerRead, MyBusinessesRead } from '@/api/account/server';
import { browseTargetOf } from '@/capabilities/operator-firm-browse';
import { closedMonths } from '@/entities/auction-ledger/utils/ledger-score';

import type { CheckRangeView } from './_check/utils/check-range';
import type { FirmCheck } from './_check/utils/present-check';
import type { FirmHead, FirmValueKinds } from './_firm/utils/present-firm';
import { presentReport, reportPeriod, type BusinessReport } from './_report/utils/present-report';
import { presentTrend, type TrendView } from './_trend/utils/present-trend';
import {
  DEFAULT_TREND_MONTHS,
  TREND_MONTHS,
  buildReviewRoute,
  type ReviewRoute,
  type ReviewSearch,
  type TrendMonths,
  type TrendOption
} from './_utils/review-search';
import { loadFirmReview, type FirmReviewInput } from './load-firm-review';

/** 장부 창의 달 수다. 계약이 한 번에 싣는 최대(12달)이고, 12달 보기가 이만큼을 쓴다. */
const LEDGER_MONTHS = 12;

export interface BusinessBoard {
  readonly report: BusinessReport;
  readonly trend: TrendView;
  /** 운영자 업체 판만 싣는다. 사장님 판은 값 종류를 가르지 않는다(ADR 0089 결정 7). */
  readonly valueKinds?: FirmValueKinds;
}

/** 사업장 고르개의 칸 하나다. 첫 칸이 전체(`businessId` null)다. */
export interface BusinessChoice {
  readonly businessId: string | null;
  readonly label: string;
  readonly href: ReviewRoute;
  readonly selected: boolean;
}

/** 전체 요약 표의 한 줄이다. 누르면 그 사업장으로 들어간다. */
export interface SummaryRow {
  readonly report: BusinessReport;
  readonly href: ReviewRoute;
}

export type ReviewFocus =
  | { readonly kind: 'all'; readonly rows: readonly SummaryRow[] }
  | { readonly kind: 'business'; readonly board: BusinessBoard }
  /** 주소의 사업장이 내 사업장 목록에 없다(지웠거나 잘못 옮겨 적은 주소). */
  | { readonly kind: 'missing'; readonly allHref: ReviewRoute }
  /** 운영자가 둘러보는 eaT 업체 하나의 판이다(#403). */
  | {
      readonly kind: 'firm';
      readonly head: FirmHead;
      readonly check: FirmCheck;
      /** 다시 계산한 성적의 기간 단추와 고른 범위다(#1041). */
      readonly checkRange: CheckRangeView;
      readonly board: BusinessBoard;
    }
  /** 주소의 업체 번호가 eaT 업체에 없거나 형식이 틀렸다. */
  | { readonly kind: 'firm-missing' };

export interface ReviewBoard {
  readonly kind: 'ready';
  /** 위 석 달 칸의 기간 "9월부터 11월"이다. */
  readonly rangeText: string;
  readonly trendOptions: readonly TrendOption[];
  /** 사업장이 하나면 고를 것이 없어 비어 있다. */
  readonly choices: readonly BusinessChoice[];
  readonly focus: ReviewFocus;
  /** 제목 옆 "오늘 2026년 12월 7일 월요일"이다. */
  readonly todayText: string;
}

export type ReviewView =
  | ReviewBoard
  | { readonly kind: 'no-business' }
  | { readonly kind: 'unlinked' }
  | { readonly kind: 'forbidden' }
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
  /**
   * 운영자일 때만 준다. 없으면 주소의 `firm`을 읽지 않고 내 사업장 성적을 그린다 — 권한의 권위는 서버 guard이고, 화면은 운영자가 아닌
   * 계정에 업체 조회를 보내지 않는다.
   */
  readonly operator?: Pick<
    FirmReviewInput,
    'readFirmLedger' | 'searchFirms' | 'listCheckTargets' | 'readCheckScore'
  > | null;
}

interface LinkedBusiness {
  readonly businessId: string;
  readonly name: string;
}

type Selection =
  | { readonly kind: 'all' }
  | { readonly kind: 'business'; readonly business: LinkedBusiness }
  | { readonly kind: 'missing' };

/** 원본 업체로 이어진 사업장만 장부가 있다. 이름이 관측되지 않았으면 등록 순번으로 부른다(결과 화면과 같은 규칙). */
function linkedBusinesses(
  read: Extract<MyBusinessesRead, { kind: 'businesses' }>
): readonly LinkedBusiness[] {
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

/**
 * 주소에 사업장이 없으면 사업장이 여럿일 때 전체, 하나뿐이면 그 사업장이다 — 하나뿐인데 전체 표를 먼저 보이면 같은 숫자를 한 번 더
 * 눌러야 본다. 주소의 id가 목록에 없으면 `missing`이다. 목록과 정확히 같은 id만 받으므로 형식이 틀린 값이 서버로 가지 않는다.
 */
function selectionOf(businesses: readonly LinkedBusiness[], asked: string | null): Selection {
  const only = businesses.length === 1 ? businesses[0] : undefined;
  if (asked === null)
    return only === undefined ? { kind: 'all' } : { kind: 'business', business: only };
  const found = businesses.find((business) => business.businessId === asked);
  return found === undefined ? { kind: 'missing' } : { kind: 'business', business: found };
}

function choicesOf(
  businesses: readonly LinkedBusiness[],
  selection: Selection,
  months: TrendMonths
): readonly BusinessChoice[] {
  if (businesses.length < 2) return [];
  const selectedId = selection.kind === 'business' ? selection.business.businessId : null;
  return [
    {
      businessId: null,
      label: '전체',
      href: buildReviewRoute({ months, business: null }),
      selected: selection.kind === 'all'
    },
    ...businesses.map((business) => ({
      businessId: business.businessId,
      label: business.name,
      href: buildReviewRoute({ months, business: business.businessId }),
      selected: business.businessId === selectedId
    }))
  ];
}

export async function loadReviewPage(dependencies: Dependencies): Promise<ReviewView> {
  try {
    const today = Temporal.PlainDate.from(dependencies.today);
    const current = today.toPlainYearMonth();
    const firm =
      dependencies.operator == null ? null : browseTargetOf(dependencies.search.firm ?? null);
    if (dependencies.operator != null && firm !== null && firm.kind !== 'own') {
      const months = dependencies.search.months ?? DEFAULT_TREND_MONTHS;
      const period = reportPeriod(current);
      if (firm.kind === 'invalid')
        return {
          kind: 'ready',
          rangeText: period.rangeText,
          trendOptions: [],
          choices: [],
          todayText: todayText(today),
          focus: { kind: 'firm-missing' }
        };
      return await loadFirmReview({
        ...dependencies.operator,
        firmId: firm.firmId,
        months,
        current,
        period,
        todayText: todayText(today),
        window: reviewLedgerWindow(current),
        checkSearch: { checkFrom: dependencies.search.checkFrom, checkTo: dependencies.search.checkTo }
      });
    }
    const listed = await dependencies.readBusinesses();
    if (listed.kind === 'forbidden') return { kind: 'forbidden' };
    if (listed.kind !== 'businesses') return { kind: 'failed' };
    if (listed.response.businesses.length === 0) return { kind: 'no-business' };
    const businesses = linkedBusinesses(listed);
    if (businesses.length === 0) return { kind: 'unlinked' };
    const months = dependencies.search.months ?? DEFAULT_TREND_MONTHS;
    const selection = selectionOf(businesses, dependencies.search.business);
    const period = reportPeriod(current);
    // 기간 고르개는 주소의 사업장을 그대로 싣는다. 사업장이 하나뿐인 화면은 사업장 없는 주소를 유지한다.
    const asked = selection.kind === 'business' ? dependencies.search.business : null;
    const base = {
      kind: 'ready' as const,
      rangeText: period.rangeText,
      trendOptions: TREND_MONTHS.map((option) => ({
        months: option,
        href: buildReviewRoute({ months: option, business: asked }),
        selected: option === months
      })),
      choices: choicesOf(businesses, selection, months),
      todayText: todayText(today)
    };
    const missing = {
      ...base,
      focus: { kind: 'missing', allHref: buildReviewRoute({ months, business: null }) }
    } satisfies ReviewBoard;
    if (selection.kind === 'missing') return missing;
    const window = reviewLedgerWindow(current);
    const targets = selection.kind === 'all' ? businesses : [selection.business];
    const reads = await Promise.all(
      targets.map(async (business) => ({
        business,
        read: await dependencies.readLedger({ businessId: business.businessId, ...window })
      }))
    );
    // 이 계정으로 볼 수 없는 장부가 있으면 다시 시도가 아니라 다른 계정이 할 일이다.
    if (reads.some(({ read }) => read.kind === 'forbidden')) return { kind: 'forbidden' };
    // 목록을 읽은 뒤 지운 사업장은 그 사업장만 뺀다.
    const ledgers = reads.flatMap(({ business, read }) =>
      read.kind === 'ledger' ? [{ ...business, rows: read.response.rows }] : []
    );
    if (selection.kind === 'all') {
      if (ledgers.length === 0) return { kind: 'unlinked' };
      return {
        ...base,
        focus: {
          kind: 'all',
          rows: ledgers.map((ledger) => ({
            report: presentReport(ledger, period, current),
            href: buildReviewRoute({ months, business: ledger.businessId })
          }))
        }
      };
    }
    const ledger = ledgers[0];
    if (ledger === undefined) return businesses.length === 1 ? { kind: 'unlinked' } : missing;
    return {
      ...base,
      focus: {
        kind: 'business',
        board: {
          report: presentReport(ledger, period, current),
          trend: presentTrend(ledger.rows, current, months)
        }
      }
    };
  } catch {
    return { kind: 'failed' };
  }
}
