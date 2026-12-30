/** @module 책임: `넣은 공고` 칸의 접은 모습 — 건수와 최근에 개찰한 공고 — 을 그린다. */
import { cn } from '@/shared/lib/cn';
import { groupDigits } from '@/shared/lib/number-format';
import { TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';
import { TilePick } from '@/shared/ui/expand-board/tile-pick';

import { EmptyFace } from '@/app/(workspace)/results/_components/read-face';
import { ResultTag } from '@/app/(workspace)/results/_components/result-tag';
import type { RecentNotice } from '../utils/present-recent';
import './mylist-face.css';

export function MylistFace({
  entered,
  notices,
  onPick
}: {
  readonly entered: number;
  readonly notices: readonly RecentNotice[];
  readonly onPick: (auctionId: string) => void;
}) {
  if (entered === 0) return <EmptyFace>이 기간에 넣은 공고가 없어요</EmptyFace>;
  return (
    <>
      <TileNumber unit='건'>{groupDigits(entered)}</TileNumber>
      <TileFigure>
        <ul data-slot='recent-notices'>
          {notices.map(({ auctionId, organization, result, day, own, valid }) => (
            <li key={auctionId} className='relative text-label'>
              <span className='flex items-center justify-between gap-2'>
                <b className='truncate text-control'>{organization}</b>
                <ResultTag result={result} />
              </span>
              <span className='mt-0.5 flex justify-between gap-2 text-tile-sub tabular-nums'>
                <span>{day}</span>
                <span className={cn('font-bold', valid && 'text-brand-strong')}>
                  <span className='sr-only'>내 값 </span>
                  {own ?? '–'}
                </span>
              </span>
              <TilePick onPick={() => onPick(auctionId)} />
            </li>
          ))}
        </ul>
      </TileFigure>
    </>
  );
}
