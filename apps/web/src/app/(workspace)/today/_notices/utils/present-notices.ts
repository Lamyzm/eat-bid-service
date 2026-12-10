/**
 * @module 책임: 고른 기간의 장부 줄을 공고 한 줄로 모은다 — 공고 사실(개찰일·기관·공고명·낙찰 값)과 사업장마다 내 값·
 * 상태·낙찰과 차이, eatbid 값과 그 상태 또는 값이 없던 까닭. 누른 사업장 칸이 있으면 그 상태의 공고만 남긴다.
 */
import { buildAuctionRoute, type AuctionRoute } from '@/routing/auction';
import { Temporal } from '@eatbid/domain';

import {
  eatbidStateOf,
  gapToWinning,
  ownStateOf,
  shownRate,
  type BusinessLedger,
  type ResultState
} from '@/entities/auction-ledger/utils/ledger-result';
import { kstDay } from '@/app/(workspace)/today/_period/utils/present-period';
import type { ResultSearch } from '@/app/(workspace)/today/_utils/result-search';

const WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일'] as const;

export interface OwnCell {
  readonly state: ResultState;
  readonly value: string | null;
  readonly gap: string | null;
}

export type EatbidCell =
  | { readonly kind: 'value'; readonly state: ResultState; readonly value: string }
  | { readonly kind: 'none'; readonly reason: 'outside-pass' | 'not-computed' }
  /** 이 사업장이 넣지 않은 공고다. */
  | { readonly kind: 'not-bid' };

export interface NoticeLine {
  readonly auctionId: string;
  readonly href: AuctionRoute;
  /** 그날 첫 줄에만 있다. "12.7" 꼴이다. */
  readonly dayHead: { readonly date: string; readonly weekday: string } | null;
  /** 줄마다 화면 읽기용으로 붙이는 날짜다. */
  readonly dayText: string;
  readonly organization: string;
  readonly title: string | null;
  /** 낙찰 값(기초금액 대비 %)이다. 낙찰이 아니거나 옮길 수 없으면 null이다. */
  readonly winning: string | null;
  /** 사업장 순서대로다. 넣지 않은 사업장은 null이다. */
  readonly own: readonly (OwnCell | null)[];
  readonly eatbid: readonly EatbidCell[];
}

interface Gathered {
  readonly auctionId: string;
  readonly openedAt: string;
  readonly row: BusinessLedger['rows'][number];
  readonly byBusiness: Map<string, BusinessLedger['rows'][number]>;
}

function eatbidCell(row: BusinessLedger['rows'][number] | undefined): EatbidCell {
  if (row === undefined || row.own === null) return { kind: 'not-bid' };
  if (row.eatbid.state === 'none') return { kind: 'none', reason: row.eatbid.reason };
  return {
    kind: 'value',
    state: eatbidStateOf(row) ?? 'unknown',
    value: shownRate(row.eatbid.value.rate.value)
  };
}

function ownCell(row: BusinessLedger['rows'][number] | undefined): OwnCell | null {
  const state = row === undefined ? null : ownStateOf(row);
  if (row === undefined || state === null) return null;
  const value = row.own?.value ?? null;
  return {
    state,
    value: value === null ? null : shownRate(value.rate.value),
    gap: gapToWinning(row)
  };
}

function lineOf(
  gathered: Gathered,
  businesses: readonly BusinessLedger[],
  today: string,
  previousDay: string | null
): NoticeLine {
  const day = kstDay(gathered.openedAt);
  const date = Temporal.PlainDate.from(day);
  const weekday = day === today ? '오늘' : (WEEKDAYS[date.dayOfWeek - 1] ?? '');
  const outcome = gathered.row.outcome;
  const rows = businesses.map((business) => gathered.byBusiness.get(business.businessId));
  return {
    auctionId: gathered.auctionId,
    href: buildAuctionRoute({ auctionId: gathered.auctionId }),
    dayHead: day === previousDay ? null : { date: `${date.month}.${date.day}`, weekday },
    dayText: `${date.month}월 ${date.day}일${day === today ? ' 오늘' : ''}`,
    organization: gathered.row.organization.label ?? '기관 이름 모름',
    title: gathered.row.title,
    winning:
      outcome.state === 'awarded' && outcome.winning !== null
        ? shownRate(outcome.winning.rate.value)
        : null,
    own: rows.map(ownCell),
    eatbid: rows.map(eatbidCell)
  };
}

/**
 * 최근 개찰이 위다. 누른 칸(`firm`·`state`)이 있으면 그 사업장의 내 값이 그 상태인 공고만 남긴다 — 사업장 칸의 수와 남은 줄
 * 수가 같아야 한다.
 */
export function presentNotices(
  periodRows: readonly BusinessLedger[],
  search: ResultSearch,
  today: string
): readonly NoticeLine[] {
  const gathered = new Map<string, Gathered>();
  for (const business of periodRows) {
    for (const row of business.rows) {
      const entry = gathered.get(row.auctionId) ?? {
        auctionId: row.auctionId,
        openedAt: row.openedAt,
        row,
        byBusiness: new Map()
      };
      entry.byBusiness.set(business.businessId, row);
      gathered.set(row.auctionId, entry);
    }
  }
  const kept = [...gathered.values()]
    .filter((entry) => {
      if (search.firm === null || search.state === null) return true;
      const row = entry.byBusiness.get(search.firm);
      return row !== undefined && ownStateOf(row) === search.state;
    })
    .toSorted((left, right) => {
      const order = Temporal.Instant.compare(
        Temporal.Instant.from(right.openedAt),
        Temporal.Instant.from(left.openedAt)
      );
      return order !== 0 ? order : left.auctionId.localeCompare(right.auctionId);
    });
  let previous: string | null = null;
  return kept.map((entry) => {
    const line = lineOf(entry, periodRows, today, previous);
    previous = kstDay(entry.openedAt);
    return line;
  });
}
