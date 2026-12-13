/** @module 책임: 포인터 자리에서 가장 가까운 그림 점 하나를 고른다(그림마다 팁 하나가 그 점에 붙는다). */

export interface PlotPoint {
  readonly id: string;
  readonly x: number;
  readonly y: number;
}

/**
 * 화면 좌표 거리로 가장 가까운 점을 돌려준다. `maxDistance`보다 멀면 null — 빈 자리에 팁이 엉뚱한 점을 가리키지 않게 한다.
 * 같은 거리면 먼저 온 점이다(배열 순서가 곧 그리는 순서라 위에 그린 점보다 아래 점이 이기지 않게 부르는 쪽이 순서를 정한다).
 */
export function nearestPoint<T extends PlotPoint>(
  points: readonly T[],
  x: number,
  y: number,
  maxDistance = Number.POSITIVE_INFINITY
): T | null {
  let best: T | null = null;
  let bestDistance = maxDistance * maxDistance;
  for (const point of points) {
    const distance = (point.x - x) ** 2 + (point.y - y) ** 2;
    if (distance < bestDistance || (best === null && distance === bestDistance)) {
      best = point;
      bestDistance = distance;
    }
  }
  return best;
}
