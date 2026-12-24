/** @module 책임: 접힌 `참가 제한 지역`의 이름과 지도의 짙기를 정한다. 건수가 많은 시도일수록 짙다. */
import type { OpenAuctionFacets } from '@eatbid/contracts/api/v1/auctions';

import { areaFullName, areaShortName, type AreaScope } from '@/app/(workspace)/work/_utils/areas';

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
