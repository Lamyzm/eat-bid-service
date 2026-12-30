/** @module 책임: 고른 지역의 오늘 개찰 가운데 몇 건이 남았는지는 글로, 결과가 얼마나 나왔는지는 막대로 그린다. 오늘 개찰이 없으면 다음 개찰일을 말한다. */
import { formatCount } from '@/shared/lib/number-format';
import { FlowNumber } from '@/shared/ui/flow-number';
import { RowFill } from '@/shared/ui/grow-bar';

import type { OpeningProgress } from '../utils/present-regions';

/** 두 줄 높이를 늘 비워 둔다. 지역을 바꿔 막대가 사라지거나 다음 개찰일이 붙어도 아래 목록이 움직이지 않는다. */
export function OpeningLine({ progress }: { readonly progress: OpeningProgress }) {
  return (
    <div className='min-h-10.5'>
      <ProgressText progress={progress} />
    </div>
  );
}

function ProgressText({ progress }: { readonly progress: OpeningProgress }) {
  switch (progress.kind) {
    case 'none':
      return (
        <div className='text-control tabular-nums'>
          <p>오늘은 개찰이 없어요</p>
          {progress.next === null ? null : <p className='whitespace-nowrap'>{progress.next}</p>}
        </div>
      );
    case 'unread':
      return <OpeningText parts={['오늘 개찰 ', progress.openings]} />;
    case 'done':
      return (
        <>
          <OpeningText parts={['오늘 개찰 ', progress.openings, ' 모두 결과가 나왔어요']} />
          <OpeningBar openings={progress.openings} left={0} />
        </>
      );
    case 'left':
      return (
        <>
          <OpeningText parts={['오늘 개찰 ', progress.openings, ' 중 ', progress.left, ' 남음']} />
          <OpeningBar openings={progress.openings} left={progress.left} />
        </>
      );
  }
}

/** 글과 건수를 차례로 잇는다. 숫자를 굴리는 부품은 읽어 줄 글이 못 되어, 읽어 줄 글을 같은 조각으로 따로 쓴다. */
function OpeningText({ parts }: { readonly parts: readonly (string | number)[] }) {
  return (
    <p className='text-control whitespace-nowrap'>
      <span className='sr-only'>
        {parts.map((part) => (typeof part === 'number' ? formatCount(part) : part)).join('')}
      </span>
      <span aria-hidden>
        {parts.map((part, index) =>
          typeof part === 'number' ? (
            <FlowNumber
              key={index}
              value={part}
              kind={{ kind: 'count', unit: '건' }}
              followed={index < parts.length - 1}
              className='font-bold text-ink-1'
            />
          ) : (
            part
          )
        )}
      </span>
    </p>
  );
}

/** 결과가 나온 비율이다. 글이 같은 것을 말하므로 읽기 도구에는 감춘다. */
function OpeningBar({ openings, left }: { readonly openings: number; readonly left: number }) {
  return (
    <span aria-hidden className='relative mt-2 block h-1.5 overflow-hidden rounded-full bg-line'>
      <RowFill share={(openings - left) / openings} className='rounded-full bg-primary' />
    </span>
  );
}
