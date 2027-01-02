/** @module 책임: 통화 화면의 틀을 정한다. 위에 붙는 머리 한 줄 아래에 본문을 놓고, 화면과 뼈대와 오류가 같은 자리에 서게 한다(#1693). */
import type { KeyboardEventHandler, MouseEventHandler, ReactNode, Ref } from 'react';

import { cn } from '@/shared/lib/cn';
import { PageFrame } from '@/shared/ui/page-frame';

export function CallFrame({
  titleId,
  bar,
  onPressCapture,
  onKeyDown,
  children
}: {
  readonly titleId: string;
  readonly bar: ReactNode;
  /** 화면 안의 누름을 단추보다 먼저 받는다. */
  readonly onPressCapture?: MouseEventHandler;
  readonly onKeyDown?: KeyboardEventHandler;
  readonly children: ReactNode;
}) {
  return (
    // 한 상자로 감싸야 화면이 바뀔 때 맨 위에서 시작한다. 붙어 있는 머리가 맨 앞이면 Next가 이미 위가 보인다고 여겨, 목록에서 내려온 만큼 내려간 채로 열린다.
    <div role='presentation' onClickCapture={onPressCapture} onKeyDown={onKeyDown}>
      <div
        data-slot='call-bar'
        className='sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-panel px-4 max-sm:h-19 max-sm:gap-2 max-sm:px-3'
      >
        {bar}
      </div>
      <PageFrame
        width='panels'
        labelledBy={titleId}
        slot='admin-call'
        className='py-3 max-lg:pb-8 lg:pt-3'
      >
        {children}
      </PageFrame>
    </div>
  );
}

/** 넓으면 두 칸이 창 높이를 채우고, 넘치는 글은 칸 안에서만 움직인다. 통화하며 읽는 글과 누르는 단추가 화면 밖으로 나가지 않는다. */
const COLUMNS =
  'grid gap-3 lg:h-[calc(100dvh-(--spacing(22)))] lg:min-h-145 lg:grid-cols-[clamp(27.5rem,28%,38rem)_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]';

export function CallColumns({
  talkRef,
  talk,
  facts
}: {
  readonly talkRef?: Ref<HTMLDivElement>;
  /** 대본이나 통화 결과 칸이다. */
  readonly talk: ReactNode;
  /** 업체의 기록이다. */
  readonly facts: ReactNode;
}) {
  return (
    <div className={COLUMNS}>
      <div ref={talkRef} className='min-w-0 rounded-panel bg-panel shadow-panel lg:overflow-y-auto'>
        {talk}
      </div>
      {/* 넘치면 이 칸이 스크롤되므로, 안쪽 판의 테두리가 잘리지 않게 칸을 판보다 조금 넓힌다. */}
      <div className='@container/facts flex min-w-0 flex-col gap-3 lg:-m-1 lg:min-h-0 lg:overflow-y-auto lg:p-1'>
        {facts}
      </div>
    </div>
  );
}

/** 색 칸 아래에 카톡으로 보낼 글과 지난 연락이 설 자리다. 칸이 좁으면 위아래로 쌓는다. */
export function CallPanels({ children }: { readonly children: ReactNode }) {
  return (
    <div className='grid gap-3 @xl/facts:min-h-0 @xl/facts:flex-1 @xl/facts:grid-cols-2'>
      {children}
    </div>
  );
}

/** 색 칸 둘의 자리다. */
export function CallTiles({
  className,
  children
}: {
  readonly className?: string;
  readonly children: ReactNode;
}) {
  return (
    <div
      className={cn(
        'grid min-h-52 grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] gap-3 lg:max-h-96 lg:min-h-0 lg:flex-1',
        className
      )}
    >
      {children}
    </div>
  );
}
