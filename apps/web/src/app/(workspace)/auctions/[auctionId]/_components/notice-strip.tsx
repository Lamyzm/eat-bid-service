/**
 * @module 책임: 맨 위 파란 칸의 틀 — 나란히 서는 세 자리, 큰 글과 줄 둘이 서는 첫 자리, 다른 칸이 열려 옆으로 비켰을 때 남는 줄, 받는 동안의 뼈대 — 를 그린다. 명단이
 * 나오기 전, 나온 뒤, 유찰이 같은 틀에 선다. 무엇을 말할지는 부르는 쪽이 정한다.
 */
import type { ReactNode } from 'react';

import { TileFigure } from '@/shared/ui/expand-board/tile-face';
import { NumberSkeleton } from '@/shared/ui/expand-board/tile-skeleton';
import { FlowText } from '@/shared/ui/flow-number';
import { Skeleton } from '@/shared/ui/skeleton';

import './notice-strip.css';

export function NoticeStrip({
  isOpened = false,
  children
}: {
  /** 명단이 나왔다. 가운데 자리에 명단 그림이 서서 폭을 더 갖는다. */
  readonly isOpened?: boolean;
  readonly children: ReactNode;
}) {
  return (
    <TileFigure>
      <div data-slot='notice-strip' data-press-inside data-opened={isOpened || undefined}>
        {children}
      </div>
    </TileFigure>
  );
}

/** 줄은 둘까지고, 받은 추천까지 말하는 공고만 셋이다. 줄 수가 달라도 큰 글이 오르내리지 않게 그만큼의 자리를 늘 둔다. */
export function StripLead({
  title,
  isLong = false,
  isTall = false,
  lines,
  children
}: {
  readonly title: ReactNode;
  /** 낱말이거나 숫자가 둘이라 한 단 작게 쓴다. */
  readonly isLong?: boolean;
  /** 세 줄의 자리를 둔다. */
  readonly isTall?: boolean;
  readonly lines: readonly string[];
  readonly children: ReactNode;
}) {
  return (
    <div data-slot='notice-lead'>
      <p data-slot='notice-title'>{title}</p>
      <p data-slot='notice-number' data-long={isLong || undefined}>
        {children}
      </p>
      <div data-slot='notice-lines' data-tall={isTall || undefined}>
        {lines.map((line, index) => (
          // 줄은 자리로 구분한다. 글을 열쇠로 쓰면 값이 바뀔 때마다 줄이 새로 서서 숫자가 굴러가지 않는다.
          <p key={index}>
            <FlowText>{line}</FlowText>
          </p>
        ))}
      </div>
    </div>
  );
}

/** 다른 칸이 열려 오른쪽 위로 비킨 동안에만 보인다. 큰 숫자는 판의 규칙(`TileNumber asideOnly`)이 세우고 여기는 그 아래 줄들이다. */
export function StripAside({
  isOffer = false,
  children
}: {
  /** 금액, 추천, 마감이 서는 칸이다. 셋이 다 서지 않는 사업장에서도 셋의 높이를 둔다. */
  readonly isOffer?: boolean;
  readonly children: ReactNode;
}) {
  return (
    <div data-slot='notice-aside' data-offer={isOffer || undefined}>
      {children}
    </div>
  );
}

const LINE = 'bg-tile-line';

/** 세 자리의 폭과 높이가 받은 뒤와 같다. */
export function NoticeStripSkeleton() {
  return (
    <>
      <NumberSkeleton asideOnly className='w-28' />
      <StripAside>
        <Skeleton className={`mt-1 h-4 w-24 ${LINE}`} />
      </StripAside>
      <NoticeStrip>
        <div data-slot='notice-lead'>
          <Skeleton className={`h-5 w-20 ${LINE}`} />
          <Skeleton className={`mt-2 h-12 w-24 ${LINE}`} />
          <Skeleton className={`mt-3 h-4 w-32 ${LINE}`} />
        </div>
        <div data-slot='notice-value'>
          <Skeleton className={`h-5 w-32 ${LINE}`} />
          <Skeleton className={`mt-3 h-14 w-60 max-w-full ${LINE}`} />
          <Skeleton className={`mt-3 h-6 w-36 ${LINE}`} />
        </div>
        <div data-slot='notice-side'>
          <Skeleton className={`h-5 w-28 ${LINE}`} />
          <Skeleton className={`mt-3 h-24 w-full max-lg:h-52 ${LINE}`} />
        </div>
      </NoticeStrip>
    </>
  );
}
