/** @module 책임: 이 학교에서 지난 1년 동안 같은 하한율로 낙찰된 값을 하한부터의 띠로 그리고, 이 공고의 eatbid 값이 어디쯤인지 세로선으로 겹친다. */
'use client';

import type { CSSProperties } from 'react';

import { formatCount } from '@/shared/lib/number-format';
import { ReadFailure } from '@/shared/ui/empty-state';
import { Skeleton } from '@/shared/ui/skeleton';

import { usePastRounds } from '../hooks/use-school-record';
import { UNKNOWN_FLOOR, UNKNOWN_SCHOOL } from '../utils/record-words';
import { presentPastWins, type PastWins as PastWinsView } from '../utils/present-past-wins';

const TITLE = '이 학교 지난 낙찰값';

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
      if (state.value === null)
        return (
          <>
            <h4>{TITLE}</h4>
            <p data-slot='card-note'>
              {organizationId !== null && floorRate === null ? UNKNOWN_FLOOR : UNKNOWN_SCHOOL}
            </p>
          </>
        );
      const view = presentPastWins(state.value, eatbid);
      return (
        <>
          <h4>
            {TITLE}
            {view.wins.length === 0 ? null : (
              <>
                {` ${formatCount(view.wins.length)}`}
                <small data-slot='win-legend'>
                  <i aria-hidden />
                  하한선~낙찰값 <b aria-hidden />
                  낙찰값
                </small>
              </>
            )}
          </h4>
          {view.wins.length === 0 ? (
            <p data-slot='card-note'>최근 1년 동안 하한율이 같은 공고의 낙찰 기록이 없어요</p>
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
