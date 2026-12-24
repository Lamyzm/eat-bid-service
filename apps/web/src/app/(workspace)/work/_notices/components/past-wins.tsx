/** @module 책임: 이 학교에서 지난 1년 동안 같은 하한율로 낙찰된 값을 하한부터의 띠로 그리고, 이 공고의 eatbid 값이 어디쯤인지 세로선으로 겹친다. */
'use client';

import type { CSSProperties } from 'react';

import { formatCount } from '@/shared/lib/number-format';
import { ReadFailure } from '@/shared/ui/empty-state';
import { Skeleton } from '@/shared/ui/skeleton';

import { usePastRounds } from '../hooks/use-school-record';
import { presentPastWins, type PastWins as PastWinsView } from '../utils/present-past-wins';

export function PastWins({
  organizationId,
  floorRate,
  eatbid
}: {
  readonly organizationId: string | null;
  readonly floorRate: string | null;
  readonly eatbid: readonly string[];
}) {
  const state = usePastRounds(organizationId, floorRate);
  switch (state.kind) {
    case 'pending':
      return <Skeleton className='mt-3 h-40 w-full' />;
    case 'failed':
      return <ReadFailure subject='지난 낙찰값' onRetry={state.retry} />;
    case 'ready': {
      const view = state.value === null ? null : presentPastWins(state.value, eatbid);
      return (
        <>
          <h4>
            이 학교 지난 낙찰값
            {view === null || view.wins.length === 0 ? '' : ` ${formatCount(view.wins.length)}`}
          </h4>
          {view === null || view.wins.length === 0 ? (
            <p data-slot='card-note'>지난 1년 동안 같은 하한율로 낙찰된 공고가 없어요</p>
          ) : (
            <WinTrack view={view} />
          )}
        </>
      );
    }
  }
}

function WinTrack({ view: { wins, eatbid } }: { readonly view: PastWinsView }) {
  const [only] = eatbid;
  return (
    <div data-slot='past-wins'>
      <ul>
        {wins.map(({ id, day, percent, at, floorAt }) => (
          <li key={id}>
            <span>{day}</span>
            <span aria-hidden data-slot='win-track' style={{ '--at': `${at}%` } as CSSProperties}>
              {floorAt === null ? null : (
                <i style={{ left: `${floorAt}%`, width: `${Math.max(0, at - floorAt)}%` }} />
              )}
              <b />
            </span>
            <strong>{percent}</strong>
          </li>
        ))}
      </ul>
      {only === undefined ? null : (
        <div aria-hidden data-slot='eatbid-lines'>
          {eatbid.map(({ percent, at }) => (
            <i key={percent} style={{ left: `${at}%` }} />
          ))}
          {/* 값은 카드 위쪽에 크게 적혀 있다. 여기서는 선이 무엇인지만 말한다. */}
          <span style={{ left: `clamp(2rem, ${only.at}%, calc(100% - 2rem))` }}>
            {eatbid.length === 1 ? `eatbid ${only.percent}` : 'eatbid'}
          </span>
        </div>
      )}
    </div>
  );
}
