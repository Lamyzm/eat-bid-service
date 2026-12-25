/**
 * @module 책임: 결과 `내 지역 최근 30일 낙찰`을 처음 여는 동안 실제 판과 같은 자리(판 머리 탭·답 상자·조건 줄·줄)를 잡는다. 목록은 늘 창보다
 * 길어서 뼈대도 창 높이만큼 자리를 잡아 둔다 — 짧게 잡으면 보이던 바닥글이 목록이 들어올 때 밀려나 화면이 흔들렸다(운영 CLS 0.10).
 */
import { Skeleton } from '@/shared/ui/skeleton';

import { HeroSkeleton } from '@/app/(workspace)/results/_components/hero-skeleton';
import { ResultsBoard } from '@/app/(workspace)/results/_components/results-board';
import { ResultsTop } from '@/app/(workspace)/results/_components/results-top';

const ROWS = [0, 1, 2, 3, 4, 5, 6, 7];

export function OthersScreenSkeleton() {
  return (
    <ResultsBoard label='내 지역 최근 30일 낙찰'>
      <div aria-hidden>
        <ResultsTop
          hero={<HeroSkeleton />}
          conditions={
            <>
              <Skeleton className='h-chip w-56 rounded-chip' />
              <Skeleton className='h-chip w-40 rounded-chip' />
            </>
          }
        />
        <div className='mt-2 grid min-h-dvh content-start'>
          {ROWS.map((index) => (
            <Skeleton key={index} className='my-2 h-6 w-full' />
          ))}
        </div>
      </div>
    </ResultsBoard>
  );
}
