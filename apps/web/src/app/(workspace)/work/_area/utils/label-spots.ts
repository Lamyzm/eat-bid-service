/**
 * @module 책임: 큰 지도의 이름표 자리를 정한다. 도형을 나눠 갖는 시도(전남광주와 통합 전의 광주·전남)는 자리 하나에 함께 서서 글자가 겹치지 않는다(#1706).
 * 참가 제한 지역의 건수는 한 공고가 여러 지역에 열릴 수 있어 더하지 않고 줄마다 그대로 적는다.
 */
import { sidoSpot, type SidoSpot } from './sido-spots';

export interface LabelSpot<Sido> extends SidoSpot {
  /** 도형을 많이 가진 시도가 앞이다. */
  readonly sidos: readonly Sido[];
}

/** 도형이 하나라도 겹치는 시도끼리 잇는다. 도형을 모르는 시도는 지도에 서지 않는다. */
export function labelSpots<Sido extends { readonly shapeKeys: readonly string[] }>(
  sidos: readonly Sido[]
): readonly LabelSpot<Sido>[] {
  const groups = sidos.reduce<readonly (readonly Sido[])[]>((found, sido) => {
    const shares = (group: readonly Sido[]) =>
      group.some(({ shapeKeys }) => shapeKeys.some((key) => sido.shapeKeys.includes(key)));
    return [
      ...found.filter((group) => !shares(group)),
      [...found.filter(shares).flat(), sido]
    ];
  }, []);
  return groups.flatMap((group) => {
    const spot = sidoSpot(group.flatMap(({ shapeKeys }) => shapeKeys));
    return spot === null
      ? []
      : [
          {
            ...spot,
            sidos: group.toSorted((left, right) => right.shapeKeys.length - left.shapeKeys.length)
          }
        ];
  });
}
