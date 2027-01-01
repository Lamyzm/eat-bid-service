/** @module 책임: 명단이 나오기 전이거나 유찰된 공고의 첫 칸을 판에 놓고 세 자리를 채운다. 제목은 비킨 칸에서 남는 숫자의 이름이고, 펼치면 지금 단계의 이름이다. */
'use client';

import type { MyAuctionOutcomeV1Response } from '@eatbid/contracts/api/v1/me';

import { formatCount } from '@/shared/lib/number-format';
import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { useBoard } from '@/shared/ui/expand-board/expand-board';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';

import { BusinessCells } from '@/app/(workspace)/auctions/[auctionId]/_components/business-cells';
import {
  isPaged,
  standsInCells
} from '@/app/(workspace)/auctions/[auctionId]/_utils/business-cells';
import { stageOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/stage';
import { useProgress } from '../hooks/use-progress';
import { PROGRESS_TILE } from '../utils/tile';
import { valueSlot } from '../utils/value-slot';
import { ProgressFace } from './progress-face';
import { ProgressSteps } from './progress-steps';
import { ValueSlotFace } from './value-slot-face';
// 펼친 모습에만 쓴다. 펼친 내용의 파일에서 부르면 서버가 보낸 HTML에 실리지 않아, 펼친 채 새로고침할 때 화면이 한 번 밀린다.
import './progress-full.css';

const ProgressFull = lazyFull(() => import('./progress-full'));

export function ProgressTile({ outcome }: { readonly outcome: MyAuctionOutcomeV1Response }) {
  const { open } = useBoard();
  const { progress, strip, lines, standing, registered, pick, rebid } = useProgress(outcome);
  const { title, steps, failed } = progress;
  const { cells, words, entered, hasValues, offer } = strip;
  const slot = valueSlot({
    failed,
    name: standing?.name ?? null,
    offer,
    rebid,
    unread: registered.kind === 'failed'
  });
  return (
    <BoardTile
      {...PROGRESS_TILE}
      title={slot.kind === 'offer' ? `${slot.name} ${slot.face.head}` : title}
      fullTitle={title}
      phoneFlow
      onIntent={ProgressFull.preload}
      // 유찰된 공고는 접힌 칸이 다 말한다. 칸에 다 못 선 사업장이 있을 때만 펼친다.
      full={failed && !isPaged(cells.length) ? null : <ProgressFull outcome={outcome} />}
    >
      <ProgressFace
        progress={progress}
        lines={lines}
        offer={slot.kind === 'offer' ? slot : null}
        value={<ValueSlotFace slot={slot} hasBelow={entered > 0} />}
        side={
          standsInCells({ stage: stageOf(outcome), count: cells.length, hasValues }) ? (
            <BusinessCells
              cells={cells}
              standingId={standing?.businessId ?? null}
              label={`사업장마다 ${words.map(({ text }) => text).join(', ')}`.trim()}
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
