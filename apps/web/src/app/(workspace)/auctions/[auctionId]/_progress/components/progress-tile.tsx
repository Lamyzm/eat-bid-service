/** @module 책임: 명단이 나오기 전이거나 유찰된 공고의 첫 칸을 판에 놓는다. 제목은 마감까지, 개찰까지, 개찰한 지, 이 공고 가운데 지금 단계의 것이다. */
'use client';

import type { MyAuctionOutcomeV1Response } from '@eatbid/contracts/api/v1/me';

import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';

import { useExtensionMissing } from '../hooks/use-extension-missing';
import { useProgress } from '../hooks/use-progress';
import { PROGRESS_TILE } from '../utils/tile';
import { ProgressFace } from './progress-face';

const ProgressFull = lazyFull(() => import('./progress-full'));

export function ProgressTile({ outcome }: { readonly outcome: MyAuctionOutcomeV1Response }) {
  const { progress, crowd, values, standing, registered } = useProgress(outcome);
  const none = values.length > 0 && values.every(({ bid }) => bid === null);
  const extensionMissing = useExtensionMissing(!progress.failed && none);
  return (
    <BoardTile
      {...PROGRESS_TILE}
      title={progress.title}
      onIntent={ProgressFull.preload}
      full={<ProgressFull outcome={outcome} />}
    >
      <ProgressFace
        progress={progress}
        crowd={crowd}
        values={values}
        unread={registered.kind === 'failed'}
        standingId={standing?.businessId ?? null}
        extensionMissing={extensionMissing}
      />
    </BoardTile>
  );
}
