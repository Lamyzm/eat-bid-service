/** @module 책임: 한 줄 위의 점이 겹치면 위아래로 번갈아 비켜 세운다. 넘겨받은 차례대로 놓아 앞의 점이 줄 위를 지킨다. */
const SPACE = 1.5;

export interface SwarmSpot {
  readonly along: number;
  readonly across: number;
}

export function swarm(places: readonly number[], radius: number): readonly SwarmSpot[] {
  const reach = radius * 2 + SPACE;
  const put: SwarmSpot[] = [];
  for (const along of places) {
    let across = 0;
    let step = 0;
    while (put.some((spot) => Math.hypot(spot.along - along, spot.across - across) < reach)) {
      step += 1;
      across = (step % 2 === 1 ? -1 : 1) * Math.ceil(step / 2) * reach;
    }
    put.push({ along, across });
  }
  return put;
}
