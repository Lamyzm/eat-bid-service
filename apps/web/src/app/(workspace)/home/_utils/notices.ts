/**
 * @module 책임: 공고×사업장 줄을 공고 하나로 묶는다. 한 공고에 사업장 여럿이 넣어도 공고 한 건이고, 결과는 그 가운데 가장 좋은 것 하나다(PDR-0038 결정 9).
 * 홈 줄(이번 달·개찰 날)과 장부 하루(지난달)를 같은 꼴로 옮겨 두 칸이 같은 공고를 같은 모습으로 보인다.
 */
import type { MyAuctionLedgerRowWire } from '@eatbid/contracts/api/v1/me';
import type { MyHomeRowWire } from '@eatbid/contracts/api/v2/me';

import { compareDecimals } from '@/shared/lib/decimal-sum';
import { compareInstants } from '@/shared/lib/instant-clock';
import { formatCount } from '@/shared/lib/number-format';

import { noticeSubject, type NoticeSubject } from './notice-subject';

export type NoticeResult = MyAuctionLedgerRowWire['result'];

/** 좋은 결과부터다. 서버가 공고의 대표 결과를 고르는 차례와 같다. 앞의 셋이 화면이 세는 결과이고, 뒤의 셋은 아직 세지 못하는 공고다. */
export const RESULT_ORDER = [
  'won',
  'above-floor',
  'below-floor',
  'failed',
  'roster-pending',
  'unknown'
] as const satisfies readonly NoticeResult[];

export const RESULT_LABEL: Readonly<Record<NoticeResult, string>> = {
  won: '낙찰',
  'above-floor': '하한 위',
  'below-floor': '하한미달',
  failed: '유찰',
  unknown: '결과 모름',
  'roster-pending': '명단 나오기 전'
};

export interface ResultPart {
  readonly result: NoticeResult;
  /** `하한 위 3건`. */
  readonly text: string;
}

/** 결과마다의 건수를 좋은 결과부터 늘어놓는다. 0건인 결과는 뺀다. */
export function resultParts(countOf: (result: NoticeResult) => number): readonly ResultPart[] {
  return RESULT_ORDER.map((result) => ({ result, count: countOf(result) }))
    .filter(({ count }) => count > 0)
    .map(({ result, count }) => ({
      result,
      text: `${RESULT_LABEL[result]} ${formatCount(count)}`
    }));
}

/** `낙찰 1건, 하한 위 3건, 하한미달 6건`. */
export function resultSummary(countOf: (result: NoticeResult) => number): string {
  return resultParts(countOf)
    .map(({ text }) => text)
    .join(', ');
}

export interface NoticeBid {
  readonly businessId: string;
  /** 기초금액 대비 %다. 셀 수 없었으면 null이다. */
  readonly rate: string | null;
}

/** 개찰한 공고에 사업장 하나가 넣은 값이다. eatbid 값은 사업장마다 다시 계산하므로 넣은 값과 짝이다. */
export interface OpenedBid extends NoticeBid {
  /** 다시 계산한 eatbid 값이다. 값을 낼 수 없던 공고면 null이다. */
  readonly eatbidRate: string | null;
  readonly result: NoticeResult;
}

export interface NoticeWinner {
  readonly supplierPartyId: string | null;
  readonly name: string | null;
}

export interface OpenedNotice {
  readonly auctionId: string;
  readonly openedAt: string;
  readonly organization: string;
  readonly subject: NoticeSubject;
  readonly result: NoticeResult;
  /** 낮은 값부터다. 값을 모르는 사업장은 끝에 선다. */
  readonly bids: readonly OpenedBid[];
  readonly floorRate: string | null;
  readonly winningRate: string | null;
  readonly winner: NoticeWinner | null;
}

export interface WaitingNotice {
  readonly auctionId: string;
  readonly openedAt: string;
  readonly organization: string;
  readonly subject: NoticeSubject;
  /** eaT 목록이 보인 참여 수다. 관측이 없으면 null이다. */
  readonly bidderCount: number | null;
  readonly bids: readonly NoticeBid[];
}

type OpenedRow = Pick<
  MyAuctionLedgerRowWire,
  | 'auctionId'
  | 'businessId'
  | 'openedAt'
  | 'organization'
  | 'title'
  | 'itemLabel'
  | 'result'
  | 'own'
  | 'outcome'
  | 'floor'
> & {
  readonly winner?: { readonly supplierPartyId?: string; readonly name: string | null } | null;
  readonly replay?: MyAuctionLedgerRowWire['replay'];
};

/** 공고를 부르는 학교 이름이다. 원천에 이름이 없으면 지어내지 않고 같은 말로 부른다. */
export function organizationNameOf(label: string | null): string {
  return label ?? '기관 이름 모름';
}

function subjectOf({
  organization,
  itemLabel,
  title
}: Pick<OpenedRow, 'organization' | 'itemLabel' | 'title'>): NoticeSubject {
  return noticeSubject({ organization: organization.label, itemLabel, title });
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
    return {
      auctionId: first.auctionId,
      openedAt: first.openedAt,
      organization: organizationNameOf(first.organization.label),
      subject: subjectOf(first),
      result: bestResult(group),
      bids: group
        .map(({ businessId, own, replay, result }) => ({
          businessId,
          rate: own?.value?.rate.value ?? null,
          eatbidRate: replay?.state === 'value' ? replay.value.rate.value : null,
          result
        }))
        .toSorted(byRate),
      floorRate: group.flatMap((row) => row.floor?.rate.value ?? [])[0] ?? null,
      winningRate: winning[0] ?? null,
      winner:
        winner === undefined
          ? null
          : { supplierPartyId: winner.supplierPartyId ?? null, name: winner.name }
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
      subject: subjectOf(first),
      bidderCount: group.flatMap((row) => row.listedBidCount?.count ?? [])[0] ?? null,
      bids: group
        .map(({ businessId, submitted }) => ({ businessId, rate: submitted?.rate.value ?? null }))
        .toSorted(byRate)
    };
  });
}

/**
 * 한 공고의 eatbid 값을 몇 번 말할지다. 사업장마다 같으면 한 번이면 되고, 다르면 사업장마다 넣은 값 옆에 짝으로 둔다. 값이 없는 사업장이 섞여도 짝이다 —
 * 한 번만 쓰면 모든 사업장의 값으로 읽힌다.
 */
export type NoticeEatbid =
  | { readonly kind: 'none' }
  | { readonly kind: 'one'; readonly rate: string }
  | { readonly kind: 'each' };

export function eatbidOf(bids: readonly OpenedBid[]): NoticeEatbid {
  const [first, ...rest] = new Set(bids.map((bid) => bid.eatbidRate));
  if (rest.length > 0) return { kind: 'each' };
  return first == null ? { kind: 'none' } : { kind: 'one', rate: first };
}

/**
 * 접은 줄에 보일 내 값 하나다. 사업장 여럿이 넣었으면 공고의 결과를 받은 사업장 가운데 낙찰값에 가장 가까운 값이라, 줄의 결과 표지와 값이 늘 같은 사업장의
 * 것이다. 낙찰값을 모르면 가장 낮은 값이다.
 */
export function shownBidOf({ bids, result, winningRate }: OpenedNotice): OpenedBid | null {
  const best = bids.filter((bid) => bid.result === result);
  const rated = best.filter((bid) => bid.rate !== null);
  if (winningRate === null || rated.length === 0) return rated[0] ?? best[0] ?? null;
  const distance = ({ rate }: OpenedBid) => Math.abs(Number(rate) - Number(winningRate));
  return rated.toSorted((left, right) => distance(left) - distance(right))[0] ?? null;
}

/** 결과가 좋은 공고부터, 같으면 개찰이 이른 공고부터다. */
export function byResultThenTime(left: OpenedNotice, right: OpenedNotice): number {
  return (
    RESULT_ORDER.indexOf(left.result) - RESULT_ORDER.indexOf(right.result) ||
    compareInstants(left.openedAt, right.openedAt)
  );
}
