/**
 * @module 책임: 공고지역별 건수 응답을 지도의 시도, 시군구 타일, 고른 지역의 이름과 개찰 진행으로 바꾼다. 수는 서버가 센 것을 더하기만 하고, 번역하지 못한 지역의
 * 건수는 `지역 미표시`로 남긴다. 지역은 학교가 있는 공고지역이다(참가제한지역이 아니다, AGENTS 6).
 */
import type { IntakeRegionCounts, IntakeRegionsV1Response } from '@/api/intake';

import { isUnread, type IntakeLane } from '@/app/(workspace)/home/_utils/intake-mark';
import { comingDayName, kstDayOf } from '@/app/(workspace)/home/_utils/national-days';
import { formatCount } from '@/shared/lib/number-format';

import { sidoHeatOf, tileHeatOf, type TileHeat } from './heat';
import { newsCount, newsCountText, newsDigits, type NewsKind } from './news';
import type { RegionPick } from './region-pick';
import { seatSigungus, type Seat } from './sigungu-seats';

type SidoWire = IntakeRegionsV1Response['sidos'][number];

const UNKNOWN_REGION = '지역 미표시';

/** 원천의 시군구 이름에는 앞뒤 빈칸이 섞여 있다. */
function nameOf(reference: { readonly label: string | null }): string {
  return reference.label?.trim() ?? UNKNOWN_REGION;
}

/** 무엇을 세는가다. */
export interface CountedNews {
  readonly kind: NewsKind;
  /** 소식을 읽지 못한 갈래다. 이 갈래의 0은 0건이 아니라 모르는 수다. */
  readonly unreadLanes: readonly IntakeLane[];
}

export interface SidoView {
  /** 공고지역 시도의 code value id다. 목록을 거를 때 그대로 쓴다. */
  readonly id: string;
  readonly name: string;
  readonly count: number;
  /** 화면에 쓰는 건수다. 아직 읽지 못했으면 `–`다. */
  readonly digits: string;
  /** 읽어 줄 건수다. */
  readonly countText: string;
  readonly shapeKeys: readonly string[];
  /** 지도 도형의 짙기다(0~1). */
  readonly heat: number;
}

export function sidoViews(
  { sidos }: IntakeRegionsV1Response,
  { kind, unreadLanes }: CountedNews
): readonly SidoView[] {
  const most = Math.max(0, ...sidos.map(({ counts }) => newsCount(counts, kind)));
  return sidos.map(({ sido, shapeKeys, counts }) => {
    const count = newsCount(counts, kind);
    return {
      id: sido.codeValueId,
      name: nameOf(sido),
      count,
      digits: newsDigits(count, kind, unreadLanes),
      countText: newsCountText(count, kind, unreadLanes),
      shapeKeys,
      heat: sidoHeatOf(count, most)
    };
  });
}

/**
 * 처음 타일에 보일 시도다. 내가 넣은 공고가 가장 많은 시도이고, 넣은 기록이 없으면 오늘 소식이 가장 많은 시도다. 시도가 하나도 없으면 빈 글이라 타일이 비어
 * 선다.
 */
export function openingLook(response: IntakeRegionsV1Response, home: string | null): string {
  const counts = response.sidos.map(({ sido, counts }) => ({
    id: sido.codeValueId,
    count: newsCount(counts, 'all')
  }));
  // 사업장 지역이 통합 전 코드면 그 건수를 받은 통합 코드를 연다.
  const held = response.sidos.find(
    ({ sido, foldedSidos = [] }) =>
      sido.codeValueId === home || foldedSidos.some((from) => from.sido.codeValueId === home)
  );
  if (held !== undefined) return held.sido.codeValueId;
  return counts.toSorted((left, right) => right.count - left.count)[0]?.id ?? '';
}

export interface SigunguTile {
  readonly id: string;
  readonly name: string;
  /** 타일에 쓰는 짧은 이름이다: `창원시` → `창원`. 두 글자 이름(`중구`)은 그대로다. */
  readonly shortName: string;
  readonly count: number;
  /** 화면에 쓰는 건수다. 아직 읽지 못했으면 `–`다. */
  readonly digits: string;
  /** 읽어 줄 건수다. */
  readonly countText: string;
  readonly seat: Seat;
  readonly heat: TileHeat;
}

export interface SigunguBoard {
  readonly sidoName: string;
  readonly columns: number;
  readonly rows: number;
  readonly tiles: readonly SigunguTile[];
  /** 시군구를 읽지 못한 건수다. 타일의 합과 시도의 수가 다른 까닭이다. */
  readonly unknown: number;
}

function shortNameOf(name: string): string {
  return name.length > 2 ? name.replace(/[시군구]$/u, '') : name;
}

const EMPTY_BOARD: SigunguBoard = {
  sidoName: UNKNOWN_REGION,
  columns: 1,
  rows: 1,
  tiles: [],
  unknown: 0
};

export function sigunguBoard(
  response: IntakeRegionsV1Response,
  look: string,
  { kind, unreadLanes }: CountedNews
): SigunguBoard {
  const found = sidoOf(response, look);
  if (found === null) return EMPTY_BOARD;
  const { columns, rows, seats } = seatSigungus(found.sigungus.map(({ sigungu }) => sigungu.code));
  const most = Math.max(0, ...found.sigungus.map(({ counts }) => newsCount(counts, kind)));
  return {
    sidoName: nameOf(found.sido),
    columns,
    rows,
    unknown: newsCount(found.unknownSigungu, kind),
    tiles: found.sigungus
      .flatMap(({ sigungu, counts }) => {
        const seat = seats.get(sigungu.code);
        if (seat === undefined) return [];
        const count = newsCount(counts, kind);
        const name = nameOf(sigungu);
        return [
          {
            id: sigungu.codeValueId,
            name,
            shortName: shortNameOf(name),
            count,
            digits: newsDigits(count, kind, unreadLanes),
            countText: newsCountText(count, kind, unreadLanes),
            seat,
            heat: tileHeatOf(count, most)
          }
        ];
      })
      .toSorted(bySeat)
  };
}

/** 키보드와 읽기 도구가 눈에 보이는 차례(윗줄부터, 왼쪽부터)로 지나간다. */
function bySeat({ seat: left }: SigunguTile, { seat: right }: SigunguTile): number {
  return left.row - right.row || left.column - right.column;
}

function sidoOf({ sidos }: IntakeRegionsV1Response, id: string): SidoWire | null {
  return sidos.find(({ sido }) => sido.codeValueId === id) ?? null;
}

/** 시도와 시군구를 이은 이름이다. 세종은 시군구가 `세종시` 하나이고 제주에는 `제주시`가 있어, 이을 때 같은 말이 겹치면 시군구만 쓴다. */
export function placeName(sido: string, sigungu: string): string {
  return sigungu.startsWith(sido) && sigungu.endsWith('시') ? sigungu : `${sido} ${sigungu}`;
}

const NAMED_SIGUNGUS = 2;

/** 고른 지역의 이름이다: `전국`, `경남 전체`, `경남 김해시`, `경남 김해시, 창원시 외 2곳`. */
export function pickedName(
  response: IntakeRegionsV1Response,
  { look, scope, sigungus }: RegionPick
): string {
  if (scope === 'nation') return '전국';
  const found = sidoOf(response, look);
  if (found === null) return UNKNOWN_REGION;
  const sido = nameOf(found.sido);
  if (sigungus.length === 0) return `${sido} 전체`;
  const named = sigungus
    .slice(0, NAMED_SIGUNGUS)
    .map((id) => found.sigungus.find(({ sigungu }) => sigungu.codeValueId === id))
    .map((held) => (held === undefined ? UNKNOWN_REGION : nameOf(held.sigungu)))
    .join(', ');
  const rest = sigungus.length - NAMED_SIGUNGUS;
  return `${placeName(sido, named)}${rest > 0 ? ` 외 ${formatCount(rest, '곳')}` : ''}`;
}

export type OpeningProgress =
  /** 결과가 아직 나오지 않은 공고가 `left`건이다. 유찰은 결과가 나온 것이다. */
  | { readonly kind: 'left'; readonly openings: number; readonly left: number }
  /** 모두 결과가 나왔다. */
  | { readonly kind: 'done'; readonly openings: number }
  /** 결과를 아직 하나도 읽지 못했다. 몇 건이 남았는지 모른다. */
  | { readonly kind: 'unread'; readonly openings: number }
  /** 오늘 개찰이 없다. `next`는 다음 개찰일을 말하는 글이고, 두 주 안에 없거나 한 지역만 보고 있으면 null이다. */
  | { readonly kind: 'none'; readonly next: string | null };

export function openingProgress(
  response: IntakeRegionsV1Response,
  { look, scope, sigungus }: RegionPick,
  unreadLanes: readonly IntakeLane[]
): OpeningProgress {
  const { totals, nextOpening, meta } = response;
  if (scope === 'nation') {
    if (totals.openings > 0) return progressOf([totals], unreadLanes);
    const next =
      nextOpening === null
        ? null
        : `다음 개찰은 ${comingDayName(nextOpening.day, kstDayOf(meta.asOf))}이고 ${formatCount(nextOpening.openings)}이에요`;
    return { kind: 'none', next };
  }
  const found = sidoOf(response, look);
  if (found === null) return { kind: 'none', next: null };
  return progressOf(
    sigungus.length === 0
      ? [found.counts]
      : found.sigungus
          .filter(({ sigungu }) => sigungus.includes(sigungu.codeValueId))
          .map(({ counts }) => counts),
    unreadLanes
  );
}

/**
 * 고른 지역의 하루 그림(`/openings`)이 받을 날과 시도다. 시군구는 이어받지 않는다. 그 지역에 오늘 개찰이 없으면 날을 비워, 결과가 나온 가장 최근 개찰일이
 * 열린다(PDR-0040 결정 2). 전국은 지역을 비우고, 통합 전 코드의 개찰이 섞인 지역은 `all`로 연다. 공고가 많은 날에 어느 지역부터 보일지는 그 화면이 정한다.
 */
export function dayPictureOf(
  response: IntakeRegionsV1Response,
  { look, scope }: RegionPick
): { readonly day: string | null; readonly area: string | null } {
  const area = scope === 'nation' ? null : look;
  const held = area === null ? null : sidoOf(response, area);
  const counts = area === null ? response.totals : held?.counts;
  // `하루 그림`은 코드값 하나로만 거른다. 통합 전 코드에 오늘 개찰이 있으면 그 공고가 빠지지 않게 전국으로 연다.
  const split = held?.foldedSidos?.some(({ openings }) => openings > 0) ?? false;
  return { day: (counts?.openings ?? 0) > 0 ? response.meta.day : null, area: split ? 'all' : area };
}

function progressOf(
  counts: readonly IntakeRegionCounts[],
  unreadLanes: readonly IntakeLane[]
): OpeningProgress {
  const openings = counts.reduce((sum, count) => sum + count.openings, 0);
  const opened = counts.reduce((sum, count) => sum + count.opened, 0);
  if (openings === 0) return { kind: 'none', next: null };
  if (isUnread(opened, 'results', unreadLanes)) return { kind: 'unread', openings };
  if (opened === openings) return { kind: 'done', openings };
  return { kind: 'left', openings, left: openings - opened };
}
