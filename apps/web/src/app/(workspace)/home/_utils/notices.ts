/**
 * @module 책임: 공고×사업장 줄을 공고 하나로 묶는다. 한 공고에 사업장 여럿이 넣어도 공고 한 건이고, 결과는 그 가운데 가장 좋은 것 하나다(PDR-0038 결정 9).
 * 홈 줄(이번 달·개찰 날)과 장부 하루(지난달)를 같은 꼴로 옮겨 두 칸이 같은 공고를 같은 모습으로 보인다.
 */
import type { MyAuctionLedgerRowWire } from '@eatbid/contracts/api/v1/me';
import type { MyHomeRowWire } from '@eatbid/contracts/api/v2/me';

import { compareDecimals } from '@/shared/lib/decimal-sum';

export type NoticeResult = MyAuctionLedgerRowWire['result'];

/** 좋은 결과부터다. 앞의 셋이 화면이 세는 결과이고, 뒤의 셋은 아직 세지 못하는 공고다. */
export const RESULT_ORDER = [
  'won',
  'above-floor',
  'below-floor',
  'failed',
  'unknown',
  'roster-pending'
] as const satisfies readonly NoticeResult[];

export const RESULT_LABEL: Readonly<Record<NoticeResult, string>> = {
  won: '낙찰',
  'above-floor': '하한 위',
  'below-floor': '하한미달',
  failed: '유찰',
  unknown: '결과 모름',
  'roster-pending': '명단 나오기 전'
};

export interface NoticeBid {
  readonly businessId: string;
  /** 기초금액 대비 %다. 셀 수 없었으면 null이다. */
  readonly rate: string | null;
}

export interface NoticeWinner {
  readonly supplierPartyId: string | null;
  readonly name: string | null;
}

export interface OpenedNotice {
  readonly auctionId: string;
  readonly openedAt: string;
  readonly organization: string;
  readonly result: NoticeResult;
  /** 낮은 값부터다. 값을 모르는 사업장은 끝에 선다. */
  readonly bids: readonly NoticeBid[];
  readonly floorRate: string | null;
  readonly winningRate: string | null;
  readonly winner: NoticeWinner | null;
  /** 사업장마다 다시 계산한 eatbid 값이다. 같은 값은 하나로 줄인다. */
  readonly eatbidRates: readonly string[];
  /** 우리 수집이 이 결과를 처음 실은 시각이다. 모르면 null이다. */
  readonly publishedAt: string | null;
}

export interface WaitingNotice {
  readonly auctionId: string;
  readonly openedAt: string;
  readonly organization: string;
  readonly itemLabel: string | null;
  /** eaT 목록이 보인 참여 수다. 관측이 없으면 null이다. */
  readonly bidderCount: number | null;
  readonly bids: readonly NoticeBid[];
}

type OpenedRow = Pick<
  MyAuctionLedgerRowWire,
  'auctionId' | 'businessId' | 'openedAt' | 'organization' | 'result' | 'own' | 'outcome' | 'floor'
> & {
  readonly winner?: { readonly supplierPartyId?: string; readonly name: string | null } | null;
  readonly replay?: MyAuctionLedgerRowWire['replay'];
  readonly publishedAt?: string | null;
};

/** 공고를 부르는 학교 이름이다. 원천에 이름이 없으면 지어내지 않고 같은 말로 부른다. */
export function organizationNameOf(label: string | null): string {
  return label ?? '학교 이름 없음';
}

function byRate(left: NoticeBid, right: NoticeBid): number {
  if (left.rate === null || right.rate === null)
    return Number(left.rate === null) - Number(right.rate === null);
  return compareDecimals(left.rate, right.rate);
}

function groupByNotice<Row extends { readonly auctionId: string }>(
  rows: readonly Row[]
): readonly (readonly [Row, ...Row[]])[] {
  const groups = new Map<string, [Row, ...Row[]]>();
  for (const row of rows) {
    const group = groups.get(row.auctionId);
    if (group === undefined) groups.set(row.auctionId, [row]);
    else group.push(row);
  }
  return [...groups.values()];
}

function bestResult(rows: readonly OpenedRow[]): NoticeResult {
  return RESULT_ORDER.find((result) => rows.some((row) => row.result === result)) ?? 'unknown';
}

export function openedNotices(rows: readonly OpenedRow[]): readonly OpenedNotice[] {
  return groupByNotice(rows).map((group) => {
    const [first] = group;
    const winning = group.flatMap(({ outcome }) =>
      outcome.state === 'awarded' && outcome.winning !== null ? [outcome.winning.rate.value] : []
    );
    const winner = group.flatMap((row) => (row.winner == null ? [] : [row.winner]))[0];
    const published = group.flatMap((row) => (row.publishedAt == null ? [] : [row.publishedAt]));
    return {
      auctionId: first.auctionId,
      openedAt: first.openedAt,
      organization: organizationNameOf(first.organization.label),
      result: bestResult(group),
      bids: group
        .map(({ businessId, own }) => ({ businessId, rate: own?.value?.rate.value ?? null }))
        .toSorted(byRate),
      floorRate: group.flatMap((row) => row.floor?.rate.value ?? [])[0] ?? null,
      winningRate: winning[0] ?? null,
      winner:
        winner === undefined
          ? null
          : { supplierPartyId: winner.supplierPartyId ?? null, name: winner.name },
      eatbidRates: [
        ...new Set(
          group.flatMap(({ replay }) =>
            replay?.state === 'value' ? [replay.value.rate.value] : []
          )
        )
      ],
      publishedAt: published.toSorted(compareInstants).at(-1) ?? null
    };
  });
}

export function openedNoticesOfHome(rows: readonly MyHomeRowWire[]): readonly OpenedNotice[] {
  return openedNotices(
    rows.flatMap(({ state, ...row }) => (state.kind === 'opened' ? [{ ...row, ...state }] : []))
  );
}

/** 개찰하지 않은 공고다. 한 공고에 개찰한 줄이 하나라도 있으면 개찰한 공고로 센다(응답의 셈과 같다). */
export function waitingNoticesOfHome(rows: readonly MyHomeRowWire[]): readonly WaitingNotice[] {
  const opened = new Set(
    rows.flatMap((row) => (row.state.kind === 'opened' ? [row.auctionId] : []))
  );
  const waiting = rows.flatMap(({ state, ...row }) =>
    state.kind === 'before-opening' && !opened.has(row.auctionId) ? [{ ...row, ...state }] : []
  );
  return groupByNotice(waiting).map((group) => {
    const [first] = group;
    return {
      auctionId: first.auctionId,
      openedAt: first.openedAt,
      organization: organizationNameOf(first.organization.label),
      itemLabel: first.itemLabel,
      bidderCount: group.flatMap((row) => row.listedBidCount?.count ?? [])[0] ?? null,
      bids: group
        .map(({ businessId, submitted }) => ({ businessId, rate: submitted?.rate.value ?? null }))
        .toSorted(byRate)
    };
  });
}

/** 결과가 좋은 공고부터, 같으면 개찰이 이른 공고부터다. */
export function byResultThenTime(left: OpenedNotice, right: OpenedNotice): number {
  return (
    RESULT_ORDER.indexOf(left.result) - RESULT_ORDER.indexOf(right.result) ||
    compareInstants(left.openedAt, right.openedAt)
  );
}

/**
 * instant 글 둘의 앞뒤다. 확인한 시각은 마이크로초까지 오므로 밀리초로 줄이면 같은 밀리초에 나온 결과를 이미 본 것으로 놓친다. 계약 글은 늘 `Z`로
 * 끝나고 초까지 자리가 같으므로 소수 자리만 맞춰 글로 견준다.
 */
export function compareInstants(left: string, right: string): number {
  const [a, b] = [left, right].map((text) =>
    text
      .slice(0, -1)
      .replace(/^([^.]*)$/, '$1.')
      .padEnd(30, '0')
  );
  if (a === undefined || b === undefined || a === b) return 0;
  return a < b ? -1 : 1;
}
