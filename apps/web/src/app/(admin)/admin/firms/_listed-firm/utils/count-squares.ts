/**
 * @module 책임: 건수만큼의 네모를 정한 넓이 안에 다 놓는 크기와 자리를 정한다. 수가 적으면 큰 네모, 많으면 작은 네모가 되어 칸의 높이가 바뀌지 않는다(#1689).
 */

/** 네모를 놓는 그림의 넓이다. SVG의 viewBox로 쓴다. */
export const SQUARES_BOX = { width: 160, height: 46 } as const;
const LARGEST = 15;
const SMALLEST = 1;
/** 네모 한 변에 견준 사이다. */
const GAP = 0.22;

function columns(size: number, length: number): number {
  return Math.floor((length + GAP * size) / ((1 + GAP) * size));
}

/** 다 들어가는 가장 큰 한 변이다. */
function sizeFor(count: number): number {
  for (let size = LARGEST; size > SMALLEST; size -= 0.1) {
    if (columns(size, SQUARES_BOX.width) * columns(size, SQUARES_BOX.height) >= count) return size;
  }
  return SMALLEST;
}

/** 네모들을 한 줄로 이은 SVG path다. 아래 줄부터 채우지 않고 왼쪽 위에서 시작한다. 0건이면 빈 글이다. */
export function squaresPath(count: number): string {
  const size = sizeFor(count);
  const perRow = columns(size, SQUARES_BOX.width);
  const step = (1 + GAP) * size;
  const side = size.toFixed(2);
  return Array.from({ length: count }, (_, index) => {
    const x = (index % perRow) * step;
    const y = Math.floor(index / perRow) * step;
    return `M${x.toFixed(2)} ${y.toFixed(2)}h${side}v${side}h-${side}z`;
  }).join('');
}

/** 네모가 실제로 차지하는 높이다. 그림이 칸 아래에 붙게 viewBox를 이 높이로 자른다. */
export function squaresHeight(count: number): number {
  if (count === 0) return 0;
  const size = sizeFor(count);
  const rows = Math.ceil(count / columns(size, SQUARES_BOX.width));
  return Math.min(rows * size + (rows - 1) * GAP * size, SQUARES_BOX.height);
}
