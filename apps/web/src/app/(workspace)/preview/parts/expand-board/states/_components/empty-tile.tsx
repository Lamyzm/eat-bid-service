/** @module 책임: 보일 자료가 없는 칸의 표본을 그린다. 자리와 높이는 그대로이고 숫자 0과 까닭, 다음에 할 일로 가는 단추만 남는다. 단추는 칸을 펼치지 않는다. */
import Link from 'next/link';

import { cn } from '@/shared/lib/cn';
import { buttonVariants } from '@/shared/ui/button';
import { TileActions, TileCaption, TileNumber } from '@/shared/ui/expand-board/tile-face';

import { EmptyFrame } from './empty-frame';

export function EmptyTile() {
  return (
    <EmptyFrame id='empty' title='이번 달 낙찰' tone='amber'>
      <TileNumber unit='건'>0</TileNumber>
      <TileCaption>이번 달 낙찰이 없어요</TileCaption>
      <TileActions>
        <Link
          href='/work'
          className={cn(buttonVariants({ size: 'sm' }), 'bg-panel text-ink-1 hover:bg-press')}
        >
          넣을 공고 보기
        </Link>
      </TileActions>
    </EmptyFrame>
  );
}
