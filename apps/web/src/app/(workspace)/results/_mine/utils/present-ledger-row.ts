/**
 * @module 책임: 계정 장부 한 줄(공고 × 사업장)을 결과 목록 한 줄의 표시 모델 — 줄 앞 모양·개찰 시각·학교·사업장·내 값·결과 말과 그 곁
 * 차이·낙찰 값·낙찰 업체·eatbid 추천값 — 로 옮긴다.
 *
 * 결과 말은 서버 union(`result`) 하나만 읽는다(AGENTS 3). `개찰 전` 줄은 서버가 결과 말 없이 따로 싣는 줄(`beforeOpening`, #1113)이라
 * 줄 종류로 받는다 — 화면이 시각을 견주어 결과 말을 다시 판정하지 않는다.
 */
import type { AuctionLedgerRowWire, MyAuctionLedgerRowWire } from '@eatbid/contracts/api/v1/me';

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
  /** 서버가 개찰 전 줄로 실은 줄이다. */
  readonly beforeOpening: boolean;
}

/** eatbid 추천값 칸이다. 값이 없으면 `–`와 까닭(마우스·낭독)만 둔다. */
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

function markOf(row: MyAuctionLedgerRowWire): RowMarkKind {
  return resultMarkOf(row.result);
}

/** 결과 말의 줄 앞 모양이다. 목록 줄과 머리 개표판이 같은 모양을 쓰게 한 곳에서 정한다. */
export function resultMarkOf(result: MyAuctionLedgerRowWire['result']): RowMarkKind {
  switch (result) {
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
      return 'roster-waiting';
  }
}

function resultOf(row: MyAuctionLedgerRowWire): LedgerRowView['result'] {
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
      return { text: '명단 나오기 전', tone: 'quiet', sub: null };
  }
}

/**
 * eatbid 추천값이 없는 까닭이다. 끝난 공고의 값은 이용권과 상관없이 지금 방식으로 다시 계산해 보이므로(아래 `thenRateOf`, PDR-0034), 값이
 * 없는 줄은 "계산한 값이 없다" 하나다(하한 88% 공고, 아직 다시 계산하지 않은 공고). 이용권 이야기는 앞으로 넣을 공고의 값 칸만 한다(#1150).
 */
const NO_VALUE_REASON = '값을 계산하지 못했어요';
/** 하한 90%가 아닌 공고는 지난 공고여도 값을 드리지 않는다(ADR 0089 결정 7). 공고 상세의 같은 상태 글과 같다. */
const NOT_OFFERED_REASON = '이 공고는 값을 드리지 않아요';

/**
 * eatbid 추천값이다. 지금 방식으로 다시 계산한 값(`replay`)이 먼저다 — 성적의 `eatbid 값이었다면`과 같은 값이어야 같은 공고가 두 화면에서
 * 다르게 보이지 않는다. 다시 계산한 값을 싣지 않은 응답(배포 중 옛 server)이면 받은 값, 그다음 이용권 전 값이다. `received`는 사장님이 그때
 * 실제로 받은 값과 보인 값이 같은가다 — 받지 않은 값에 `같게 넣음`을 붙이면 그 값을 따라 넣은 것처럼 읽힌다.
 */
function thenRateOf(
  row: AuctionLedgerRowWire
): { readonly rate: string; readonly received: boolean } | null {
  const received = row.eatbid.state === 'value' ? row.eatbid.value.rate.value : null;
  const replay = row.replay;
  if (replay !== undefined) {
    if (replay.state !== 'value') return null;
    const rate = replay.value.rate.value;
    return { rate, received: received !== null && units(received) === units(rate) };
  }
  if (received !== null) return { rate: received, received: true };
  const prior = row.beforePass?.value.rate.value ?? null;
  return prior === null ? null : { rate: prior, received: false };
}

/**
 * eaT 칸 옆 투찰률처럼 셋째 자리에서 버린 값이다(#1058). eatbid 추천값은 넷째 자리까지 올 수 있고 넣은 투찰률은 셋째 자리까지라, 넷째
 * 자리를 남긴 채 견주면 그 값을 그대로 넣어도 `0.001%p 낮게 넣음`이 된다. 견주기는 eaT에 보이는 값끼리 한다.
 */
function eatShown(rate: string): string {
  const value = units(rate);
  return text(value - (value % BigInt(10)));
}

function thenOf(row: AuctionLedgerRowWire): ThenValueView {
  const then = thenRateOf(row);
  if (then === null)
    return {
      kind: 'none',
      reason:
        row.replay?.state === 'none' && row.replay.reason === 'not-offered'
          ? NOT_OFFERED_REASON
          : NO_VALUE_REASON
    };
  const { rate } = then;
  if (!then.received) return { kind: 'value', rate: formatBidValuePercent(rate), compare: null };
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

function winnerOf(row: AuctionLedgerRowWire, business: string): LedgerRowView['winner'] {
  if (row.outcome.state !== 'awarded') return null;
  const bidders = `참여 ${formatCount(row.bidderCount, '곳')}`;
  // 내 사업장이 땄으면 그 사업장 이름에 `내 사업장` 표지를 붙인다. 이름이 관측되지 않았어도 줄은 빼지 않는다(PDR-0032 결정 7).
  if (row.own?.won === true) return { name: business, mine: true, bidders };
  const name = row.winner?.name ?? null;
  return name === null ? null : { name, mine: false, bidders };
}

/** 줄 종류다. 개찰한 줄은 결과 말이 있고, 개찰 전 줄은 결과 말이 없다. */
export type LedgerRowSource =
  | { readonly kind: 'opened'; readonly row: MyAuctionLedgerRowWire }
  | { readonly kind: 'before-opening'; readonly row: AuctionLedgerRowWire };

export interface LedgerRowInput {
  readonly source: LedgerRowSource;
  /** 사업장 이름(eaT 명단 상호, 없으면 등록 순번)이다. */
  readonly business: string;
}

const BEFORE_OPENING_RESULT: LedgerRowView['result'] = {
  text: '개찰 전',
  tone: 'quiet',
  sub: null
};

export function presentLedgerRow({ source, business }: LedgerRowInput): LedgerRowView {
  const { row } = source;
  const before = source.kind === 'before-opening';
  return {
    key: `${row.auctionId}-${row.businessId}`,
    auctionId: row.auctionId,
    organizationId: row.organization.organizationId,
    businessId: row.businessId,
    mark: before ? 'before-opening' : markOf(source.row),
    time: kstTime(row.openedAt),
    school: row.organization.label ?? '학교 이름 모름',
    business,
    mine:
      row.own?.value === null || row.own === null
        ? '–'
        : formatValuePercent(row.own.value.rate.value),
    result: before ? BEFORE_OPENING_RESULT : resultOf(source.row),
    winning:
      row.outcome.state === 'awarded' && row.outcome.winning !== null
        ? formatValuePercent(row.outcome.winning.rate.value)
        : '–',
    winner: winnerOf(row, business),
    thenValue: thenOf(row),
    beforeOpening: before
  };
}
