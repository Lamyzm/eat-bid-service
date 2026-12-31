/** @module 책임: 명단이 나오기 전이거나 유찰된 공고의 첫 칸을 판에 놓고 세 자리에 무엇이 설지 고른다. 제목은 비킨 칸에서 남는 숫자의 이름이고, 펼치면 지금 단계의 이름이다. */
'use client';

import type { MyAuctionOutcomeV1Response } from '@eatbid/contracts/api/v1/me';
import { customerStateCopy } from '@eatbid/state-words';

import { formatCount } from '@/shared/lib/number-format';
import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { useBoard } from '@/shared/ui/expand-board/expand-board';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';

import { BusinessCells } from '@/app/(workspace)/auctions/[auctionId]/_components/business-cells';
import { isPaged } from '@/app/(workspace)/auctions/[auctionId]/_utils/business-cells';
import { useProgress } from '../hooks/use-progress';
import { PROGRESS_TILE } from '../utils/tile';
import { OfferValue } from './offer-value';
import { ProgressFace } from './progress-face';
import { ProgressSteps } from './progress-steps';
import { RebidValue } from './rebid-value';

const ProgressFull = lazyFull(() => import('./progress-full'));

export function ProgressTile({ outcome }: { readonly outcome: MyAuctionOutcomeV1Response }) {
  const { open } = useBoard();
  const { progress, strip, lines, standing, registered, pick, rebid } = useProgress(outcome);
  const { title, steps, failed } = progress;
  const { cells, words, entered } = strip;
  // 유찰된 공고에는 이번에 넣을 값이 없다. 그 자리에는 재공고가 선다.
  const offer = failed ? null : strip.offer;
  const name = standing?.name ?? null;
  const hasCells = cells.length > 1 || (failed && entered > 0);
  return (
    <BoardTile
      {...PROGRESS_TILE}
      title={offer === null || name === null ? title : `${name} ${offer.head}`}
      fullTitle={title}
      phoneFlow
      onIntent={ProgressFull.preload}
      // 유찰된 공고는 접힌 칸이 다 말한다. 칸에 다 못 선 사업장이 있을 때만 펼친다.
      full={failed && !isPaged(cells.length) ? null : <ProgressFull outcome={outcome} />}
    >
      <ProgressFace
        progress={progress}
        lines={lines}
        name={name}
        offer={offer}
        value={
          offer !== null && name !== null ? (
            <OfferValue name={name} face={offer} hasBelow={entered > 0} />
          ) : rebid !== null ? (
            <RebidValue rebid={rebid} />
          ) : registered.kind === 'failed' ? (
            <p data-slot='notice-value' className='text-control font-semibold'>
              {customerStateCopy('block.read-failed', { subject: '사업장' }).title}
            </p>
          ) : null
        }
        side={
          hasCells ? (
            <BusinessCells
              cells={cells}
              standingId={standing?.businessId ?? null}
              words={words.map(({ text, isOffer }) => (
                <span key={text} data-offer={isOffer || undefined}>
                  {text}
                </span>
              ))}
              tally={entered === 0 ? null : `넣음 ${formatCount(entered, '곳')}`}
              onPick={pick}
              onMore={() => open(PROGRESS_TILE.id)}
            />
          ) : (
            <div data-slot='notice-side'>
              <ProgressSteps steps={steps} failed={failed} />
            </div>
          )
        }
      />
    </BoardTile>
  );
}
