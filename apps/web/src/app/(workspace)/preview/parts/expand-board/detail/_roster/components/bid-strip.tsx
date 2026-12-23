/** @module 책임: 이 공고에 들어온 값들이 하한에서 92%까지 어디에 몰렸는지 점 띠로 그린다. 글자는 HTML이라 칸이 좁아도 줄지 않는다. */
/** 구간마다 참여 수다. 표본이라 가운데에 몰린 모양만 흉내 낸다. */
const COUNTS = [0, 1, 0, 2, 3, 4, 5, 6, 5, 6, 4, 4, 3, 2, 2, 1, 0, 1, 0, 0, 0, 1];

/** 점 하나는 참여 한 곳이다. 같은 구간의 점은 가운데 줄에서 위아래로 번갈아 쌓는다. */
const DOTS = COUNTS.flatMap((count, bin) =>
  Array.from({ length: count }, (_, order) => ({
    key: `${bin}-${order}`,
    x: ((bin + 0.5) / COUNTS.length) * 100,
    y: 50 + (order % 2 === 0 ? 1 : -1) * Math.ceil(order / 2) * 16
  }))
);

export function BidStrip() {
  return (
    <div className='mt-3 shrink-0 text-table text-tile-sub tabular-nums'>
      <div aria-hidden className='relative h-10 border-l-2 border-tile-mark'>
        <span className='absolute inset-x-0 top-1/2 h-px bg-tile-line' />
        {DOTS.map(({ key, x, y }) => (
          <span
            key={key}
            className='absolute size-1.5 -translate-1/2 rounded-full bg-tile-mark opacity-55'
            style={{ left: `${x}%`, top: `${y}%` }}
          />
        ))}
      </div>
      <p className='mt-1 flex justify-between'>
        <span>하한 88.024%</span>
        <span>92%</span>
      </p>
    </div>
  );
}
