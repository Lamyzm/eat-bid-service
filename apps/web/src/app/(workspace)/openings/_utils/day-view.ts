/**
 * @module 책임: 하루의 공고를 고른 지역·범위로 거르고 고른 순서로 세워 그림과 표가 함께 쓰는 한 벌을 만든다. 처음 골라 둘 공고도 여기서 정한다. 두 화면의
 * 공고와 차례가 갈리지 않게 거르기와 정렬은 이 파일에만 둔다(PDR-0040 결정 4).
 */
import type { MyNotice, MyNotices } from './my-notices';
import {
  FLOOR_GROUPS,
  HIDDEN_KINDS,
  type DrawnNotice,
  type FloorGroup,
  type HiddenKind,
  type HiddenNotice,
  type OpeningNotice
} from './opening-notice';

export type DaySort = 'floor' | 'bidders';
export type DayWho = 'all' | 'mine';

export interface DayItem {
  readonly notice: DrawnNotice;
  readonly mine: MyNotice | null;
}
export interface HiddenItem {
  readonly notice: HiddenNotice;
  readonly mine: MyNotice | null;
}

/** 그림의 상자 하나, 표의 제목 하나다. 업체 적은 순은 나누지 않아 `group`이 null인 한 묶음이다. */
export interface DrawnGroup {
  readonly group: FloorGroup | null;
  readonly items: readonly DayItem[];
}

export interface DayView {
  readonly sort: DaySort;
  readonly who: DayWho;
  /** 왼쪽 줄부터의 공고다. `groups`를 이어 붙인 것과 같다. */
  readonly items: readonly DayItem[];
  readonly groups: readonly DrawnGroup[];
  readonly hidden: readonly { readonly kind: HiddenKind; readonly items: readonly HiddenItem[] }[];
  readonly hiddenCount: number;
}

export interface DayConditions {
  /** 공고지역 시도다. null이면 전국이고, 지역을 모르는 공고는 전국에만 든다. */
  readonly sido: string | null;
  readonly who: DayWho;
  readonly sort: DaySort;
}

export function dayView(
  notices: readonly OpeningNotice[],
  my: MyNotices,
  { sido, who, sort }: DayConditions
): DayView {
  const items: DayItem[] = [];
  const hidden: HiddenItem[] = [];
  for (const notice of notices) {
    if (sido !== null && notice.sidoId !== sido) continue;
    const mine = my.get(notice.auctionId) ?? null;
    if (who === 'mine' && mine === null) continue;
    if (notice.standing === 'drawn') items.push({ notice, mine });
    else hidden.push({ notice, mine });
  }
  items.sort(sort === 'floor' ? byFloor : byBidders);
  return {
    sort,
    who,
    items,
    groups: groupsOf(items, sort),
    hidden: HIDDEN_KINDS.map((kind) => ({
      kind,
      items: hidden.filter(({ notice }) => notice.standing === kind)
    })).filter((bundle) => bundle.items.length > 0),
    hiddenCount: hidden.length
  };
}

function groupsOf(items: readonly DayItem[], sort: DaySort): readonly DrawnGroup[] {
  if (items.length === 0) return [];
  if (sort === 'bidders') return [{ group: null, items }];
  return FLOOR_GROUPS.map((group) => ({
    group,
    items: items.filter(({ notice }) => notice.group === group)
  })).filter((box) => box.items.length > 0);
}

function byFloor({ notice: left }: DayItem, { notice: right }: DayItem): number {
  return (
    right.group - left.group || left.floor.percent - right.floor.percent || left.order - right.order
  );
}

/** 업체 수를 모르는 공고는 적은 쪽이 아니라 맨 뒤에 둔다. */
function byBidders({ notice: left }: DayItem, { notice: right }: DayItem): number {
  return (
    biddersOf(left) - biddersOf(right) ||
    left.floor.percent - right.floor.percent ||
    left.order - right.order
  );
}

function biddersOf({ bidderCount }: DrawnNotice): number {
  return bidderCount ?? Number.MAX_SAFE_INTEGER;
}

/** 그 공고를 대표하는 내 값과 낙찰의 거리다. 가까운 공고를 고를 때만 쓴다. */
export function awardDistance({ notice, mine }: DayItem): number {
  if (mine === null || mine.top === null) return Number.POSITIVE_INFINITY;
  return Math.abs(mine.top.rate.percent - notice.award.rate.percent);
}

/** 처음 골라 두는 공고다: 낙찰받은 내 공고, 낙찰에 가장 가까운 내 공고, 내 시도에서 업체가 가장 많은 공고, 맨 왼쪽. */
export function firstPick(items: readonly DayItem[], homeSido: string | null): DayItem | null {
  const mine = items.filter((item) => item.mine !== null && item.mine.top !== null);
  const won = mine.find((item) => item.mine?.top?.won === true);
  if (won !== undefined) return won;
  if (mine.length > 0)
    return mine.reduce((near, item) => (awardDistance(item) < awardDistance(near) ? item : near));
  const home = items.filter(({ notice }) => notice.sidoId === homeSido);
  if (home.length > 0)
    return home.reduce((most, item) =>
      (item.notice.bidderCount ?? 0) > (most.notice.bidderCount ?? 0) ? item : most
    );
  return items[0] ?? null;
}
