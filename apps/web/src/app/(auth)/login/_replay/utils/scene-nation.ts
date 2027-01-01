/** @module 책임: 셋째 장면 — 투찰 줄의 네모가 하나씩 갈라져 전국 지도의 제자리로 가는 그림 — 을 소유한다. 건수만 보이고 투찰을 값으로 나누지 않는다. */
import { DOTS, DOT_ORDER, DOT_SEATS, WINNER, toneOfSeat } from './replay-layout';
import type { Places } from './replay-places';
import { box, during, easeInOut, mix, snap, type Mark } from './replay-shapes';

/** 낙찰 장면의 하한선과 이름표는 이어받지 않는다. 옅은 새 칸 위에 그리면 주황 띠가 모난 채로 덮인다. */
export function nationScene(time: number, places: Places) {
  const { row, map } = places;
  const marks: readonly Mark[] = DOTS.map(({ tone }, dot) => {
    const lag = 0.3 * DOT_ORDER[dot]!;
    const seat = DOT_SEATS[dot]!;
    const [seatX, seatY] = row.at(seat);
    const [x, y] = map.at(dot);
    const moved = easeInOut(during(time, 0.1 + lag, 0.7 + lag));
    const size = mix(seat === WINNER ? row.winnerSize : row.size, map.size, moved);
    return box({
      x: mix(seatX, x, moved),
      y: mix(seatY, y, moved),
      width: size,
      height: size,
      from: toneOfSeat(seat),
      to: tone,
      blend: snap(moved)
    });
  });
  return { marks, captioned: time > 0.85 };
}
