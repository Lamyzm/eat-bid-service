/** @module 책임: 접은 칸의 공고 줄을 받는 동안 같은 높이의 줄에 빈 막대를 세운다. 서버가 목록을 흘려보내기 전의 첫 그림이라 서버에서 그린다. */
import { Skeleton } from '@/shared/ui/skeleton';

import './compare-list.css';

/** 넉넉히 세우고 넘치는 줄은 판이 자른다. */
const ROWS = 14;

export function CompareListSkeleton() {
  return (
    <div aria-busy='true' data-slot='compare-list'>
      <div data-slot='compare-head' />
      <ul aria-hidden>
        {Array.from({ length: ROWS }, (_, index) => (
          // oxlint-disable-next-line react/no-array-index-key -- 자리만 채우는 줄이라 차례가 전부다.
          <li key={index}>
            <span data-slot='compare-row'>
              <span className='grid gap-1.5'>
                <Skeleton className='h-3.5 w-24' />
                <Skeleton className='h-3 w-32 max-w-full' />
              </span>
              <span data-slot='compare-track' />
              <Skeleton className='h-3.5 w-12 justify-self-end' />
              <Skeleton className='h-3.5 w-12 justify-self-end' />
              <Skeleton className='h-3.5 w-12 justify-self-end' />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
