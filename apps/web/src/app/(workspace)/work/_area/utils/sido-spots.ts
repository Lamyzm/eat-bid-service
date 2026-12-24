/**
 * @module 책임: 지역을 고르는 큰 지도의 틀과 시도 이름표의 자리를 정한다. 자리는 지리 좌표가 아니라 도형 파일(`sido-shapes.svg`) 좌표판 위의 점이고 홈 현황판과 같은
 * 값이다. 두 화면이 함께 서면 `entities/sido-map`으로 모은다.
 */
import { SIDO_MAP_SIZE } from '@/entities/sido-map/utils/sido-map-size';

/** 좌표판 왼쪽의 빈 바다를 이만큼 잘라 같은 자리에 지도를 더 크게 세운다. */
const SEA = 58;
const WIDTH = 384;
const percent = (part: number, whole: number) => (part / whole) * 100;

export const MAP_FRAME = {
  aspectRatio: `${WIDTH} / ${SIDO_MAP_SIZE.height}`,
  canvasWidth: `${percent(SIDO_MAP_SIZE.width, WIDTH)}%`,
  canvasLeft: `${percent(-SEA, WIDTH)}%`
} as const;

/** 도(道)를 광역시보다 앞에 적는다. 도형이 여럿인 시도(전남광주)는 앞에 적힌 도형의 자리에 선다. */
const SPOTS = new Map<string, readonly [x: number, y: number]>([
  ['gangwon', [276, 114.5]],
  ['gyeonggi', [172, 167]],
  ['north-chungcheong', [235.5, 221.5]],
  ['north-gyeongsang', [316, 273.5]],
  ['north-jeolla', [170, 342.5]],
  ['south-chungcheong', [126, 256.5]],
  ['south-gyeongsang', [279.5, 384]],
  ['south-jeolla', [132, 439.5]],
  ['jeju', [112.5, 609.5]],
  ['busan', [355.5, 407.5]],
  ['daegu', [303, 327]],
  ['daejeon', [200, 289.5]],
  ['gwangju', [140.5, 408]],
  ['incheon', [97, 138]],
  ['sejong', [171.5, 244]],
  ['seoul', [149.5, 111.5]],
  ['ulsan', [379.5, 359]]
]);

export interface SidoSpot {
  /** 지도 틀 안의 자리다(%). */
  readonly left: number;
  readonly top: number;
}

/** 도형을 모르는 시도는 지도에 서지 않는다. */
export function sidoSpot(shapeKeys: readonly string[]): SidoSpot | null {
  for (const [shape, [x, y]] of SPOTS)
    if (shapeKeys.includes(shape))
      return { left: percent(x - SEA, WIDTH), top: percent(y, SIDO_MAP_SIZE.height) };
  return null;
}
