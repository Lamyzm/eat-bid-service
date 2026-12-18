/**
 * @module 책임: 계정 장부 한 줄(공고 × 사업장)을 결과 목록 한 줄의 표시 모델 — 줄 앞 모양·개찰 시각·학교·사업장·내 값·결과 말과 그 곁
 * 차이·낙찰 값·낙찰 업체·그때 보인 eatbid 값 — 로 옮긴다.
 *
 * 결과 말은 서버 union(`result`) 하나만 읽는다(AGENTS 3). `명단 대기`(roster-pending) 중 개찰 시각이 아직 오지 않은 줄만 `개찰 전`으로
 * 부르는데, 그 비교는 수집 표지를 읽은 서버 시각으로 한다 — 브라우저 시계를 쓰지 않는다.
 */
import type { MyAuctionLedgerRowWire } from '@eatbid/contracts/api/v1/me';
import { Temporal } from '@eatbid/domain';

import type { RowMarkKind } from '@/entities/row-mark/components/row-mark';
import {
  formatBidValuePercent,
  formatCount,
  formatPercentPointDelta,
  formatValuePercent
} from '@/shared/lib/number-format';

import { kstTime } from '@/app/(workspace)/results/_utils/present-kst';

export type LedgerResultTone = 'won' | 'plain' | 'under' | 'quiet';

export interface LedgerRowView {
  /** `<공고 id>-<사업장 id>`다. 같은 공고에 사업장 여럿이 넣으면 줄도 여럿이다. */
  readonly key: string;
  readonly auctionId: string;
  readonly organizationId: string;
  readonly businessId: string;
  readonly mark: RowMarkKind;
  /** 개찰 KST 시각 `10:20`. */
  readonly time: string;
  readonly school: string;
  readonly business: string;
  readonly mine: string;
  readonly result: {
    readonly text: string;
    readonly tone: LedgerResultTone;
    readonly sub: string | null;
  };
  readonly winning: string;
  readonly winner: {
    readonly name: string;
    readonly mine: boolean;
    readonly bidders: string;
  } | null;
  readonly thenValue: ThenValueView;
  /** 개찰 시각이 아직 오지 않은 줄이다. 목록에서는 접고 오늘 묶음 머리에서만 센다. */
  readonly beforeOpening: boolean;
}

/** 그때 보인 eatbid 값 칸이다. 값이 없으면 `–`와 까닭(마우스·낭독)만 둔다. */
export type ThenValueView =
  | {
      readonly kind: 'value';
      readonly rate: string;
      /** 내가 그 값과 같게 넣었나(`같게 넣음`), 다르면 높게·낮게 얼마나(`0.074%p 낮게 넣음`). 넣은 값을 모르면 null. */
      readonly compare: string | null;
    }
  | { readonly kind: 'none'; readonly reason: string };

const UNITS = 4;

function units(text: string): bigint {
  const negative = text.startsWith('-');
  const [whole = '0', fraction = ''] = (negative ? text.slice(1) : text).split('.');
  const value = BigInt(whole + fraction.padEnd(UNITS, '0').slice(0, UNITS));
  return negative ? -value : value;
}

function text(value: bigint): string {
  const negative = value < BigInt(0);
  const digits = (negative ? -value : value).toString().padStart(UNITS + 1, '0');
  return `${negative ? '-' : ''}${digits.slice(0, -UNITS)}.${digits.slice(-UNITS)}`;
}

/** 두 기초금액 대비 %의 차이(%p)다. 계약 값이 소수 넷째라 Number를 거치지 않고 정수 단위로 뺀다(AGENTS 15). */
function delta(left: string, right: string): string {
  return formatPercentPointDelta(text(units(left) - units(right)));
}

/** `left`가 `right`보다 얼마나 높고 낮은지를 말로 낸다: `0.232%p 높아요`. 부호 대신 말로 읽혀야 소리 내 읽을 때 걸리지 않는다. */
function compared(left: string, right: string, high: string, low: string): string {
  const diff = units(left) - units(right);
  const size = formatPercentPointDelta(text(diff < BigInt(0) ? -diff : diff)).replace('+', '');
  return `${size} ${diff < BigInt(0) ? low : high}`;
}

export function isBeforeOpening(row: MyAuctionLedgerRowWire, now: string): boolean {
  return (
    row.result === 'roster-pending' &&
    Temporal.Instant.compare(Temporal.Instant.from(row.openedAt), Temporal.Instant.from(now)) > 0
  );
}

function markOf(row: MyAuctionLedgerRowWire, before: boolean): RowMarkKind {
  switch (row.result) {
    case 'won':
      return 'my-win';
    case 'above-floor':
      return 'above-floor';
    case 'below-floor':
      return 'under-floor';
    case 'failed':
      return 'failed';
    case 'unknown':
      return 'result-unknown';
    case 'roster-pending':
      return before ? 'before-opening' : 'roster-waiting';
  }
}

function resultOf(row: MyAuctionLedgerRowWire, before: boolean): LedgerRowView['result'] {
  const own = row.own?.value ?? null;
  switch (row.result) {
    case 'won':
      return { text: '낙찰', tone: 'won', sub: null };
    case 'above-floor': {
      const winning = row.outcome.state === 'awarded' ? row.outcome.winning : null;
      return {
        text: '하한 위',
        tone: 'plain',
        sub:
          own === null || winning === null
            ? null
            : `낙찰가보다 ${compared(own.rate.value, winning.rate.value, '높아요', '낮아요')}`
      };
    }
    case 'below-floor':
      return {
        text: '하한미달',
        tone: 'under',
        sub:
          own === null || row.floor === null
            ? null
            : `하한보다 ${delta(row.floor.rate.value, own.rate.value).replace('+', '')} 낮아요`
      };
    case 'failed':
      return { text: '유찰', tone: 'quiet', sub: null };
    case 'unknown':
      return { text: '결과 모름', tone: 'quiet', sub: null };
    case 'roster-pending':
      return { text: before ? '개찰 전' : '명단 나오기 전', tone: 'quiet', sub: null };
  }
}

const NONE_REASON = {
  'outside-pass': '그때는 이용권이 없어서 값이 없어요',
  'not-computed': '그때는 계산된 값이 없어요'
} as const;

/**
 * eaT 칸 옆 투찰률처럼 셋째 자리에서 버린 값이다(#1058). 그때 eatbid 값은 넷째 자리까지 올 수 있고 넣은 투찰률은 셋째 자리까지라, 넷째
 * 자리를 남긴 채 견주면 그 값을 그대로 넣어도 `0.001%p 낮게 넣음`이 된다. 견주기는 eaT에 보이는 값끼리 한다.
 */
function eatShown(rate: string): string {
  const value = units(rate);
  return text(value - (value % BigInt(10)));
}

function thenOf(row: MyAuctionLedgerRowWire): ThenValueView {
  if (row.eatbid.state === 'none') return { kind: 'none', reason: NONE_REASON[row.eatbid.reason] };
  const rate = row.eatbid.value.rate.value;
  const own = row.own?.value ?? null;
  const ownShown = own === null ? null : eatShown(own.rate.value);
  const rateShown = eatShown(rate);
  const compare =
    ownShown === null
      ? null
      : units(ownShown) === units(rateShown)
        ? '같게 넣음'
        : compared(ownShown, rateShown, '높게 넣음', '낮게 넣음');
  return { kind: 'value', rate: formatBidValuePercent(rate), compare };
}

function winnerOf(row: MyAuctionLedgerRowWire, business: string): LedgerRowView['winner'] {
  if (row.outcome.state !== 'awarded') return null;
  const bidders = `참여 ${formatCount(row.bidderCount, '곳')}`;
  // 내 사업장이 땄으면 그 사업장 이름에 `내 사업장` 표지를 붙인다. 이름이 관측되지 않았어도 줄은 빼지 않는다(PDR-0032 결정 7).
  if (row.own?.won === true) return { name: business, mine: true, bidders };
  const name = row.winner?.name ?? null;
  return name === null ? null : { name, mine: false, bidders };
}

export interface LedgerRowInput {
  readonly row: MyAuctionLedgerRowWire;
  /** 사업장 이름(eaT 명단 상호, 없으면 등록 순번)이다. */
  readonly business: string;
  /** `개찰 전`을 가르는 서버 시각이다. */
  readonly now: string;
}

export function presentLedgerRow({ row, business, now }: LedgerRowInput): LedgerRowView {
  const before = isBeforeOpening(row, now);
  return {
    key: `${row.auctionId}-${row.businessId}`,
    auctionId: row.auctionId,
    organizationId: row.organization.organizationId,
    businessId: row.businessId,
    mark: markOf(row, before),
    time: kstTime(row.openedAt),
    school: row.organization.label ?? '학교 이름 모름',
    business,
    mine:
      row.own?.value === null || row.own === null
        ? '–'
        : formatValuePercent(row.own.value.rate.value),
    result: resultOf(row, before),
    winning:
      row.outcome.state === 'awarded' && row.outcome.winning !== null
        ? formatValuePercent(row.outcome.winning.rate.value)
        : '–',
    winner: winnerOf(row, business),
    thenValue: thenOf(row),
    beforeOpening: before
  };
}
