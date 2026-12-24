/** @module 책임: 시도 지도 도형 17칸의 id를 적는다. 도형 묶음(`svg-maps:south-korea-sido`)의 id 그대로이고 서버가 시도마다 `shapeKeys`로 싣는다. */

/** 도형 파일(`components/sido-shapes.svg`)의 `path` id와 같다. 시험이 둘을 견준다. */
export const SIDO_SHAPE_KEYS = [
  'busan',
  'daegu',
  'daejeon',
  'gangwon',
  'gwangju',
  'gyeonggi',
  'incheon',
  'jeju',
  'north-chungcheong',
  'north-gyeongsang',
  'north-jeolla',
  'sejong',
  'seoul',
  'south-chungcheong',
  'south-gyeongsang',
  'south-jeolla',
  'ulsan'
] as const;

const KNOWN: ReadonlySet<string> = new Set(SIDO_SHAPE_KEYS);

/** 도형이 있는 id만 남긴다. 서버가 모르는 id를 실으면 그 시도는 지도에서 빠지고 목록에는 남는다. */
export function drawableShapeKeys(shapeKeys: readonly string[]): readonly string[] {
  return shapeKeys.filter((key) => KNOWN.has(key));
}

/** 어느 시도도 쓰지 않은 도형이다. 0건인 시도가 응답에서 빠져도 지도에 구멍이 나지 않게 바탕으로 그린다. */
export function unusedShapeKeys(used: Iterable<string>): readonly string[] {
  const taken = new Set(used);
  return SIDO_SHAPE_KEYS.filter((key) => !taken.has(key));
}
