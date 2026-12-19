/**
 * @module 책임: 결과 `내 공고` 목록 줄을 개찰 KST 날 묶음으로 나누고, 묶음 머리(날·공고 수·결과 갈래 수·접은 개찰 전 줄)와 같은 공고의
 * 둘째 사업장 줄 표시를 정한다.
 *
 * 개찰 전 줄(서버 `beforeOpening`, #1113)은 결과 칩 `개찰 전`을 고르기 전에는 목록에 늘어놓지 않고 오늘 묶음 끝의 `개찰 전 N건 · 다음
 * 개찰은 11:00` 한 줄로 접는다(확정 시안 core9 result.html) — 결과가 없는 줄이 결과 목록 맨 위를 차지하지 않게.
 */
import type { AuctionLedgerRowWire, MyAuctionLedgerRowWire } from '@eatbid/contracts/api/v1/me';
import { Temporal } from '@eatbid/domain';

import type { LiveGroup } from '@/capabilities/live-intake';
import { formatCount } from '@/shared/lib/number-format';

import { dayTitle, kstDay, kstTime } from '@/app/(workspace)/results/_utils/present-kst';

import { presentLedgerRow, type LedgerRowSource, type LedgerRowView } from './present-ledger-row';

export interface LedgerListRow extends LedgerRowView {
  readonly kind: 'row';
  /** 앞 줄과 같은 공고다. 학교·개찰·낙찰 칸을 비우고 꺾은 선을 둔다. */
  readonly continued: boolean;
}

/** 오늘 묶음 끝에 접은 개찰 전 한 줄 `개찰 전 15건 · 다음 개찰은 11:00`이다(core9 `sep` 줄). */
export interface LedgerFoldRow {
  readonly kind: 'fold';
  readonly key: string;
  readonly text: string;
  readonly continued: false;
}

export type LedgerListItem = LedgerListRow | LedgerFoldRow;

export interface LedgerGroupHead {
  readonly title: string;
  readonly count: string;
  readonly summary: string;
}

export interface LedgerGroupView extends LiveGroup<LedgerListItem> {
  readonly head: LedgerGroupHead;
}

const ORDER = [
  ['won', '낙찰'],
  ['above-floor', '하한 위'],
  ['below-floor', '하한미달'],
  ['failed', '유찰'],
  ['unknown', '결과 모름'],
  ['roster-pending', '명단 나오기 전']
] as const;

/** 서버 장부와 같은 차례다: 개찰 늦은 순, 같으면 공고 id 큰 순, 같은 공고 안은 사업장 차례. */
export function compareLedgerRows(
  left: AuctionLedgerRowWire,
  right: AuctionLedgerRowWire,
  businessOrder: ReadonlyMap<string, number>
): number {
  const opened = Temporal.Instant.compare(
    Temporal.Instant.from(right.openedAt),
    Temporal.Instant.from(left.openedAt)
  );
  if (opened !== 0) return opened;
  const auction = BigInt(right.auctionId) - BigInt(left.auctionId);
  if (auction !== BigInt(0)) return auction > BigInt(0) ? 1 : -1;
  return (businessOrder.get(left.businessId) ?? 0) - (businessOrder.get(right.businessId) ?? 0);
}

export interface LedgerGroupsInput {
  readonly rows: readonly MyAuctionLedgerRowWire[];
  /** 서버가 따로 실은 개찰 전 줄이다(묻지 않았으면 빈 배열). */
  readonly before: readonly AuctionLedgerRowWire[];
  /**
   * 결과 칩이다. `all`(전체)이면 개찰한 줄을 늘어놓고 오늘 묶음 끝에 개찰 전을 한 줄로 접는다. `filtered`(다른 결과 칩)면 접은 줄을 두지
   * 않는다(core9 `F.res === "all"`). `before`(개찰 전 칩)면 개찰 전 줄만 늘어놓는다.
   */
  readonly mode: 'all' | 'filtered' | 'before';
  readonly businessName: (businessId: string) => string;
  /** 오늘을 가르는 서버 시각이다(브라우저 시계를 쓰지 않는다). */
  readonly now: string;
  readonly businessOrder: ReadonlyMap<string, number>;
}

/** 묶음 머리의 결과 갈래 수다. 공고 하나는 가장 좋은 결과 한 갈래로만 센다. */
function summaryOf(rows: readonly MyAuctionLedgerRowWire[]): string {
  // 사업장 여럿이 넣은 공고는 가장 좋은 결과(결과 칩과 같은 차례)로 센다. 그래야 갈래 수의 합이 머리의 공고 수와 같다(#925 소리 내 읽기
  // 리뷰: 합이 안 맞으면 바로 걸린다).
  const best = new Map<string, number>();
  for (const row of rows) {
    const rank = ORDER.findIndex(([result]) => result === row.result);
    best.set(row.auctionId, Math.min(best.get(row.auctionId) ?? rank, rank));
  }
  return ORDER.flatMap(([, label], rank) => {
    const count = [...best.values()].filter((value) => value === rank).length;
    return count === 0 ? [] : [`${label} ${count}`];
  }).join(' · ');
}

/** 개찰 시각이 아직 오지 않은 줄이다. 서버가 읽은 뒤 시간이 흘러 개찰한 줄은 개찰 전으로 세우지 않는다. */
function aheadOf(before: readonly AuctionLedgerRowWire[], now: string): AuctionLedgerRowWire[] {
  return before.filter(
    (row) =>
      Temporal.Instant.compare(Temporal.Instant.from(row.openedAt), Temporal.Instant.from(now)) > 0
  );
}

/**
 * 오늘 남은 개찰 전을 접은 한 줄이다. 공고 × 사업장 줄로 센다 — 답 상자 `개찰 전 N건`·칩 `개찰 전 N`과 같은 단위라 한 화면에 두 수가
 * 서지 않는다.
 */
function foldedOf(
  before: readonly AuctionLedgerRowWire[],
  today: string,
  now: string
): string | null {
  const ahead = aheadOf(before, now)
    .filter((row) => kstDay(row.openedAt) === today)
    .toSorted((left, right) =>
      Temporal.Instant.compare(
        Temporal.Instant.from(left.openedAt),
        Temporal.Instant.from(right.openedAt)
      )
    );
  const first = ahead[0];
  if (first === undefined) return null;
  return `개찰 전 ${formatCount(ahead.length)} · 다음 개찰은 ${kstTime(first.openedAt)}`;
}

export function presentLedgerGroups({
  rows,
  before,
  mode,
  businessName,
  now,
  businessOrder
}: LedgerGroupsInput): readonly LedgerGroupView[] {
  const today = kstDay(now);
  const sources: readonly LedgerRowSource[] =
    mode === 'before'
      ? aheadOf(before, now)
          .toSorted((left, right) => compareLedgerRows(left, right, businessOrder))
          .map((row) => ({ kind: 'before-opening', row }))
      : rows.map((row) => ({ kind: 'opened', row }));
  const byDay = new Map<string, LedgerRowSource[]>();
  for (const source of sources) {
    const day = kstDay(source.row.openedAt);
    byDay.set(day, [...(byDay.get(day) ?? []), source]);
  }
  const folded = mode === 'all' ? foldedOf(before, today, now) : null;
  // 오늘 개찰한 줄이 아직 없어도 접은 개찰 전 한 줄은 오늘 묶음에 선다.
  if (folded !== null && !byDay.has(today)) byDay.set(today, []);
  return [...byDay]
    .toSorted(([left], [right]) => right.localeCompare(left))
    .map(([day, daySources]) => {
      const views = daySources.map((source) =>
        presentLedgerRow({ source, business: businessName(source.row.businessId) })
      );
      // 낙찰 업체는 공고의 첫 줄에만 둔다. 둘째 줄의 내 사업장이 땄으면 첫 줄에도 그 사업장과 `내 사업장` 표지가 선다.
      const mineWinner = new Map(
        views.flatMap((view) => (view.winner?.mine === true ? [[view.auctionId, view.winner]] : []))
      );
      const listed: LedgerListItem[] = views.map((view, index) => ({
        ...view,
        kind: 'row',
        winner: mineWinner.get(view.auctionId) ?? view.winner,
        continued: index > 0 && views[index - 1]?.auctionId === view.auctionId
      }));
      const opened = daySources.flatMap((source) => (source.kind === 'opened' ? [source.row] : []));
      if (day === today && folded !== null)
        listed.push({ kind: 'fold', key: `fold-${day}`, text: folded, continued: false });
      return {
        key: day,
        hasHead: true,
        rows: listed,
        head: {
          title: dayTitle(day, today),
          // 개찰 전 칩 목록은 줄 수로 센다 — 칩·답 상자 `개찰 전 N`과 같은 단위라야 한 화면에 두 수가 서지 않는다. 전체 목록의 머리는
          // 갈래 수의 합과 맞게 공고 수로 센다.
          count:
            daySources.length === 0
              ? ''
              : formatCount(
                  mode === 'before' ? views.length : new Set(views.map((view) => view.auctionId)).size
                ),
          summary: summaryOf(opened)
        }
      };
    });
}
