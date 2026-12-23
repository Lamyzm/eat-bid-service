/** @module 책임: 고른 지역의 오늘 개찰 가운데 결과가 몇 건 나왔는지 글과 막대로 그린다. 오늘 개찰이 없으면 다음 개찰일을 말한다. */
import { formatCount } from '@/shared/lib/number-format';
import { FlowNumber } from '@/shared/ui/flow-number';
import { Progress } from '@/shared/ui/progress';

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
          {progress.next === null ? null : <p>{progress.next}</p>}
        </div>
      );
    case 'openings': {
      const { openings, opened } = progress;
      return (
        <>
          <p className='text-control whitespace-nowrap'>
            <span className='sr-only'>
              {opened === null
                ? `오늘 개찰 ${formatCount(openings)}, 결과 건수 모름`
                : `오늘 개찰 ${formatCount(openings)} 중 결과 ${formatCount(opened)}`}
            </span>
            <span aria-hidden>
              오늘 개찰 <Count value={openings} /> 중 결과{' '}
              {opened === null ? '–' : <Count value={opened} />}
            </span>
          </p>
          <Progress
            aria-hidden
            value={opened ?? 0}
            max={openings}
            className='mt-2 [&_[data-slot=progress-track]]:h-1.5 [&_[data-slot=progress-track]]:bg-line'
          />
        </>
      );
    }
  }
}

function Count({ value }: { readonly value: number }) {
  return (
    <FlowNumber
      value={value}
      kind={{ kind: 'count', unit: '건' }}
      className='font-bold text-ink-1'
    />
  );
}
