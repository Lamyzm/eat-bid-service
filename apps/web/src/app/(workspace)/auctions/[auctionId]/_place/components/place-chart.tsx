/**
 * @module 책임: "값이 놓인 자리" 한 줄 그림을 그린다 — 기초금액 대비 % 눈금 위에 하한선·하한미달 면을 두고, 낙찰 값과 사업장마다 eatbid 값·
 * 내 값을 한 줄씩 점과 숫자로 놓는다.
 */
import { cn } from '@/shared/lib/cn';

import type { PlaceView } from '../utils/present-place';

type Line =
  | { readonly kind: 'head'; readonly key: string; readonly name: string }
  | {
      readonly kind: 'mark';
      readonly key: string;
      readonly label: string;
      readonly pos: number;
      readonly text: string;
      readonly tone: 'winning' | 'ours' | 'mine';
    };

function linesOf(view: PlaceView): readonly Line[] {
  const winning: Line[] =
    view.winning === null
      ? []
      : [
          {
            kind: 'mark',
            key: 'winning',
            label: '낙찰 값',
            pos: view.winning.pos,
            text: view.winning.text,
            tone: 'winning'
          }
        ];
  return [
    ...winning,
    ...view.groups.flatMap((group): Line[] => [
      { kind: 'head', key: `${group.key}-head`, name: group.name },
      ...group.marks.map(
        (mark): Line => ({
          kind: 'mark',
          key: mark.key,
          label: mark.label,
          pos: mark.pos,
          text: mark.text,
          tone: mark.label === 'eatbid 값' ? 'ours' : 'mine'
        })
      )
    ])
  ];
}

const DOT: Readonly<Record<'winning' | 'ours' | 'mine', string>> = {
  winning: 'bg-brand',
  ours: 'bg-card ring-2 ring-brand rotate-45 rounded-none size-2.5',
  mine: 'bg-ink-1'
};

/** 점 옆 숫자는 오른쪽 끝 가까이면 점 왼쪽에 둔다. 그래야 그림 밖으로 밀리지 않는다. */
function labelSide(pos: number): string {
  return pos > 75 ? 'right-full mr-2' : 'left-full ml-2';
}

export function PlaceChart({ view }: { readonly view: PlaceView }) {
  const lines = linesOf(view);
  return (
    <section
      aria-labelledby='place-title'
      data-slot='place-chart'
      className='grid gap-3 rounded-panel bg-card px-7 py-5'
    >
      <h2 id='place-title' className='text-body font-bold'>
        값이 놓인 자리
      </h2>
      <p className='sr-only'>{view.summary}</p>
      <div aria-hidden className='grid grid-cols-[11rem_minmax(0,1fr)]'>
        <div className='grid content-start pt-7'>
          {lines.map((line) => (
            <span
              key={line.key}
              className={cn(
                'flex h-8 items-center truncate pr-3 text-label',
                line.kind === 'head' || line.tone === 'winning'
                  ? 'font-bold text-ink-1'
                  : 'pl-3 text-ink-2'
              )}
            >
              {line.kind === 'head' ? line.name : line.label}
            </span>
          ))}
        </div>
        <div className='grid gap-1'>
          <div className='relative grid content-start pt-7'>
            {view.floor === null ? null : (
              <>
                <span
                  className='absolute inset-y-0 left-0 bg-danger-weak'
                  style={{ width: `${view.floor.pos}%` }}
                />
                <span
                  className='absolute inset-y-0 border-l border-dashed border-danger'
                  style={{ left: `${view.floor.pos}%` }}
                />
                <span
                  className='absolute top-0 mr-1.5 -translate-x-full text-label font-semibold whitespace-nowrap text-danger'
                  style={{ left: `${view.floor.pos}%` }}
                >
                  하한미달
                </span>
                <span
                  className='absolute top-0 ml-1.5 text-label font-semibold whitespace-nowrap text-danger tabular-nums'
                  style={{ left: `${view.floor.pos}%` }}
                >
                  하한선 {view.floor.text}
                </span>
              </>
            )}
            {lines.map((line) => (
              <span key={line.key} className='relative h-8'>
                {line.kind === 'head' ? null : (
                  <>
                    <span className='absolute inset-x-0 top-1/2 h-px bg-line' />
                    <span
                      className='absolute top-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center'
                      style={{ left: `${line.pos}%` }}
                    >
                      <span className={cn('block size-3 rounded-full', DOT[line.tone])} />
                      <span
                        className={cn(
                          'absolute text-label font-semibold whitespace-nowrap tabular-nums',
                          labelSide(line.pos),
                          line.tone === 'mine' ? 'text-ink-1' : 'text-brand-strong'
                        )}
                      >
                        {line.text}
                      </span>
                    </span>
                  </>
                )}
              </span>
            ))}
          </div>
          <div className='relative h-5'>
            {view.ticks.map((tick, index) => (
              <span
                key={tick.text}
                className={cn(
                  'absolute text-label text-ink-3 tabular-nums',
                  index === 0
                    ? ''
                    : index === view.ticks.length - 1
                      ? '-translate-x-full'
                      : '-translate-x-1/2'
                )}
                style={{ left: `${tick.pos}%` }}
              >
                {tick.text}
              </span>
            ))}
          </div>
        </div>
      </div>
      <p className='text-label text-ink-3'>기초금액 대비 %</p>
    </section>
  );
}
