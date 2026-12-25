/**
 * @module 책임: 개찰 하루 응답의 공고 줄을 그림·표·정보 줄이 함께 읽는 공고 모형으로 옮긴다. 하한율 묶음과 그림에 그릴 수 있는 공고인지를 여기서 한 번
 * 정하고, 하한미달은 서버의 답을 그대로 쓴다.
 */
import type { OpeningDayAuctionWire, OpeningDayV1Response } from '@/api/opening-days';
import { floorRateText } from '@/entities/notice/utils/floor-rate-text';
import { noticeSubject } from '@/entities/notice/utils/notice-subject';
import { timeText } from '@/shared/lib/kst-text';
import { formatWonAmount } from '@/shared/lib/number-format';
import { shortFirmName } from '@/shared/lib/short-firm-name';

import { basePercent, type BasePercent } from './base-percent';

/** 한 상자에 함께 그리는 하한율이다. 대부분의 공고가 두 하한율 가운데 하나다. */
export const FLOOR_GROUPS = [90, 88] as const;
export type FloorGroup = (typeof FLOOR_GROUPS)[number];
/** 90.250%처럼 조금 다른 하한율은 같은 상자에 둔다. 더 벌어지면 같은 눈금에 두지 않는다. */
const GROUP_REACH = 0.3;

/** 그림에 그리지 않는 까닭이다. 표 맨 아래의 묶음 차례이기도 하다. */
export const HIDDEN_KINDS = [
  'scheduled',
  'roster-pending',
  'failed',
  'unknown',
  'other-rate'
] as const;
export type HiddenKind = (typeof HIDDEN_KINDS)[number];

export interface Award {
  readonly name: string;
  readonly rate: BasePercent;
}

interface NoticeFacts {
  readonly auctionId: string;
  /** 응답의 차례(개찰 예정 시각 순)다. 정렬에서 같은 값끼리의 차례를 정한다. */
  readonly order: number;
  readonly school: string;
  /** 품목이고, 없으면 공고 제목이다. 한 칸에 학교 이름과 나란히 쓴다. */
  readonly subject: string;
  /** 학교 이름을 뺀 공고 제목이다. */
  readonly title: string;
  /** 공고가 적은 품목이다. 적지 않은 공고가 있다. */
  readonly item: string | null;
  /** 공고지역 이름이다(`경남 김해시`). 지역을 모르는 공고는 null이다. */
  readonly place: string | null;
  readonly sidoId: string | null;
  readonly openingTime: string;
  readonly baseAmount: string;
  readonly floorRate: string | null;
  readonly bidderCount: number | null;
  readonly belowFloorCount: number | null;
  /** 원 단위로 셈할 때 쓰는 계약의 글이다. 화면에 그대로 쓰지 않는다. */
  readonly source: { readonly baseAmount: string; readonly floorRate: string | null };
}

/** 그림에 줄 하나로 그리는 공고다. */
export interface DrawnNotice extends NoticeFacts {
  readonly standing: 'drawn';
  readonly group: FloorGroup;
  readonly floor: BasePercent;
  readonly award: Award;
  /** 넣은 값이 하한에서 떨어진 거리다(0.001%p 단위, 가까운 것부터). 같은 칸의 값은 하나라 점의 수는 업체 수가 아니다. */
  readonly above: Int32Array;
  readonly below: Int32Array;
}

/** 표의 맨 아래에서만 보는 공고다. */
export interface HiddenNotice extends NoticeFacts {
  readonly standing: HiddenKind;
  readonly floor: BasePercent | null;
  readonly award: { readonly name: string; readonly rate: BasePercent | null } | null;
}

export type OpeningNotice = DrawnNotice | HiddenNotice;

const UNNAMED_SCHOOL = '이름 없는 기관';
const UNNAMED_FIRM = '이름 없는 업체';

export function openingNotices(response: OpeningDayV1Response): readonly OpeningNotice[] {
  const { auctions, submittedPoints, regions } = response;
  const names = new Map(regions.map(({ codeValueId, label }) => [codeValueId, label]));
  return auctions.map((auction, index) =>
    noticeOf(auction, index, names, {
      above: submittedPoints.aboveFloor[index] ?? '',
      below: submittedPoints.belowFloor[index] ?? ''
    })
  );
}

function noticeOf(
  auction: OpeningDayAuctionWire,
  order: number,
  names: ReadonlyMap<string, string | null>,
  points: { readonly above: string; readonly below: string }
): OpeningNotice {
  const facts = factsOf(auction, order, names);
  if (auction.state !== 'awarded' && auction.state !== 'unknown')
    return { ...facts, standing: auction.state, floor: null, award: null };
  const floor = auction.floorBaseRate === null ? null : basePercent(auction.floorBaseRate.value);
  if (auction.state === 'unknown') return { ...facts, standing: 'unknown', floor, award: null };
  const { name: winner, baseRate } = auction.award;
  const name = winner === null ? UNNAMED_FIRM : shortFirmName(winner);
  const rate = baseRate === null ? null : basePercent(baseRate.value);
  const group = groupOf(auction.floorRate?.value ?? null);
  if (group === null || floor === null || rate === null)
    return { ...facts, standing: 'other-rate', floor, award: { name, rate } };
  return {
    ...facts,
    standing: 'drawn',
    group,
    floor,
    award: { name, rate },
    above: distancesOf(points.above),
    below: distancesOf(points.below)
  };
}

function factsOf(
  auction: OpeningDayAuctionWire,
  order: number,
  names: ReadonlyMap<string, string | null>
): NoticeFacts {
  const { organizationLabel, itemLabel, title, sidoCodeValueId, sigunguCodeValueId } = auction;
  const place = [sidoCodeValueId, sigunguCodeValueId]
    .map((id) => (id === null ? null : names.get(id)))
    .filter((name) => typeof name === 'string')
    .join(' ');
  const measured = auction.state === 'awarded' || auction.state === 'unknown' ? auction : null;
  const organization = { label: organizationLabel };
  const subject = noticeSubject({ organization, itemLabel, title });
  return {
    auctionId: auction.auctionId,
    order,
    school: organizationLabel ?? UNNAMED_SCHOOL,
    subject: subject.text,
    title: noticeSubject({ organization, itemLabel: null, title }).text,
    item: subject.kind === 'item' ? subject.text : null,
    place: place === '' ? null : place,
    sidoId: sidoCodeValueId,
    openingTime: timeText(auction.scheduledOpeningAt),
    baseAmount: formatWonAmount(auction.baseAmount.amount),
    floorRate: auction.floorRate === null ? null : floorRateText(auction.floorRate.value),
    bidderCount: measured?.bidderCount ?? null,
    belowFloorCount: measured?.belowFloorCount ?? null,
    source: {
      baseAmount: auction.baseAmount.amount,
      floorRate: auction.floorRate?.value ?? null
    }
  };
}

function groupOf(floorRate: string | null): FloorGroup | null {
  if (floorRate === null) return null;
  const rate = Number(floorRate);
  return FLOOR_GROUPS.find((group) => Math.abs(rate - group) <= GROUP_REACH) ?? null;
}

/** 계약은 앞 값과의 차이로 적는다(`0,3,12` → 0, 3, 15). */
function distancesOf(text: string): Int32Array {
  if (text === '') return new Int32Array(0);
  let distance = 0;
  return Int32Array.from(text.split(','), (step) => (distance += Number(step)));
}
