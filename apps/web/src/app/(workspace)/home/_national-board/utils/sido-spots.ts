/**
 * @module 책임: 큰 지도에 시도 이름표가 설 자리와 지도의 틀을 정한다. 자리는 지리 좌표가 아니라 도형 파일(`sido-shapes.svg`) 좌표판 위의 점이다. 열여섯 이름표가
 * 12px 글자로 겹치지 않는 폭은 `national-map.css`가 함께 정한다.
 */
import { SIDO_MAP_SIZE } from '@/entities/sido-map/utils/sido-map-size';

/** 좌표판의 왼쪽에는 빈 바다가 넓다. 이만큼 잘라 같은 자리에 지도를 더 크게 세운다. */
const LEFT_SEA = 58;
const FRAME_WIDTH = 384;

/** 지도 틀의 가로세로 비와, 좌표판을 그 틀에 맞추는 폭과 왼쪽 자리다(%). */
export const MAP_FRAME = {
  aspectRatio: `${FRAME_WIDTH} / ${SIDO_MAP_SIZE.height}`,
  canvasWidth: `${(SIDO_MAP_SIZE.width / FRAME_WIDTH) * 100}%`,
  canvasLeft: `${(-LEFT_SEA / FRAME_WIDTH) * 100}%`
} as const;

/**
 * 도형 둘레의 가운데에서 시작해, 섬과 만이 둘레를 늘리거나 안에 다른 시도를 품은 곳만 눈에 보이는 땅의 가운데로 옮겼다. 대전은 바로 위 세종의 이름표와 닿지
 * 않게, 경남은 위의 대구 도형을 덮지 않게 내렸다. 도(道)를 광역시보다 앞에 적는다 — 도형이 여럿인 시도(전남광주)는 앞에 적힌 도형의 자리에 선다.
 */
const SPOTS: readonly { readonly shape: string; readonly x: number; readonly y: number }[] = [
  { shape: 'gangwon', x: 276, y: 114.5 },
  { shape: 'gyeonggi', x: 172, y: 167 },
  { shape: 'north-chungcheong', x: 235.5, y: 221.5 },
  { shape: 'north-gyeongsang', x: 316, y: 273.5 },
  { shape: 'north-jeolla', x: 170, y: 342.5 },
  { shape: 'south-chungcheong', x: 126, y: 256.5 },
  { shape: 'south-gyeongsang', x: 279.5, y: 384 },
  { shape: 'south-jeolla', x: 132, y: 439.5 },
  { shape: 'jeju', x: 112.5, y: 609.5 },
  { shape: 'busan', x: 355.5, y: 407.5 },
  { shape: 'daegu', x: 303, y: 327 },
  { shape: 'daejeon', x: 200, y: 289.5 },
  { shape: 'gwangju', x: 140.5, y: 408 },
  { shape: 'incheon', x: 97, y: 138 },
  { shape: 'sejong', x: 171.5, y: 244 },
  { shape: 'seoul', x: 149.5, y: 111.5 },
  { shape: 'ulsan', x: 379.5, y: 359 }
];

/** 좁은 지도에서 12px 글자가 옆 이름표와 겹치는 시도다. 그때는 고르거나 타일에 보일 때만 이름이 선다. */
const CROWDED: ReadonlySet<string> = new Set(['sejong', 'ulsan']);

export interface SidoSpot {
  /** 지도 틀 안의 자리다(%). */
  readonly left: number;
  readonly top: number;
  readonly crowded: boolean;
}

/** 도형을 모르는 시도는 지도에 이름표를 세우지 않는다. 그 시도는 고르기 목록에 남는다. */
export function sidoSpot(shapeKeys: readonly string[]): SidoSpot | null {
  const spot = SPOTS.find(({ shape }) => shapeKeys.includes(shape));
  return spot === undefined
    ? null
    : {
        left: ((spot.x - LEFT_SEA) / FRAME_WIDTH) * 100,
        top: (spot.y / SIDO_MAP_SIZE.height) * 100,
        crowded: CROWDED.has(spot.shape)
      };
}
