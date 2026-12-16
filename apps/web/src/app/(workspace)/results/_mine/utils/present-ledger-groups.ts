/**
 * @module 책임: 결과 `내 공고` 목록 줄을 개찰 KST 날 묶음으로 나누고, 묶음 머리(날·공고 수·결과 갈래 수·접은 개찰 전 줄)와 같은 공고의
 * 둘째 사업장 줄 표시를 정한다.
 *
 * 개찰 시각이 아직 오지 않은 줄은 목록에 늘어놓지 않고 오늘 머리의 `개찰 전 N건 · 다음 11:00` 한 조각으로 접는다(시안 R3) — 결과가
 * 없는 줄이 결과 목록 맨 위를 차지하지 않게. 그 줄들은 오늘 띠가 점으로 보인다.
 */
import type { MyAuctionLedgerRowWire } from '@eatbid/contracts/api/v1/me';
import { Temporal } from '@eatbid/domain';

import type { LiveGroup } from '@/capabilities/live-intake';
import { formatCount } from '@/shared/lib/number-format';

import { dayTitle, kstDay } from '@/app/(workspace)/results/_utils/present-kst';

import { presentLedgerRow, type LedgerRowView } from './present-ledger-row';

export interface LedgerListRow extends LedgerRowView {
  /** 앞 줄과 같은 공고다. 학교·개찰·낙찰 칸을 비우고 꺾은 선을 둔다. */
  readonly continued: boolean;
}

export interface LedgerGroupHead {
  readonly title: string;
  readonly count: string;
  readonly summary: string;
  /** 오늘 묶음에만: 접은 개찰 전 줄 `개찰 전 15건 · 다음 11:00`. */
  readonly folded: string | null;
}

export interface LedgerGroupView extends LiveGroup<LedgerListRow> {
  readonly head: LedgerGroupHead;
}

const ORDER = [
  ['won', '낙찰'],
  ['above-floor', '하한 위'],
  ['below-floor', '하한미달'],
  ['failed', '유찰'],
  ['unknown', '결과 모름'],
  ['roster-pending', '명단 대기']
] as const;

/** 서버 장부와 같은 차례다: 개찰 늦은 순, 같으면 공고 id 큰 순, 같은 공고 안은 사업장 차례. */
export function compareLedgerRows(
  left: MyAuctionLedgerRowWire,
  right: MyAuctionLedgerRowWire,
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
  readonly businessName: (businessId: string) => string;
  readonly now: string;
}

export function presentLedgerGroups({
  rows,
  businessName,
  now
}: LedgerGroupsInput): readonly LedgerGroupView[] {
  const today = kstDay(now);
  const byDay = new Map<string, MyAuctionLedgerRowWire[]>();
  for (const row of rows) {
    const day = kstDay(row.openedAt);
    byDay.set(day, [...(byDay.get(day) ?? []), row]);
  }
  return [...byDay].map(([day, dayRows]) => {
    const views = dayRows.map((row) =>
      presentLedgerRow({ row, business: businessName(row.businessId), now })
    );
    const opened = views.filter((view) => !view.beforeOpening);
    const before = views.filter((view) => view.beforeOpening);
    // 낙찰 업체는 공고의 첫 줄에만 둔다. 둘째 줄의 내 사업장이 땄으면 첫 줄에도 그 사업장과 `내 사업장` 표지가 선다.
    const mineWinner = new Map(
      opened.flatMap((view) => (view.winner?.mine === true ? [[view.auctionId, view.winner]] : []))
    );
    const listed = opened.map((view, index) => ({
      ...view,
      winner: mineWinner.get(view.auctionId) ?? view.winner,
      continued: index > 0 && opened[index - 1]?.auctionId === view.auctionId
    }));
    const openedWires = dayRows.filter((_row, index) => views[index]?.beforeOpening !== true);
    const auctions = new Set(openedWires.map((row) => row.auctionId));
    // 공고 하나는 한 갈래로만 센다 — 사업장 여럿이 넣은 공고는 가장 좋은 결과(오늘 띠와 같은 차례)로. 그래야 갈래 수의 합이 머리의
    // 공고 수와 같다(#925 소리 내 읽기 리뷰: 합이 안 맞으면 바로 걸린다).
    const best = new Map<string, number>();
    for (const row of openedWires) {
      const rank = ORDER.findIndex(([result]) => result === row.result);
      best.set(row.auctionId, Math.min(best.get(row.auctionId) ?? rank, rank));
    }
    const summary = ORDER.flatMap(([, label], rank) => {
      const count = [...best.values()].filter((value) => value === rank).length;
      return count === 0 ? [] : [`${label} ${count}`];
    }).join(' · ');
    const nextTime = before.map((view) => view.time).toSorted()[0];
    return {
      key: day,
      hasHead: true,
      rows: listed,
      head: {
        title: dayTitle(day, today),
        count: formatCount(auctions.size),
        summary,
        folded:
          before.length === 0
            ? null
            : `개찰 전 ${formatCount(new Set(before.map((view) => view.auctionId)).size)} · 다음 개찰은 ${nextTime ?? ''}`
      }
    };
  });
}
