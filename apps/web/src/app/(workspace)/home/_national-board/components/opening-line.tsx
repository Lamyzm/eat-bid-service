/** @module 책임: 고른 지역의 오늘 개찰 가운데 몇 건이 남았는지는 글로, 결과가 얼마나 나왔는지는 막대로 그린다. 오늘 개찰이 없으면 다음 개찰일을 말한다. */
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
          {progress.next === null ? null : <p className='whitespace-nowrap'>{progress.next}</p>}
        </div>
      );
    case 'openings': {
      const { openings, opened } = progress;
      return (
        <>
          <p className='text-control whitespace-nowrap'>
            <span className='sr-only'>{openingText(openings, opened)}</span>
            <span aria-hidden>
              오늘 개찰 <Count value={openings} />
              <LeftText openings={openings} opened={opened} />
            </span>
          </p>
          {opened === null ? null : (
            <Progress
              aria-hidden
              value={opened}
              max={openings}
              className='mt-2 [&_[data-slot=progress-track]]:h-1.5 [&_[data-slot=progress-track]]:bg-line'
            />
          )}
        </>
      );
    }
  }
}

/** 읽어 줄 글이다. 화면의 글은 숫자만 따로 그려 여기와 같은 말을 한다. */
function openingText(openings: number, opened: number | null): string {
  const whole = `오늘 개찰 ${formatCount(openings)}`;
  if (opened === null) return whole;
  return opened === openings
    ? `${whole} 모두 결과가 나왔어요`
    : `${whole} 중 ${formatCount(openings - opened)} 남음`;
}

/** `중 3,233건 남음`이다. 결과를 아직 하나도 읽지 못했으면 몇 건이 남았는지 모르므로 쓰지 않는다. */
function LeftText({
  openings,
  opened
}: {
  readonly openings: number;
  readonly opened: number | null;
}) {
  if (opened === null) return null;
  if (opened === openings) return ' 모두 결과가 나왔어요';
  return (
    <>
      {' '}
      중 <Count value={openings - opened} /> 남음
    </>
  );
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
