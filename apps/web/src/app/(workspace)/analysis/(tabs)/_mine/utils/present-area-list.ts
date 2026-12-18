/**
 * @module 책임: 내 지역 레일의 표시 모델을 만든다 — 내 사업장이 넣을 수 있는 지역과 같은 시도의 다른 지역을 두 묶음으로 가르고, 정렬하고,
 * 고른 지역을 정한다. 숫자 칸은 서버의 `value | too-few`를 그대로 글로 옮긴다.
 */
import type { MyAreaRow, MyAreasOverviewV1Response } from '@eatbid/contracts/api/v1/me';
import type { NationalAreaRow, NationalAreasV1Response } from '@eatbid/contracts/api/v1/analysis';

import {
  aboveFloorText,
  areaTitle,
  participantsText,
  splitAreaLabel,
  type AreaFigureText
} from '@/entities/area-figure/utils/area-figure';

export interface AreaRowView {
  readonly id: string;
  /** `김해시 제한`·`경남 전체`. */
  readonly name: string;
  readonly sido: string | null;
  readonly median: AreaFigureText;
  /** 보통 참여다. 전국 응답의 같은 지역 줄에서 읽고, 못 읽었으면 null이다(넓은 창 지역 표의 열). */
  readonly participants: AreaFigureText | null;
  readonly auctionCount: number;
  /** 하한율 90% 공고 수다(`90% 공고 N건`, core9). 전국 하한율 응답을 못 읽었거나 그 지역 줄이 없으면 null이다. */
  readonly floorCount: number | null;
  /** 내 지역 줄만 있다. 같은 시도 다른 지역은 사업장이 넣지 않아 null이다. */
  readonly openCount: number | null;
  readonly businessCount: number | null;
  readonly current: boolean;
}

export interface AreaGroupView {
  readonly key: 'mine' | 'others';
  readonly heading: string;
  readonly rows: readonly AreaRowView[];
}

export interface AreaListView {
  readonly groups: readonly AreaGroupView[];
  readonly total: number;
  /** 고른 지역 id다. 지역이 하나도 없으면 null이다. */
  readonly selectedId: string | null;
}

interface Input {
  readonly overview: MyAreasOverviewV1Response;
  /** 전국 응답이다. 못 읽었으면 null이고 `다른 지역` 묶음을 비운다 — 내 지역 목록은 그대로 선다. */
  readonly national: NationalAreasV1Response | null;
  /** 하한율 90% 공고만 센 전국 응답이다. 줄의 낙찰 값 가운데와 `90% 공고 N건`을 여기서 읽는다. 못 읽었으면 null이고 전체 숫자로 둔다. */
  readonly floorNational: NationalAreasV1Response | null;
  /** 고른 사업장 id다. null이면 사업장 전체다. */
  readonly businessId: string | null;
  /** 고른 사업장 이름이다(묶음 머리 `오뚜기축산이 넣을 수 있는 곳`). */
  readonly businessName: string | null;
  readonly requestedId: string | null;
}

const tooFewLast = (row: { readonly median: AreaFigureText }) =>
  row.median.kind === 'empty' ? 1 : 0;

function mineRow(
  row: MyAreaRow,
  businessId: string | null,
  participants: AreaFigureText | null
): Omit<AreaRowView, 'current'> {
  const name = splitAreaLabel(row.reference.area.label, row.reference.area.code);
  return {
    id: row.reference.area.codeValueId,
    name: areaTitle(name),
    sido: name.sido,
    median: aboveFloorText(row.aboveFloorPp),
    participants,
    auctionCount: row.auctionCount,
    floorCount: null,
    openCount: row.openCount,
    businessCount:
      businessId === null
        ? row.businessIds.length
        : row.businessIds.filter((id) => id === businessId).length
  };
}

function otherRow(row: NationalAreaRow): Omit<AreaRowView, 'current'> {
  const name = splitAreaLabel(row.area.label, row.area.code);
  return {
    id: row.area.codeValueId,
    name: areaTitle(name),
    sido: name.sido,
    median: aboveFloorText(row.aboveFloorPp),
    participants: participantsText(row.participants),
    auctionCount: row.awardedCount ?? row.auctionCount,
    floorCount: null,
    openCount: null,
    businessCount: null
  };
}

/** 내 지역의 시도마다 그 시도의 시도 전체 줄과 시군구 줄 중 내 지역이 아니고 공고가 있는 것이다. */
function othersOf(
  national: NationalAreasV1Response | null,
  mine: readonly MyAreaRow[]
): NationalAreaRow[] {
  if (national === null) return [];
  const mineIds = new Set(mine.map((row) => row.reference.area.codeValueId));
  const sidoIds = new Set(
    mine.flatMap((row) => (row.reference.sido === null ? [] : [row.reference.sido.codeValueId]))
  );
  return national.sidos
    .filter((sido) => sidoIds.has(sido.sido.codeValueId))
    .flatMap((sido) => [...(sido.whole === null ? [] : [sido.whole]), ...sido.areas])
    .filter((row) => row.auctionCount > 0 && !mineIds.has(row.area.codeValueId));
}

/** 이름 끝 글자의 받침으로 `이`·`가`를 고른다. 한글이 아닌 끝 글자는 `이`로 둔다. */
export function subjectParticle(name: string): '이' | '가' {
  const code = name.charCodeAt(name.length - 1) - 0xac00;
  if (code < 0 || code > 11171) return '이';
  return code % 28 === 0 ? '가' : '이';
}

/** 전국 응답의 지역 줄 전부(시도 전체 줄 포함)를 id로 찾는다. */
function nationalRowsById(national: NationalAreasV1Response | null): ReadonlyMap<string, NationalAreaRow> {
  return new Map(
    (national?.sidos ?? [])
      .flatMap((sido) => [...(sido.whole === null ? [] : [sido.whole]), ...sido.areas])
      .map((row) => [row.area.codeValueId, row] as const)
  );
}

export function presentAreaList(input: Input): AreaListView {
  // 낙찰 값 가운데와 `90% 공고 N건`은 하한율 90% 공고만 센 숫자다(core9). 그 응답에 없는 줄은 전체 숫자 그대로다.
  const floorById = nationalRowsById(input.floorNational);
  const withFloor = (row: Omit<AreaRowView, 'current'>): Omit<AreaRowView, 'current'> => {
    const floor = floorById.get(row.id);
    if (floor === undefined) return row;
    return {
      ...row,
      median: aboveFloorText(floor.aboveFloorPp),
      floorCount: floor.awardedCount ?? floor.auctionCount
    };
  };
  const participantsById = new Map(
    (input.national?.sidos ?? [])
      .flatMap((sido) => [...(sido.whole === null ? [] : [sido.whole]), ...sido.areas])
      .map((row) => [row.area.codeValueId, participantsText(row.participants)] as const)
  );
  const mineSource = input.overview.areas.filter(
    (row) => input.businessId === null || row.businessIds.includes(input.businessId)
  );
  // 내 지역은 사업장이 많이 넣을 수 있는 곳부터, 같으면 지금 열린 공고가 많은 곳(오늘 할 일이 있는 곳), 공고 많은 곳 순이다(core9 #1109).
  // 표본이 모자란 곳은 뒤로.
  const mine = mineSource
    .map((row) =>
      withFloor(
        mineRow(row, input.businessId, participantsById.get(row.reference.area.codeValueId) ?? null)
      )
    )
    .toSorted(
      (a, b) =>
        (b.businessCount ?? 0) - (a.businessCount ?? 0) ||
        (b.openCount ?? 0) - (a.openCount ?? 0) ||
        tooFewLast(a) - tooFewLast(b) ||
        b.auctionCount - a.auctionCount
    );
  const others = othersOf(input.national, input.overview.areas)
    .map((row) => withFloor(otherRow(row)))
    .toSorted((a, b) => tooFewLast(a) - tooFewLast(b) || b.auctionCount - a.auctionCount);
  const all = [...mine, ...others];
  // 처음 여는 지역은 사업장이 가장 많은 시군구다(core9). 시도 전체 줄은 공고가 넓게 섞여 내 지역의 첫 답으로 두지 않는다.
  const wholeIds = new Set(
    input.overview.areas.filter((row) => row.reference.wholeSido).map((row) => row.reference.area.codeValueId)
  );
  const firstSigungu = mine.find((row) => !wholeIds.has(row.id));
  const selectedId =
    all.find((row) => row.id === input.requestedId)?.id ?? firstSigungu?.id ?? all[0]?.id ?? null;
  const mark = (rows: typeof all) =>
    rows.map((row) => ({ ...row, current: row.id === selectedId }));
  const sidoNames = [...new Set(others.map((row) => row.sido).filter((sido) => sido !== null))];
  const groups: AreaGroupView[] = [];
  if (mine.length > 0)
    groups.push({
      key: 'mine',
      heading:
        input.businessName === null
          ? '사업장이 넣을 수 있는 곳'
          : `${input.businessName}${subjectParticle(input.businessName)} 넣을 수 있는 곳`,
      rows: mark(mine)
    });
  if (others.length > 0)
    groups.push({
      key: 'others',
      heading: sidoNames.length === 1 ? `${sidoNames[0]} 다른 지역` : '같은 시도 다른 지역',
      rows: mark(others)
    });
  return { groups, total: all.length, selectedId };
}
