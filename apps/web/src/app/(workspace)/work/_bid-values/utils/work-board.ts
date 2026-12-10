/**
 * @module 책임: 넣을 공고 응답과 등록 사업장 목록을 내일부터의 마감일 칩, 날마다의 하한율 묶음(88%는 값이 같은 공고끼리), 사업장별
 * 이달 하한 90% 값으로 바꾸는 표시 모델을 소유한다.
 *
 * 값은 서버가 정한다. 88% 값은 공고마다 서버 규칙(`bid-position-rule.ts`)이 참여 수 대역으로 낸 순위 값이고, 90% 값은 이번 달
 * 맞춤 칸의 순위 값이다. 맞춤 값이 없는 사업장이 있으면(직전 석 달 기록이 문턱 아래인 업체, #497) 90% 공고도 88%처럼 공고마다 서버
 * 규칙 값을 싣는다 — 규칙 값은 참여 수 대역마다 달라 이달 값 판 하나에 담을 수 없다. N번 값은 등록 순서 N번째 사업장의 값이다(PDR-0011 결정 2). 이 모듈은 값을 다시 계산하지 않고 기초금액
 * 대비 % 소수 셋째 자리로 옮기기만 한다(ADR 0074). 낼 수 없는 값은 지어내지 않고 그 칸에서 까닭을 한 문장으로 말한다.
 */
import type { BidBoardRowWire, MyBidBoardV1Response } from '@eatbid/contracts/api/v1/me';

import { bidFigure } from '@/entities/bid-figure/bid-figure';
import {
  asOfText,
  closingDayText,
  daysUntil,
  hourMinuteText,
  kstOf,
  sameWeek
} from './closing-time';

/** 공고 목록을 실은 응답이다. 사업장 지역으로 고른 응답(`areaBasis=business`)과 둘러보기 응답은 늘 이 갈래다. */
export type BoardResponse = Extract<MyBidBoardV1Response, { regionPreference: 'confirmed' }>;
type MarketHead = BoardResponse['marketPick'];
type MarketCell = NonNullable<BidBoardRowWire['market']>;
type RuleCell = NonNullable<BidBoardRowWire['rule']>;
type RuleReason = Extract<RuleCell, { state: 'not-applicable' }>['reasons'][number];
type Position = {
  readonly order: number;
  readonly amount: { readonly amount: string };
  readonly baseRelativeRate: { readonly value: string };
};

/** 사업장 하나의 표시 재료다. 이름은 eaT 명단에서 관측한 업체명이다. 사업자등록번호는 이 화면에 보이지 않는다. */
export interface BusinessInput {
  readonly supplierLabel?: string | null;
}

/** 사업장 하나의 값 칸이다. 값을 낼 수 없으면 `value`가 null이고 `reason`이 그 까닭이다. */
export interface BusinessValue {
  readonly name: string;
  /** 기초금액 대비 %, 소수 셋째 자리("88.641")다. */
  readonly value: string | null;
  readonly reason: string | null;
}

export interface NoticeRow {
  readonly auctionId: string;
  /** "09:00"처럼 KST 마감 시각이다. */
  readonly time: string;
  /** 9·10시가 아닌 마감이다. 대부분 9·10시라 다른 시각은 눈에 띄어야 놓치지 않는다. */
  readonly unusualTime: boolean;
  readonly organization: string;
  /** eaT 목록에서 공고를 알아보는 번호다. 누르는 것이 아니라 읽는 글자다. */
  readonly bidNo: string | null;
}

/** 사업장마다 값이 같은 공고 묶음이다. 값이 갈리면 묶음도 나뉜다. */
export interface ValueGroup {
  readonly key: string;
  readonly values: readonly BusinessValue[];
  readonly rows: readonly NoticeRow[];
}

export interface ClosingDay {
  /** "2026-10-22"처럼 KST 날짜다. */
  readonly key: string;
  readonly label: string;
  readonly count: number;
  /** 앞 칩과 주가 다르다. 칩 줄은 이 자리에 구분선을 긋는다. */
  readonly weekBreak: boolean;
  readonly groups88: readonly ValueGroup[];
  /** 이달 값 판이 비었을 때만 채운다. 90% 공고를 공고마다의 값(맞춤 또는 규칙)으로 묶는다. */
  readonly groups90: readonly ValueGroup[];
  /** 이달 값 판이 있을 때 값 없이 공고 줄만 두는 90% 공고다. */
  readonly rows90: readonly NoticeRow[];
  /** 하한율을 아직 모르는 공고다. 값을 내지 않고 목록에만 둔다. */
  readonly rowsOther: readonly NoticeRow[];
}

export interface WorkBoard {
  readonly kind: 'board';
  /** "10월 값"처럼 오른쪽 판의 이름이다. */
  readonly monthLabel: string;
  /** "10월 21일 (수) 저녁 7시"처럼 응답 기준 시각이다. 88% 값도 이 시각의 값이다. */
  readonly asOfText: string;
  /** 사업장마다 하한 90% 공고에 넣을 이달 값이다. 비었으면 90% 값이 공고마다 달라 목록 묶음 머리에 있다. */
  readonly month90: readonly BusinessValue[];
  readonly days: readonly ClosingDay[];
  /** 쪽 상한에 닿아 늦게 마감하는 공고 일부가 빠졌다는 사실이다. */
  readonly truncated: boolean;
}

/**
 * 사장님 화면의 값 없음 까닭은 상태 사전의 고객 말 셋으로만 말한다(docs/product/state-words.md §3). 기다리면 오는 값은 `계산 전`, 이 공고에
 * 내지 않는 값은 `드리지 않아요`다 — 기다려도 안 오는 값을 계산 전이라 하면 거짓이다. 세부 원인 코드는 운영 화면에만 둔다.
 */
const NOT_YET = '아직 계산 전이에요';
const NOT_OFFERED = '이 공고는 값을 드리지 않아요';

const RULE_REASONS: Record<RuleReason, string> = {
  'participation-unobserved': NOT_YET,
  'participation-below-rule': NOT_OFFERED,
  'floor-rate-unobserved': NOT_YET,
  'floor-rate-outside-rule': NOT_OFFERED
};

const NO_BASE_AMOUNT = NOT_YET;
const NO_POSITION = NOT_YET;
const NO_90_NOTICE = '하한 90% 공고가 없어요';

/** 하한율 문자열을 88·90으로 가른다. 끝의 0만 다른 표기("90", "90.000")를 같게 본다. 그 밖은 null이다. */
export function floorKind(value: string | null | undefined): 88 | 90 | null {
  if (value === null || value === undefined) return null;
  const match = /^(\d+)(?:\.(\d*))?$/.exec(value);
  if (match === null || (match[2] ?? '').replace(/0+$/, '') !== '') return null;
  return match[1] === '90' ? 90 : match[1] === '88' ? 88 : null;
}

function businessName(business: BusinessInput, index: number): string {
  return business.supplierLabel ?? `${index + 1}번 사업장`;
}

function positionValue(position: Position | undefined): string | null {
  return position === undefined ? null : bidFigure(position, null).baseRelative;
}

/** 맞춤 칸에서 순위 하나의 값이다. 사업장이 하나면 그 사업장 혼자 넣을 때의 값(`single`)을 쓴다. */
function marketValue(cell: MarketCell, order: number, businessCount: number): string | null {
  if (cell.state !== 'applicable') return null;
  const pool: readonly Position[] = [...cell.positions, ...cell.spares];
  return positionValue(
    businessCount === 1 ? cell.single : pool.find((entry) => entry.order === order)
  );
}

/** 공고 한 건에서 사업장 하나의 규칙 값 칸이다. 서버 규칙이 낸 순위 값을 그대로 옮긴다. */
function ruleValue(row: BidBoardRowWire, name: string, order: number): BusinessValue {
  const cell = row.rule;
  if (cell === null)
    return { name, value: null, reason: row.baseAmount === null ? NO_BASE_AMOUNT : NO_POSITION };
  if (cell.state !== 'applicable')
    return { name, value: null, reason: RULE_REASONS[cell.reasons[0]!] };
  const value = positionValue(cell.positions.find((entry) => entry.order === order));
  // 규칙은 섰지만 이 순번 자리가 없다. 기다려도 오지 않는 값이라 계산 전이 아니다.
  return { name, value, reason: value === null ? NOT_OFFERED : null };
}

function marketMonth(head: MarketHead): number {
  const month = Number(head.window.throughMonth.slice(5, 7));
  return month === 12 ? 1 : month + 1;
}

function noticeRow(row: BidBoardRowWire, closes: ReturnType<typeof kstOf>): NoticeRow {
  const time = hourMinuteText(closes);
  return {
    auctionId: row.auctionId,
    time,
    unusualTime: time !== '09:00' && time !== '10:00',
    organization: row.organizationLabel ?? row.title ?? '공고명 모름',
    bidNo: row.displayBidNo
  };
}

function valuesKey(values: readonly BusinessValue[]): string {
  return values.map((entry) => entry.value ?? `!${entry.reason}`).join('|');
}

/**
 * 이달 값 판이다. 90% 공고가 있는데 맞춤 값이 없는 사업장이 하나라도 있으면 판을 비운다 — 그 달은 공고마다 값을 싣는다
 * (`value90`). 판에 까닭만 두면 기다려도 오지 않는 값을 "계산 전"이라 말하게 된다(#497).
 */
function month90Values(response: BoardResponse, names: readonly string[]): BusinessValue[] {
  const rows90 = response.rows.filter((row) => floorKind(row.floorRate?.value) === 90);
  if (rows90.length === 0)
    return names.map((name) => ({ name, value: null, reason: NO_90_NOTICE }));
  const cell =
    rows90
      .map((row) => row.market)
      .find((entry) => entry !== null && entry.state === 'applicable') ?? null;
  const values = names.map((name, index) => ({
    name,
    value: cell === null ? null : marketValue(cell, index + 1, names.length),
    reason: null
  }));
  return values.every((entry) => entry.value !== null) ? values : [];
}

/**
 * 판이 빈 달의 90% 공고 한 건에서 사업장 하나의 값 칸이다. 그 공고의 맞춤 값을 먼저 쓰고, 없으면 전국 규칙 값을 쓴다. 둘 다 없으면
 * 규칙의 까닭을 말한다 — 맞춤의 까닭(기록 문턱 미달)은 기다려도 풀리지 않아 이 칸의 할 말이 아니다. 이용권이 없으면 서버가 두 칸을
 * 모두 비워 보내므로(ADR 0089 결정 1) 여기서 값이 생기지 않는다.
 */
function value90(
  row: BidBoardRowWire,
  name: string,
  order: number,
  businessCount: number
): BusinessValue {
  const market = row.market === null ? null : marketValue(row.market, order, businessCount);
  return market === null ? ruleValue(row, name, order) : { name, value: market, reason: null };
}

type GroupDrafts = Map<string, { values: BusinessValue[]; rows: NoticeRow[] }>;

function addToGroup(groups: GroupDrafts, values: BusinessValue[], notice: NoticeRow): void {
  const key = valuesKey(values);
  const group = groups.get(key) ?? { values, rows: [] };
  groups.set(key, group);
  group.rows.push(notice);
}

function groupsOf(groups: GroupDrafts): ValueGroup[] {
  return [...groups.entries()].map(([key, group]) => ({ key, ...group }));
}

interface DayDraft {
  readonly date: ReturnType<typeof kstOf>;
  readonly groups88: GroupDrafts;
  readonly groups90: GroupDrafts;
  readonly rows90: NoticeRow[];
  readonly rowsOther: NoticeRow[];
}

/** 목록을 실은 응답만 받는다. 목록이 없는 갈래는 로더가 화면 상태로 먼저 가른다. */
export function presentWorkBoard(
  response: BoardResponse,
  businesses: readonly BusinessInput[]
): WorkBoard {
  const asOf = kstOf(response.asOf);
  const names = businesses.map(businessName);
  const sorted = response.rows.toSorted((left, right) =>
    (left.closesAt ?? '9').localeCompare(right.closesAt ?? '9')
  );

  const month90 = month90Values(response, names);
  const days = new Map<string, DayDraft>();
  for (const row of sorted) {
    if (row.closesAt === null) continue;
    const closes = kstOf(row.closesAt);
    // 오늘 마감은 넣는 날이 지났다. 사장님은 마감 전날까지 넣으므로 목록은 내일부터다.
    if (daysUntil(asOf, closes) < 1) continue;
    const key = closes.toPlainDate().toString();
    const day: DayDraft = days.get(key) ?? {
      date: closes,
      groups88: new Map(),
      groups90: new Map(),
      rows90: [],
      rowsOther: []
    };
    days.set(key, day);
    const notice = noticeRow(row, closes);
    const kind = floorKind(row.floorRate?.value);
    if (kind === 88) {
      addToGroup(
        day.groups88,
        names.map((name, index) => ruleValue(row, name, index + 1)),
        notice
      );
    } else if (kind === 90 && month90.length === 0) {
      addToGroup(
        day.groups90,
        names.map((name, index) => value90(row, name, index + 1, names.length)),
        notice
      );
    } else if (kind === 90) {
      day.rows90.push(notice);
    } else {
      day.rowsOther.push(notice);
    }
  }

  const drafts = [...days.entries()];
  return {
    kind: 'board',
    monthLabel: `${marketMonth(response.marketPick)}월 값`,
    asOfText: asOfText(asOf),
    month90,
    days: drafts.map(([key, day], index): ClosingDay => {
      const groups88 = groupsOf(day.groups88);
      const groups90 = groupsOf(day.groups90);
      const previous = drafts[index - 1]?.[1].date.toPlainDate();
      return {
        key,
        label: closingDayText(asOf, day.date),
        count:
          [...groups88, ...groups90].reduce((sum, group) => sum + group.rows.length, 0) +
          day.rows90.length +
          day.rowsOther.length,
        weekBreak: previous !== undefined && !sameWeek(previous, day.date.toPlainDate()),
        groups88,
        groups90,
        rows90: day.rows90,
        rowsOther: day.rowsOther
      };
    }),
    truncated: response.truncated
  };
}
