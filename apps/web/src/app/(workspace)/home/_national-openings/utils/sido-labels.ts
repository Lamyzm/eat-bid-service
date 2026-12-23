/**
 * @module 책임: 큰 지도에 붙일 시도 이름표의 자리와, 지도 크기마다 어느 이름표를 보일지를 정한다. 날마다 많은 시도가 달라 겹치는 짝을 미리 정할 수 없으므로,
 * 많은 시도부터 놓아 보고 앞서 놓은 것과 겹치면 놓지 않는다. 어느 시도를 골랐는지는 보지 않는다 — 고를 때마다 자리를 다시 정하면 옆 시도의 건수가 사라진다.
 * 창을 재지 않아 서버가 그린 그림도 같다.
 */
import { SIDO_MAP_SIZE } from '@/entities/sido-map/utils/sido-map-size';

import { groupDigits } from '@/shared/lib/number-format';

import type { SidoCount } from './present-openings';

type Box = readonly [left: number, top: number, right: number, bottom: number];

/**
 * 도형마다 이름표 가운데가 설 자리다. 지리 좌표가 아니라 도형 파일(`sido-shapes.svg`) 좌표판 위의 점이다. 도형 둘레의 가운데에서 시작해, 섬과 만이 둘레를
 * 늘리거나 안에 다른 시도를 품은 곳만 눈에 보이는 땅의 가운데로 옮겼고, 대전은 바로 위 세종의 이름표와 닿지 않게 아래로 내렸다. 도(道)를
 * 광역시보다 앞에 적는다 — 도형이 여럿인 시도(전남광주)는 앞에 적힌 도형의 자리에 선다.
 */
const LABEL_POINTS: readonly { readonly shape: string; readonly x: number; readonly y: number }[] =
  [
    { shape: 'gangwon', x: 276, y: 114.5 },
    { shape: 'gyeonggi', x: 172, y: 167 },
    { shape: 'north-chungcheong', x: 235.5, y: 221.5 },
    { shape: 'north-gyeongsang', x: 316, y: 273.5 },
    { shape: 'north-jeolla', x: 170, y: 342.5 },
    { shape: 'south-chungcheong', x: 126, y: 256.5 },
    { shape: 'south-gyeongsang', x: 279.5, y: 373.5 },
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

/**
 * 겹침을 셈할 글자 크기다(좌표판 단위). 이름표가 붙는 가장 작은 지도(18rem)에서 12px 글자가 지도 폭의 1/24이다. 지도가 커지면 큰 이름표는 1/27까지,
 * 작은 이름표는 1/41까지 상대 크기가 줄어드므로 여기서 겹치지 않으면 어느 크기에서도 겹치지 않는다. `openings.css`의 글자 크기·문턱과 짝이다.
 */
const MAJOR = SIDO_MAP_SIZE.width / 24;
const MINOR_WIDE = SIDO_MAP_SIZE.width / 41;

/** 이름표를 크게 붙이는 비율이다. 시안이 이름을 붙인 여섯 시도가 여기에 든다. */
const MAJOR_SHARE = 0.45;

/** 도(道) 안이나 옆에 있는 작은 시도의 도형이다. */
const CITY_SHAPES: ReadonlySet<string> = new Set([
  'busan',
  'daegu',
  'daejeon',
  'gwangju',
  'incheon',
  'sejong',
  'seoul',
  'ulsan'
]);

/**
 * 이름표를 누른 자리에 작은 시도의 도형이 있으면 그 시도다. 옆 시도의 이름표가 덮은 자리를 눌러도 눈에 보이는 도형이 골라진다. 도(道)의 도형은 이름표에
 * 양보한다 — 서울 이름표 아래는 대부분 경기다. `shapes`는 누른 자리의 도형 id다.
 */
export function citySidoAt(sidos: readonly SidoCount[], shapes: readonly string[]): string | null {
  const city = shapes.find((shape) => CITY_SHAPES.has(shape));
  if (city === undefined) return null;
  return sidos.find(({ shapeKeys }) => shapeKeys.includes(city))?.id ?? null;
}

export interface SidoLabel {
  readonly id: string;
  readonly name: string;
  readonly count: string;
  /** 지도 틀 안의 자리다(%). */
  readonly left: number;
  readonly top: number;
  readonly major: boolean;
  /** 이 이름표가 겹치지 않는 지도 크기다. 큰 이름표는 늘 둘 다다. */
  readonly fits: readonly ('narrow' | 'wide')[];
}

interface Spot {
  readonly sido: SidoCount;
  readonly count: string;
  readonly x: number;
  readonly y: number;
}

function spotOf(sido: SidoCount): Spot | null {
  const point = LABEL_POINTS.find(({ shape }) => sido.shapeKeys.includes(shape));
  return point === undefined
    ? null
    : { sido, count: groupDigits(sido.count), x: point.x, y: point.y };
}

/** 두 줄(이름, 건수) 이름표가 차지하는 상자다. 한글은 글자 크기만큼, 숫자는 그 0.62배를 잡는다. */
function boxOf({ sido, count, x, y }: Spot, size: number): Box {
  const half = (Math.max(sido.name.length, count.length * 0.62) * size) / 2;
  const tall = 1.18 * size;
  return [x - half, y - tall, x + half, y + tall];
}

function overlaps(left: Box, right: Box): boolean {
  return left[0] < right[2] && right[0] < left[2] && left[1] < right[3] && right[1] < left[3];
}

/** 앞에서부터 놓고, 앞서 놓은 것과 겹치는 것은 뺀다. */
function place(spots: readonly Spot[], size: number, taken: readonly Box[]) {
  const boxes = [...taken];
  const placed = new Set<string>();
  for (const spot of spots) {
    const box = boxOf(spot, size);
    if (boxes.some((other) => overlaps(box, other))) continue;
    boxes.push(box);
    placed.add(spot.sido.id);
  }
  return { boxes, placed };
}

export function sidoLabels(sidos: readonly SidoCount[]): readonly SidoLabel[] {
  const spots = sidos
    .map(spotOf)
    .filter((spot) => spot !== null)
    .toSorted((left, right) => right.sido.count - left.sido.count);
  const majors = place(
    spots.filter(({ sido }) => sido.share > MAJOR_SHARE),
    MAJOR,
    []
  );
  const rest = spots.filter(({ sido }) => !majors.placed.has(sido.id));
  const narrow = place(rest, MAJOR, majors.boxes).placed;
  const wide = place(rest, MINOR_WIDE, majors.boxes).placed;
  return spots.flatMap(({ sido, count, x, y }) => {
    const major = majors.placed.has(sido.id);
    const fits = (['narrow', 'wide'] as const).filter(
      (size) => major || (size === 'narrow' ? narrow : wide).has(sido.id)
    );
    if (fits.length === 0) return [];
    return [
      {
        id: sido.id,
        name: sido.name,
        count,
        left: (x / SIDO_MAP_SIZE.width) * 100,
        top: (y / SIDO_MAP_SIZE.height) * 100,
        major,
        fits
      }
    ];
  });
}
