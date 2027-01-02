/** @module 책임: 접힌 `참가 제한 지역`의 이름과 그림을 정한다. 고른 지역이 한 시도 안이면 그 시도의 시군구 타일, 여러 시도이거나 전국이면 건수로 짙기를 정한 전국 지도다. */
import type { OpenAuctionFacets } from '@eatbid/contracts/api/v1/auctions';

import { areaFullName, areaShortName, type AreaScope } from '@/entities/open-notice/utils/areas';
import type { NoticeSummary } from '@/entities/open-notice/utils/notice-summary';
import type { Seat } from '@/entities/sido-map/utils/seat-picture';

import { areaCounts } from './area-counts';
import { hasSeats, seatAreas } from './area-seats';

/** 0건도 지도의 모양은 보이게 한다. */
const FAINTEST = 0.16;

export function areaFaceName({ picked }: AreaScope): string {
  const [first] = picked;
  if (first === undefined) return '전국';
  return picked.length === 1
    ? areaFullName(first)
    : `${areaShortName(first)} 외\u00a0${picked.length - 1}곳`;
}

export interface SidoHeat {
  readonly id: string;
  readonly shapeKeys: readonly string[];
  readonly opacity: number;
}

/** 면적이 아니라 짙기로 견주므로 제곱근으로 펴서 적은 시도끼리도 차이가 보이게 한다. */
export function sidoHeats(sidos: OpenAuctionFacets['eligibilitySidos']): readonly SidoHeat[] {
  const most = Math.max(1, ...sidos.map(({ count }) => count));
  return sidos.map(({ sido, shapeKeys, count }) => ({
    id: sido.codeValueId,
    shapeKeys,
    opacity: FAINTEST + (1 - FAINTEST) * Math.sqrt(count / most)
  }));
}

export interface FaceSeat {
  readonly code: string;
  readonly seat: Seat;
  /** 이 시군구를 골라서 남는 공고 수다. 고르지 않은 시군구는 null이다. */
  readonly count: number | null;
}

export type AreaPicture =
  | { readonly kind: 'nation'; readonly sidos: readonly SidoHeat[] }
  | {
      readonly kind: 'sido';
      readonly columns: number;
      readonly rows: number;
      /** 시도 전체가 함께 켜져 있다. */
      readonly isWhole: boolean;
      readonly seats: readonly FaceSeat[];
    };

export function areaPicture(
  summary: Pick<NoticeSummary, 'areas' | 'facets' | 'filter'>
): AreaPicture {
  const { areas, facets } = summary;
  const shown = [...areas.picked, ...areas.added];
  const [sidoCode, ...others] = new Set(shown.map((area) => area.sidoCode));
  // 여러 시도를 고르면 한 시도의 타일만으로는 나머지가 보이지 않는다.
  if (sidoCode === undefined || others.length > 0 || !hasSeats(sidoCode))
    return { kind: 'nation', sidos: sidoHeats(facets.eligibilitySidos) };
  const countOf = areaCounts(summary);
  const sigungus = new Map(
    shown.filter(({ sigungu }) => sigungu !== null).map((area) => [area.code, area])
  );
  const { columns, rows, seats } = seatAreas(sidoCode, [...sigungus.keys()]);
  return {
    kind: 'sido',
    columns,
    rows,
    isWhole: shown.some(({ sigungu }) => sigungu === null),
    seats: [...seats].map(([code, seat]) => {
      const area = sigungus.get(code);
      return { code, seat, count: area === undefined ? null : countOf(area) };
    })
  };
}
