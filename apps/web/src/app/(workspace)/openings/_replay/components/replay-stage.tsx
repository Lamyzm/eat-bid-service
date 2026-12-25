/** @module 책임: 어두운 무대에 재생 그림과 명단을 놓는다. 명단에서 고른 업체를 그림에 이어 주고, 명단을 기다리거나 받지 못했을 때의 문장도 같은 자리에 세운다. */
'use client';

import { customerStateCopy } from '@eatbid/state-words';
import { useState, type ReactNode } from 'react';

import { StageMessage } from '@/app/(workspace)/openings/_components/stage-message';
import { stateActionLabel } from '@/shared/lib/state-action';
import { Button } from '@/shared/ui/button';

import type { FilmRead } from '../hooks/use-replay-film';
import { useReplayPicture, type Doors } from '../hooks/use-replay-picture';
import { ReplayRoster } from './replay-roster';
import './replay-stage.css';

export function ReplayStage({
  read,
  open,
  doors
}: {
  readonly read: FilmRead;
  /** 거짓이면 닫히는 중이다. */
  readonly open: boolean;
  readonly doors: Doors;
}) {
  const film = read.kind === 'ready' ? read.film : null;
  const auctionId = film?.replay.auctionId ?? null;
  const [pick, setPick] = useState<PickedBid>({ auctionId, bidId: null });
  if (pick.auctionId !== auctionId) setPick({ auctionId, bidId: null });
  const canvas = useReplayPicture({ film, open, pickedId: pick.bidId, doors });

  return (
    <div data-slot='replay-stage' data-open={open} inert={!open}>
      <canvas
        aria-hidden
        ref={canvas}
        onClick={() => {
          if (film?.player.playing === true) film.player.pause();
        }}
      />
      <aside data-slot='replay-side' aria-label='업체 명단'>
        {film === null ? null : (
          <ReplayRoster
            key={auctionId}
            film={film}
            pickedId={pick.bidId}
            onPick={(bidId) => setPick({ auctionId, bidId: bidId === pick.bidId ? null : bidId })}
          />
        )}
      </aside>
      <Absence read={read} />
    </div>
  );
}

interface PickedBid {
  readonly auctionId: string | null;
  readonly bidId: string | null;
}

/** 명단이 없는 동안의 문장이다. */
function Absence({ read }: { readonly read: FilmRead }): ReactNode {
  switch (read.kind) {
    case 'ready':
      return null;
    case 'pending':
      return (
        <div data-slot='replay-wait'>
          <StageMessage text={customerStateCopy('loading').title} />
        </div>
      );
    case 'failed':
      return (
        <StageMessage
          role='alert'
          text={customerStateCopy('block.read-failed', { subject: '업체 명단' }).title}
          action={
            <Button
              size='sm'
              className='h-11 bg-replay-ink text-replay-ground hover:bg-replay-soft'
              onClick={read.retry}
            >
              {stateActionLabel('block.read-failed', 'retry')}
            </Button>
          }
        />
      );
  }
}
