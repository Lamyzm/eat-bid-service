/**
 * @module 책임: 계정 장부 줄(공고 × 사업장)을 같은 공고끼리 모아 결과 목록 한 공고의 표시 모델 — 첫 줄(개찰 시각·학교·결과 표지), 공고
 * 사실(하한선·낙찰 업체·참여·기초금액·하한율), 오른쪽 낙찰 값, 그 아래 사업장 줄(내 값·결과 말과 차이·그때 보인 eatbid 값) — 로 옮긴다
 * (시안 R3 `row`·`facts`·`bizLines`).
 *
 * 결과 말은 서버 union(`result`) 하나만 읽는다(AGENTS 3). 공고의 표지는 그 공고에 넣은 사업장 결과 중 가장 좋은 것이다 — 머리 요약과
 * 결과 칩이 공고 하나를 한 갈래로만 세게 한다.
 */
import type { MyAuctionLedgerResult, MyAuctionLedgerRowWire } from '@eatbid/contracts/api/v1/me';
import { Temporal } from '@eatbid/domain';

import {
  formatBidValuePercent,
  formatManWon,
  formatPercentPointDelta,
  formatValuePercent,
  formatWon,
  groupDigits
} from '@/shared/lib/number-format';

import { kstDay, kstTime } from '@/app/(workspace)/results/_utils/present-kst';

/** 결과 말의 차례(좋은 것 먼저)와 화면 낱말이다. 머리 요약·결과로 묶기·공고 표지가 이 하나를 쓴다. */
export const RESULT_ORDER: readonly (readonly [MyAuctionLedgerResult, string])[] = [
  ['won', '낙찰'],
  ['above-floor', '하한 위'],
  ['below-floor', '하한미달'],
  ['failed', '유찰'],
  ['unknown', '결과 모름'],
  ['roster-pending', '명단 대기']
];

const LABEL = new Map(RESULT_ORDER);
export const resultLabel = (result: MyAuctionLedgerResult): string =>
  LABEL.get(result) ?? '결과 모름';

/** 그때 보인 eatbid 값 칸이다. 값이 없으면 `–`와 까닭(낭독·팁)만 둔다. */
export type ThenValueView =
  | {
      readonly kind: 'value';
      readonly rate: string;
      /** 내가 그 값과 같게 넣었나(`same`), 다르면 내 값 − 그 값(`−0.074%p`). 넣은 값을 모르면 null. */
      readonly compare:
        | { readonly kind: 'same' }
        | { readonly kind: 'different'; readonly gap: string }
        | null;
    }
  | { readonly kind: 'none'; readonly reason: string };

export interface BusinessLineView {
  readonly key: string;
  readonly businessId: string;
  readonly name: string;
  /** 내 값 `89.981%`. 넣은 값을 모르면 `–`. */
  readonly mine: string;
  readonly result: MyAuctionLedgerResult;
  readonly resultText: string;
  /** 하한 위면 낙찰과 차이(`+0.062%p`), 하한미달이면 하한보다 아래(`0.191%p`). 그 밖·모르면 null. */
  readonly gap:
    | { readonly kind: 'winning'; readonly text: string }
    | { readonly kind: 'floor'; readonly text: string }
    | null;
  readonly thenValue: ThenValueView;
}

export interface AuctionView {
  /** 공고 id다. 한 공고는 목록에 한 번만 선다. */
  readonly key: string;
  readonly auctionId: string;
  readonly organizationId: string;
  readonly openedAt: string;
  readonly day: string;
  readonly time: string;
  readonly school: string;
  readonly bidNo: string | null;
  /** 사업장 결과 중 가장 좋은 것. 표지·묶음 머리·결과로 묶기가 이것으로 센다. */
  readonly result: MyAuctionLedgerResult;
  readonly resultText: string;
  readonly facts: {
    readonly floor: string | null;
    readonly winner: string | null;
    readonly bidders: string | null;
    readonly base: { readonly short: string; readonly full: string };
    readonly floorRate: string | null;
  };
  /** 값 칸이 `–`인 까닭(낭독). 결과가 아직 없는 말이다. */
  readonly missingWhy: string;
  readonly winning: string | null;
  readonly businesses: readonly BusinessLineView[];
}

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

/**
 * eaT 칸 옆 투찰률처럼 셋째 자리에서 버린 값이다(#1058). 그때 eatbid 값은 넷째 자리까지 올 수 있고 넣은 투찰률은 셋째 자리까지라, 넷째
 * 자리를 남긴 채 견주면 그 값을 그대로 넣어도 다르게 넣음이 된다. 견주기는 eaT에 보이는 값끼리 한다.
 */
function eatShown(rate: string): string {
  const value = units(rate);
  return text(value - (value % BigInt(10)));
}

const NONE_REASON = {
  'outside-pass': '그때는 이용권이 없어서 값이 없어요',
  'not-computed': '그때는 계산된 값이 없어요'
} as const;

function thenOf(row: MyAuctionLedgerRowWire): ThenValueView {
  if (row.eatbid.state === 'none') return { kind: 'none', reason: NONE_REASON[row.eatbid.reason] };
  const rate = row.eatbid.value.rate.value;
  const own = row.own?.value ?? null;
  if (own === null) return { kind: 'value', rate: formatBidValuePercent(rate), compare: null };
  const ownShown = eatShown(own.rate.value);
  const rateShown = eatShown(rate);
  return {
    kind: 'value',
    rate: formatBidValuePercent(rate),
    compare:
      units(ownShown) === units(rateShown)
        ? { kind: 'same' }
        : { kind: 'different', gap: delta(ownShown, rateShown) }
  };
}

function gapOf(row: MyAuctionLedgerRowWire): BusinessLineView['gap'] {
  const own = row.own?.value ?? null;
  if (own === null) return null;
  if (
    row.result === 'above-floor' &&
    row.outcome.state === 'awarded' &&
    row.outcome.winning !== null
  )
    return { kind: 'winning', text: delta(own.rate.value, row.outcome.winning.rate.value) };
  if (row.result === 'below-floor' && row.floor !== null)
    return { kind: 'floor', text: delta(row.floor.rate.value, own.rate.value).replace('+', '') };
  return null;
}

/** 하한율 `90.000` → `90%`, `87.745` → `87.745%`. 하한율은 공고가 정한 값이라 뒤 0을 떼어 공고문과 같게 읽힌다. */
function floorRateText(value: string): string {
  const trimmed = value.includes('.') ? value.replace(/\.?0+$/u, '') : value;
  return `${trimmed}%`;
}

/** 기초금액 `16,660,000원` → `1,666만 원`(반올림). 원 금액은 칸의 팁(`title`)에 둔다. */
function baseOf(amount: string): AuctionView['facts']['base'] {
  const [whole = '0'] = amount.split('.');
  const won = BigInt(whole);
  const man = (won + BigInt(5000)) / BigInt(10000);
  return { short: formatManWon(man), full: formatWon(whole) };
}

const rank = (result: MyAuctionLedgerResult) =>
  RESULT_ORDER.findIndex(([entry]) => entry === result);

function missingWhy(result: MyAuctionLedgerResult): string {
  if (result === 'roster-pending') return '명단 대기';
  if (result === 'failed') return '유찰';
  return '결과 모름';
}

function businessLine(row: MyAuctionLedgerRowWire, name: string): BusinessLineView {
  return {
    key: `${row.auctionId}-${row.businessId}`,
    businessId: row.businessId,
    name,
    mine: row.own?.value == null ? '–' : formatValuePercent(row.own.value.rate.value),
    result: row.result,
    resultText: resultLabel(row.result),
    gap: gapOf(row),
    thenValue: thenOf(row)
  };
}

function winnerOf(
  rows: readonly MyAuctionLedgerRowWire[],
  name: (businessId: string) => string
): string | null {
  // 내 사업장이 땄으면 그 사업장 이름이다. 아니면 서버가 실은 낙찰 업체 실명이다(PDR-0032 결정 7, 고객 배정은 드러내지 않는다).
  const mine = rows.find((row) => row.own?.won === true);
  if (mine !== undefined) return name(mine.businessId);
  return rows.find((row) => row.winner?.name != null)?.winner?.name ?? null;
}

/**
 * 같은 공고의 줄을 모아 공고 하나로 만든다. 줄 차례는 서버 장부(개찰 늦은 순, 공고 id 큰 순, 사업장 차례)를 그대로 따르므로 공고 차례도
 * 첫 줄이 나온 차례다.
 */
export function presentAuctions(
  rows: readonly MyAuctionLedgerRowWire[],
  name: (businessId: string) => string
): readonly AuctionView[] {
  const byAuction = new Map<string, MyAuctionLedgerRowWire[]>();
  for (const row of rows)
    byAuction.set(row.auctionId, [...(byAuction.get(row.auctionId) ?? []), row]);
  return [...byAuction.values()].flatMap((group) => {
    const [first] = group;
    if (first === undefined) return [];
    const best =
      group.map((row) => row.result).toSorted((left, right) => rank(left) - rank(right))[0] ??
      first.result;
    const settled = best !== 'roster-pending';
    const winning =
      first.outcome.state === 'awarded' && first.outcome.winning !== null
        ? formatValuePercent(first.outcome.winning.rate.value)
        : null;
    return [
      {
        key: first.auctionId,
        auctionId: first.auctionId,
        organizationId: first.organization.organizationId,
        openedAt: first.openedAt,
        day: kstDay(first.openedAt),
        time: kstTime(first.openedAt),
        school: first.organization.label ?? '학교 이름 모름',
        bidNo: first.displayBidNo,
        result: best,
        resultText: resultLabel(best),
        facts: {
          floor: first.floor === null ? null : formatValuePercent(first.floor.rate.value),
          winner: first.outcome.state === 'awarded' ? winnerOf(group, name) : null,
          // 명단을 아직 받지 못한 공고의 참여 수는 모른다. 0곳으로 쓰지 않는다.
          bidders: settled && first.bidderCount > 0 ? `${groupDigits(first.bidderCount)}곳` : null,
          base: baseOf(first.baseAmount.amount),
          floorRate: first.floorRate === null ? null : floorRateText(first.floorRate.value)
        },
        missingWhy: missingWhy(best),
        winning,
        businesses: group.map((row) => businessLine(row, name(row.businessId)))
      }
    ];
  });
}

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
