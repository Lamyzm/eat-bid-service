/**
 * @module 책임: 접은 칸의 흰 판에 놓을 공고 — 홈이 센 1년 가운데 고른 묶음 — 를 읽고, 기다릴 때와 못 읽었을 때와 없을 때를 가른다. 줄은 `compare-lines.tsx`가 그린다.
 */
'use client';

import { ReadFailure } from '@/shared/ui/empty-state';

import { Refreshing } from '@/app/(workspace)/home/_components/refreshing';
import { useHome } from '@/app/(workspace)/home/_hooks/use-home';
import { useHomeBusinesses } from '@/app/(workspace)/home/_hooks/use-home-businesses';
import { useCompareGroup } from '../hooks/use-compare-group';
import { useComparedAuctions } from '../hooks/use-compared-auctions';
import { missedView, type ReplayWins } from '../utils/present-missed';
import { CompareLines } from './compare-lines';
import { CompareListSkeleton } from './compare-list-skeleton';

/** 접은 판에 두는 줄 수다. 더 보려면 칸을 펼친다. */
const FACE_ROWS = 14;

/** 홈이 센 1년과 고른 묶음은 스스로 읽는다. 서버가 흘려보내는 자리(`page.tsx`)는 이 부품에 값을 넘기지 않는다. */
export function CompareList() {
  const home = useHome();
  const view = home.kind === 'ready' ? missedView(home.value) : null;
  return view?.kind === 'counted' ? <CountedList wins={view.wins} /> : <CompareListSkeleton />;
}

function CountedList({ wins }: { readonly wins: ReplayWins }) {
  const { group } = useCompareGroup();
  const { businesses, nameOf } = useHomeBusinesses();
  const listed = useComparedAuctions(wins, group);
  switch (listed.kind) {
    case 'pending':
      return <CompareListSkeleton />;
    case 'failed':
      return (
        <div className='grid flex-1 place-content-center'>
          <ReadFailure subject='공고' onRetry={listed.retry} />
        </div>
      );
    case 'ready': {
      const rows = listed.value.auctions.slice(0, FACE_ROWS);
      if (rows.length === 0)
        return (
          <p className='grid flex-1 place-content-center text-label text-ink-2'>
            조건에 맞는 공고가 없어요
          </p>
        );
      return (
        <Refreshing active={listed.refreshing}>
          <CompareLines auctions={rows} nameOf={businesses.length > 1 ? nameOf : null} />
        </Refreshing>
      );
    }
  }
}
