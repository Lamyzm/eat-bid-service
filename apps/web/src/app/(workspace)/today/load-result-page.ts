/**
 * @module 책임: 결과 화면의 두 조회(등록 사업장·사업장별 공고 장부)를 주입받아 실행하고, 사업장 없음·연결된 사업장 없음·조회 실패·
 * 결과(띠·기간·사업장 칸·공고 줄)를 화면 상태 하나로 모은다.
 *
 * 조회 함수를 주입받는 이유는 RSC의 서버 요청과 시험이 같은 조립을 지나게 하려는 것이다. 실패를 던지지 않고 상태로 돌려주는 이유는
 * 상태마다 사용자가 할 일이 달라서다. 장부는 언제나 오늘이 든 달까지 12달을 읽고, 보는 기간은 그 안에서 고른다.
 */
import { Temporal } from '@eatbid/domain';

import type { MyBusinessesRead } from '@/api/account/server';
import type { BusinessAuctionLedgerRead } from '@/api/account/server';

import type { BusinessLedger } from '@/entities/auction-ledger/utils/ledger-result';
import type { ResultSearch } from './_utils/result-search';
import { presentNotices, type NoticeLine } from './_notices/utils/present-notices';
import {
  inPeriod,
  kstDay,
  ledgerWindow,
  presentPeriod,
  type PeriodView
} from './_period/utils/present-period';
import { presentScore, type ScoreView } from './_score/utils/present-score';
import { presentSummary, type SummaryView } from './_summary/utils/present-summary';

export interface ResultBoard {
  readonly kind: 'ready';
  readonly score: ScoreView;
  readonly period: PeriodView;
  readonly summary: SummaryView;
  readonly notices: readonly NoticeLine[];
  /** 공고 줄 머리의 사업장 이름이다. 사업장 칸과 같은 순서다. */
  readonly names: readonly string[];
  /** 제목 옆 "오늘 2026년 12월 7일 월요일"이다. */
  readonly todayText: string;
}

export type ResultView =
  | ResultBoard
  | { readonly kind: 'no-business' }
  | { readonly kind: 'unlinked' }
  | { readonly kind: 'forbidden' }
  | { readonly kind: 'failed' };

interface Dependencies {
  readonly search: ResultSearch;
  /** 오늘 KST 날짜(`2026-12-07`)다. */
  readonly today: string;
  readonly readBusinesses: () => Promise<MyBusinessesRead>;
  readonly readLedger: (input: {
    readonly businessId: string;
    readonly fromMonth: string;
    readonly throughMonth: string;
  }) => Promise<BusinessAuctionLedgerRead>;
}

/** 원본 업체로 이어진 사업장만 장부가 있다. 이름이 관측되지 않았으면 등록 순번으로 부른다. */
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

function countsByDay(ledgers: readonly BusinessLedger[]): Map<string, number> {
  const seen = new Map<string, Set<string>>();
  for (const ledger of ledgers) {
    for (const row of ledger.rows) {
      const day = kstDay(row.openedAt);
      const auctions = seen.get(day) ?? new Set<string>();
      auctions.add(row.auctionId);
      seen.set(day, auctions);
    }
  }
  return new Map([...seen].map(([day, auctions]) => [day, auctions.size]));
}

const WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일'] as const;

function todayText(today: string): string {
  const day = Temporal.PlainDate.from(today);
  return `오늘 ${day.year}년 ${day.month}월 ${day.day}일 ${WEEKDAYS[day.dayOfWeek - 1]}요일`;
}

function present(ledgers: readonly BusinessLedger[], dependencies: Dependencies): ResultBoard {
  const period = presentPeriod(dependencies.search, dependencies.today, countsByDay(ledgers));
  const periodRows = ledgers.map((ledger) => ({
    ...ledger,
    rows: ledger.rows.filter((row) => inPeriod(kstDay(row.openedAt), period))
  }));
  return {
    kind: 'ready',
    score: presentScore(ledgers, dependencies.today),
    period,
    summary: presentSummary(periodRows, dependencies.search),
    notices: presentNotices(periodRows, dependencies.search, dependencies.today),
    names: ledgers.map((ledger) => ledger.name),
    todayText: todayText(dependencies.today)
  };
}

export async function loadResultPage(dependencies: Dependencies): Promise<ResultView> {
  try {
    const listed = await dependencies.readBusinesses();
    if (listed.kind === 'forbidden') return { kind: 'forbidden' };
    if (listed.kind !== 'businesses') return { kind: 'failed' };
    if (listed.response.businesses.length === 0) return { kind: 'no-business' };
    const businesses = linkedBusinesses(listed);
    if (businesses.length === 0) return { kind: 'unlinked' };
    const window = ledgerWindow(dependencies.today);
    const reads = await Promise.all(
      businesses.map(async (business) => ({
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
    if (ledgers.length === 0) return { kind: 'unlinked' };
    return present(ledgers, dependencies);
  } catch {
    return { kind: 'failed' };
  }
}
