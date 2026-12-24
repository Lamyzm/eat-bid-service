/** @module 책임: 펼친 칸 왼쪽 아래의 결과 줄 — 갈래마다의 막대, 건수, 넣은 공고에서의 몫 — 을 그린다. */
import { groupDigits } from '@/shared/lib/number-format';

import type { ResultPart } from '@/app/(workspace)/results/_utils/results';
import { shareText } from '@/app/(workspace)/results/_utils/share';
import './wins.css';

/** 0건이 아닌 막대의 가장 짧은 길이다. 한 건도 눈에 보인다. */
const LEAST = 1.2;

export function ResultLines({
  entered,
  parts
}: {
  readonly entered: number;
  readonly parts: readonly ResultPart[];
}) {
  return (
    <dl
      data-slot='result-lines'
      className='mt-auto grid grid-cols-[auto_minmax(0,1fr)_auto_auto] gap-x-2 gap-y-3 text-label tabular-nums'
    >
      {parts.map(({ result, name, count }) => (
        <div key={result} className='col-span-full grid grid-cols-subgrid items-center'>
          <dt className='font-bold whitespace-nowrap'>{name}</dt>
          <dd aria-hidden className='h-5 overflow-hidden rounded-chip bg-tile-track'>
            <span
              data-result={result}
              className='block h-full rounded-chip'
              style={{ width: count === 0 ? 0 : `${Math.max(LEAST, (count / entered) * 100)}%` }}
            />
          </dd>
          <dd className='text-right text-control font-bold whitespace-nowrap'>
            {groupDigits(count)}건
          </dd>
          <dd className='text-right text-tile-sub'>{shareText(count, entered)}</dd>
        </div>
      ))}
    </dl>
  );
}
