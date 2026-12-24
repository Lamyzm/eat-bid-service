/**
 * @module 책임: 펼친 칸이 흰 판을 넓게 쓰는 세 배치 — 판 하나(`solo`), 판과 공고 카드(`duo`), 칸 색 위의 설명과 판과 카드(`trio`) — 의 틀과 판, 받는 동안의
 * 뼈대를 그린다. 펼침판의 열고 닫는 움직임과 `✕` 자리를 그대로 쓴다.
 */
import { Suspense, useId, type ReactNode } from 'react';

import { Skeleton } from '@/shared/ui/skeleton';

import './wide-full.css';

export type WideLayout = 'solo' | 'duo' | 'trio';
/** `✕`가 이 판의 머리에 서는 때다 — 늘(`always`), 좁은 칸에서만(`top`), 넓은 칸에서만(`side`). */
export type WideCorner = 'always' | 'top' | 'side';

export function WideFull({
  layout,
  children
}: {
  readonly layout: WideLayout;
  readonly children: ReactNode;
}) {
  return (
    <div data-slot='tile-full' data-layout={layout}>
      {children}
    </div>
  );
}

/** 흰 판이다. 머리(제목·사실·단추)와 `bar`는 그대로 있고 아래 자료만 스크롤한다. */
export function WidePanel({
  title,
  facts,
  tools,
  bar,
  corner,
  scrollKey,
  children
}: {
  readonly title: ReactNode;
  /** 제목 아래의 짧은 사실이다. */
  readonly facts?: ReactNode;
  readonly tools?: ReactNode;
  readonly bar?: ReactNode;
  readonly corner?: WideCorner;
  /** 바뀌면 자료를 맨 위부터 다시 보인다. 칩이나 찾기로 목록이 달라질 때 쓴다. */
  readonly scrollKey?: string;
  readonly children: ReactNode;
}) {
  const titleId = useId();
  return (
    <section data-slot='tile-sheet' aria-labelledby={titleId}>
      <div data-slot='wide-head' data-corner={corner}>
        <div className='min-w-0 flex-[1_1_16rem]'>
          <h3 id={titleId} className='text-section leading-snug font-bold tracking-tight'>
            {title}
          </h3>
          {facts === undefined ? null : (
            <div className='mt-0.5 flex flex-wrap gap-x-3 text-label text-ink-2 tabular-nums [&_b]:font-bold [&_b]:text-ink-1'>
              {facts}
            </div>
          )}
        </div>
        {tools === undefined ? null : (
          <div className='flex max-w-full flex-wrap items-center gap-2'>{tools}</div>
        )}
      </div>
      {bar === undefined ? null : <div data-slot='wide-bar'>{bar}</div>}
      <div
        key={scrollKey}
        data-slot='tile-sheet-scroll'
        role='region'
        aria-labelledby={titleId}
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- 누를 것이 없는 자료도 키보드로 내려 볼 수 있어야 한다. 지원 하한 Chrome은 스크롤 영역에 초점을 주지 않는다.
        tabIndex={0}
      >
        {children}
      </div>
    </section>
  );
}

const ROWS = [0, 1, 2, 3, 4, 5, 6, 7];

function PanelSkeleton() {
  return (
    <div data-slot='tile-sheet'>
      <div data-slot='wide-head'>
        <Skeleton className='h-7 w-40' />
      </div>
      <div data-slot='tile-sheet-scroll'>
        {ROWS.map((row) => (
          <Skeleton key={row} className='mb-3 h-10 w-full' />
        ))}
      </div>
    </div>
  );
}

/** 펼친 내용의 코드를 받는 동안 같은 배치의 뼈대를 보인다. 펼침판의 뼈대는 왼쪽 설명이 있는 두 칸이라, 이 배치들에서는 번쩍이고 모양이 바뀐다. */
export function WideWait({
  layout,
  children
}: {
  readonly layout: WideLayout;
  readonly children: ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div data-slot='full-skeleton'>
          <WideFull layout={layout}>
            {layout === 'trio' ? (
              <div data-slot='tile-side'>
                <Skeleton className='h-14 w-2/5 bg-tile-line' />
              </div>
            ) : null}
            <PanelSkeleton />
            {layout === 'solo' ? null : <PanelSkeleton />}
          </WideFull>
        </div>
      }
    >
      {children}
    </Suspense>
  );
}
