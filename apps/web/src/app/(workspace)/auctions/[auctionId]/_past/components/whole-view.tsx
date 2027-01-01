/** @module 책임: 전체 기간의 흰 판 자리에, 읽는 동안의 뼈대, 읽지 못했다는 말, 맞는 공고가 없다는 말, 그림과 표 가운데 하나를 세운다. */
'use client';

import { ReadFailure } from '@/shared/ui/empty-state';
import { Skeleton } from '@/shared/ui/skeleton';

import { NoMatch } from '@/app/(workspace)/auctions/[auctionId]/_components/no-match';
import type { ReadState } from '@/app/(workspace)/auctions/[auctionId]/_utils/read-state';
import type { WholePicture } from './whole-canvas';
import { WholeStage } from './whole-stage';

export function WholeView({
  read,
  picture,
  onReset,
  ...acts
}: {
  readonly read: ReadState<unknown>;
  readonly picture: WholePicture;
  /** 처음 조건 그대로면 null이다. */
  readonly onReset: (() => void) | null;
  readonly onHover: (auctionId: string | null) => void;
  readonly onPick: (auctionId: string) => void;
  readonly onShow: (key: string, on: boolean) => void;
}) {
  if (read.kind === 'pending')
    return <Skeleton className='min-h-0 flex-1 rounded-panel bg-tile-track' />;
  if (read.kind === 'failed')
    return (
      <div className='grid min-h-0 flex-1 place-content-center rounded-panel bg-panel text-ink-1'>
        <ReadFailure subject='전체 기간 낙찰 기록' onRetry={read.retry} />
      </div>
    );
  return (
    <div
      aria-busy={read.refreshing}
      className='contents *:transition-opacity aria-busy:*:opacity-60'
    >
      {picture.history.rounds.length === 0 ? (
        <NoMatch onReset={onReset} className='min-h-0 flex-1 rounded-panel bg-panel' />
      ) : (
        <WholeStage picture={picture} {...acts} />
      )}
    </div>
  );
}
