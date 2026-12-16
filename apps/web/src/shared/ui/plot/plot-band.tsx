/**
 * @module 책임: 그림 판 머리의 도구 띠 한 줄 — 왼쪽 무리(보기·기간·조건, 갈래 사이 세로 금)와 오른쪽 끝 자리 — 의 배치와, 좁은 띠에서
 * 보기·기간 밖의 갈래(조건 등)를 `⋯` 더보기 판으로 접는 일을 소유한다. 무엇을 넣을지는 부르는 판이 정한다(screen-system §9.6).
 */
'use client';

import { Children, Fragment, type ReactNode } from 'react';

import { Button } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover';

function Divider() {
  return <span aria-hidden='true' className='mx-1.5 h-4 w-px bg-line' />;
}

export function PlotBand({
  children,
  more,
  folded,
  moreLabel = '더보기',
  end
}: {
  /** 늘 띠에 남는 갈래(보기·기간 분절 단추)다. 갈래 사이에 세로 금이 선다. */
  readonly children?: ReactNode;
  /** 넓은 띠에서는 왼쪽 무리 뒤에 서고, 좁은 띠(@md 아래)에서는 `⋯` 더보기 판으로 접히는 갈래(조건 단추 등)다. */
  readonly more?: ReactNode;
  /** 접힌 `⋯` 판 안에 놓을 것이다. 주지 않으면 `more`를 그대로 넣는다. */
  readonly folded?: ReactNode;
  /** 접힌 `⋯` 단추와 판의 이름이다. 무엇이 걸렸는지 말하게 부르는 판이 준다(예: `조건: 1년 · 하한율 90%`). */
  readonly moreLabel?: string;
  /** 오른쪽 끝 자리다(판 다루기 단추). */
  readonly end?: ReactNode;
}) {
  const items = Children.toArray(children);
  if (items.length === 0 && more === undefined && end === undefined) return null;
  return (
    // 접고 펴기는 띠 자신의 폭 질의(@container)가 정한다 — JS로 폭을 재면 서버 그림과 첫 그림이 어긋난다(js-viewport-measure).
    <div data-slot='plot-band' className='@container/plot-band'>
      <div className='flex min-h-chip items-center gap-x-1'>
        {items.map((item, index) => (
          // oxlint-disable-next-line react/no-array-index-key -- 띠 갈래는 부르는 판이 정한 고정 순서라 자리가 곧 정체다
          <Fragment key={index}>
            {index === 0 ? null : <Divider />}
            {item}
          </Fragment>
        ))}
        {more === undefined ? null : (
          // 넓은 띠에서만 보인다. 좁은 띠에서는 display:none이라 낭독기에서도 빠지고, 같은 갈래는 아래 `⋯` 판이 맡는다.
          <div className='hidden min-w-0 items-center @md/plot-band:flex'>
            {items.length === 0 ? null : <Divider />}
            {more}
          </div>
        )}
        <div className='ml-auto flex items-center gap-1'>
          {more === undefined ? null : (
            <div className='@md/plot-band:hidden'>
              <Popover>
                <PopoverTrigger
                  appearance='plain'
                  aria-label={moreLabel}
                  title={moreLabel}
                  render={
                    <Button
                      variant='chip'
                      className='w-7 bg-transparent px-0 text-ink-3 focus-visible:outline-ink-1'
                    />
                  }
                >
                  <Icons.moreHorizontal aria-hidden='true' className='size-4' />
                </PopoverTrigger>
                <PopoverContent variant='kit' align='end' aria-label={moreLabel}>
                  {folded ?? more}
                </PopoverContent>
              </Popover>
            </div>
          )}
          {end}
        </div>
      </div>
    </div>
  );
}
