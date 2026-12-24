/** @module 책임: 넣은 공고를 이루는 결과 갈래의 몫을 막대 하나로 이어 그리고, 범례에 갈래마다 건수를 적는다. */
import { groupDigits } from '@/shared/lib/number-format';
import { TileLegend } from '@/shared/ui/expand-board/tile-face';

import type { ResultPart } from '@/app/(workspace)/results/_utils/results';
import { isNumbered } from '../utils/present-wins';
import './wins.css';

export function ResultStack({ parts }: { readonly parts: readonly ResultPart[] }) {
  return (
    <>
      <div
        aria-hidden
        data-slot='result-stack'
        className='flex shrink-0 gap-0.5 overflow-hidden rounded-control text-control font-extrabold tabular-nums'
      >
        {parts
          .filter((part) => part.count > 0)
          .map((part) => (
            <span
              key={part.result}
              data-result={part.result}
              className='flex min-w-1 items-center justify-center'
              style={{ flexGrow: part.count, flexBasis: 0 }}
            >
              {isNumbered(part) ? groupDigits(part.count) : null}
            </span>
          ))}
      </div>
      <TileLegend>
        {parts.map((part) => (
          <span key={part.result} data-slot='legend-mark'>
            <span aria-hidden data-result={part.result} />
            {part.name}
            <b className='tabular-nums'>{groupDigits(part.count)}</b>
          </span>
        ))}
      </TileLegend>
    </>
  );
}
