/**
 * @module 책임: 결과 `내 공고`를 처음 여는 동안 실제 판과 같은 자리(판 머리 탭·개표판·조건 줄·줄)를 잡는다. 개표판 높이를 실제와 같게
 * 두어 장부가 들어와도 아래 칸이 밀리지 않게 한다. 첫 화면(이번 달)은 개표판이 머리라 뼈대도 개표판 자리다(#1143).
 */
import { Skeleton } from '@/shared/ui/skeleton';

import { ResultsBoard } from '@/app/(workspace)/results/_components/results-board';
import { ResultsTop } from '@/app/(workspace)/results/_components/results-top';
import { OpeningBoardSkeleton } from './opening-board';

const ROWS = [0, 1, 2, 3, 4, 5, 6, 7];

export function MineScreenSkeleton() {
  return (
    <ResultsBoard label='내 공고' aside={<Skeleton className='h-chip w-40 rounded-chip' />}>
      <div aria-hidden>
        <ResultsTop
          stacked
          hero={<OpeningBoardSkeleton />}
          conditions={
            <>
              <Skeleton className='h-chip w-56 rounded-chip' />
              <Skeleton className='h-chip w-40 rounded-chip' />
              <Skeleton className='h-chip w-96 rounded-chip' />
            </>
          }
        />
        <div className='mt-2 grid'>
          {ROWS.map((index) => (
            <Skeleton key={index} className='my-2 h-6 w-full' />
          ))}
        </div>
      </div>
    </ResultsBoard>
  );
}
